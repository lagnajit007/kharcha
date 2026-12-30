import { useEffect, useMemo, useState } from "react";
import { BackHandler, Pressable, ScrollView, View } from "react-native";
import { FlashList } from "@shopify/flash-list";
import { useDb, useQuery } from "@/db/provider";
import {
  InputError,
  addItem,
  archiveItem,
  deleteUnusedItem,
  itemUsage,
  listAutoRules,
  listCategories,
  listGoalsWithProgress,
  listItems,
  mergeItems,
  renameItem,
  setItemCategory,
  type ItemRow,
} from "@/db/repo";
import { usePaymentsUi } from "@/components/payments/payments-ui";
import { useUndoableMerge } from "@/hooks/use-undoable-merge";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { EllipsisVertical, GitMerge, Pencil, Plus, Trash2 } from "@/components/ui/icons";
import { Button, Card, Chip, Divider, Input, SearchField, SegmentedControl, Text, TextButton, cn } from "@/components/ui/primitives";
import { categoryColour } from "@/lib/starter";
import { Screen } from "@/components/ui/screen";
import { SCREEN_COPY } from "@/i18n/strings";

/** Categories and items (A7): search, add, rename, merge, archive, and remove unused items. */
export default function ManageItems() {
  const { mutate } = useDb();
  const { notify } = usePaymentsUi();
  const { pendingHiddenIds, scheduleMerge } = useUndoableMerge(notify);
  const allItems = useQuery((db) => listItems(db));
  const items = useMemo(
    () => (pendingHiddenIds.length ? allItems.filter((it) => !pendingHiddenIds.includes(it.id)) : allItems),
    [allItems, pendingHiddenIds],
  );
  const usage = useQuery(itemUsage);
  const goals = useQuery((db) => listGoalsWithProgress(db));
  const autoRules = useQuery(listAutoRules);
  const categories = useQuery(listCategories);
  const [selected, setSelected] = useState<ItemRow | null>(null);
  useEffect(() => {
    if (!selected) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      setSelected(null);
      return true;
    });
    return () => sub.remove();
  }, [selected]);
  const [query, setQuery] = useState("");
  const [mergeQuery, setMergeQuery] = useState("");
  const [draft, setDraft] = useState("");
  const [rename, setRename] = useState("");
  const [mergeInto, setMergeInto] = useState<number | null>(null);
  const [error, setError] = useState<string>();
  const [renameTarget, setRenameTarget] = useState<ItemRow | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [renameError, setRenameError] = useState<string>();
  const [mergePickerFrom, setMergePickerFrom] = useState<ItemRow | null>(null);
  const [mergePickerQuery, setMergePickerQuery] = useState("");
  const [mergeConfirm, setMergeConfirm] = useState<{ from: ItemRow; into: ItemRow } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ItemRow | null>(null);
  const [viewTab, setViewTab] = useState<"items" | "categories">("items");
  const [categoryFilterId, setCategoryFilterId] = useState<number | null>(null);
  const [showAddRow, setShowAddRow] = useState(false);

  const blockReasonFor = (itemId: number): string | undefined => {
    if ((usage.get(itemId)?.uses ?? 0) > 0) return "Used by payments";
    if (goals.some((g) => g.itemId === itemId)) return "Used by a monthly limit";
    if (autoRules.some((r) => r.itemId === itemId)) return "Used by an auto-tag rule";
    return undefined;
  };

  const run = (fn: () => void) => {
    setError(undefined);
    try {
      fn();
    } catch (e) {
      setError(e instanceof InputError ? e.message : "Something went wrong. Please try again.");
    }
  };

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((i) => {
      if (categoryFilterId !== null && i.categoryId !== categoryFilterId) return false;
      return !q || i.name.toLowerCase().includes(q);
    });
  }, [items, query, categoryFilterId]);

  const filteredCategories = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? categories.filter((c) => c.name.toLowerCase().includes(q)) : categories;
  }, [categories, query]);

  const mergeTargets = useMemo(() => {
    const base = items.filter((i) => i.id !== selected?.id && !i.archived);
    const q = mergeQuery.trim().toLowerCase();
    const list = q ? base.filter((i) => i.name.toLowerCase().includes(q)) : base;
    return list.slice(0, 30);
  }, [items, selected, mergeQuery]);

  const pickerTargets = useMemo(() => {
    if (!mergePickerFrom) return [];
    const base = items.filter((i) => i.id !== mergePickerFrom.id && !i.archived);
    const q = mergePickerQuery.trim().toLowerCase();
    const list = q ? base.filter((i) => i.name.toLowerCase().includes(q)) : base;
    return list.slice(0, 30);
  }, [items, mergePickerFrom, mergePickerQuery]);

  const submitDialogRename = () => {
    if (!renameTarget) return;
    setRenameError(undefined);
    try {
      const nextName = renameDraft.trim().replace(/\s+/g, " ");
      mutate((db) => renameItem(db, renameTarget.id, nextName));
      if (selected?.id === renameTarget.id) setSelected((s) => (s ? { ...s, name: nextName } : s));
      setRenameTarget(null);
      notify(`Renamed to "${nextName}"`);
    } catch (e) {
      setRenameError(e instanceof InputError ? e.message : "Something went wrong. Please try again.");
    }
  };

  const selectedUses = selected ? (usage.get(selected.id)?.uses ?? 0) : 0;
  const selectedBlockReason = selected ? blockReasonFor(selected.id) : undefined;

  return (
    <Screen
      title={SCREEN_COPY.manageItems.title}
      subtitle={SCREEN_COPY.manageItems.subtitle}
      showSettings={false}
      headerRight={
        !selected ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={showAddRow ? "Hide add item" : "New item"}
            onPress={() => {
              setViewTab("items");
              setShowAddRow((v) => !v);
            }}
            className="h-12 w-12 items-center justify-center rounded-full bg-lime active:opacity-80"
          >
            <Plus size={20} className="text-on-lime" />
          </Pressable>
        ) : undefined
      }
    >
      {showAddRow && !selected ? (
        <View className="flex-row items-end gap-2 px-5 pb-3">
          <View className="flex-1">
            <Input
              label="Add an item"
              placeholder="e.g. Pan masala"
              value={draft}
              onChangeText={setDraft}
              maxLength={60}
            />
          </View>
          <Button
            variant="secondary"
            disabled={!draft.trim()}
            onPress={() =>
              run(() => {
                const name = draft.trim();
                mutate((db) => addItem(db, name));
                setDraft("");
                setShowAddRow(false);
                notify(`Added "${name}"`);
              })
            }
          >
            Add
          </Button>
        </View>
      ) : null}
      {error && <Text className="px-5 text-sindoor">{error}</Text>}

      {selected ? (
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerClassName="gap-4 px-5 pb-12">
          <View className="flex-row items-baseline justify-between">
            <Text variant="heading">{selected.name}</Text>
            <Text variant="caption">
              {selectedUses} {selectedUses === 1 ? "payment" : "payments"}
            </Text>
          </View>
          <View className="flex-row items-end gap-2">
            <View className="flex-1">
              <Input
                label="Rename"
                value={rename}
                onChangeText={setRename}
                placeholder={selected.name}
                maxLength={60}
              />
            </View>
            <Button
              disabled={!rename.trim()}
              onPress={() =>
                run(() => {
                  const nextName = rename.trim();
                  mutate((db) => renameItem(db, selected.id, nextName));
                  setSelected(null);
                  notify(`Renamed to "${nextName}"`);
                })
              }
            >
              Save
            </Button>
          </View>

          <Text variant="label">Category</Text>
          <View className="flex-row flex-wrap gap-2">
            {categories.map((c) => (
              <Chip
                key={c.id}
                label={c.name}
                selected={selected.categoryId === c.id}
                onPress={() =>
                  run(() => {
                    mutate((db) => setItemCategory(db, selected.id, c.id));
                    setSelected({ ...selected, categoryId: c.id, categoryName: c.name });
                    notify(`Updated category to ${c.name}`);
                  })
                }
              />
            ))}
          </View>

          <View className="gap-2">
            <Text variant="label">Merge into another item</Text>
            {items.length > 10 && (
              <SearchField value={mergeQuery} onChangeText={setMergeQuery} placeholder="Find target item to merge into" />
            )}
            <View className="flex-row flex-wrap gap-2">
              {mergeTargets.map((o) => (
                <Chip key={o.id} label={o.name} selected={mergeInto === o.id} onPress={() => setMergeInto(o.id)} />
              ))}
            </View>
            <Button
              variant="secondary"
              disabled={!mergeInto}
              onPress={() => {
                const into = items.find((o) => o.id === mergeInto);
                if (!into) return;
                setMergeConfirm({ from: selected, into });
              }}
            >
              Merge
            </Button>
          </View>

          <Button
            variant="tertiary"
            onPress={() =>
              run(() => {
                const nextArchived = !selected.archived;
                mutate((db) => archiveItem(db, selected.id, nextArchived));
                setSelected(null);
                notify(nextArchived ? `Archived "${selected.name}"` : `Restored "${selected.name}"`);
              })
            }
          >
            {selected.archived ? "Bring back" : "Archive (keeps its history)"}
          </Button>
          {!selectedBlockReason && (
            <Button variant="destructive" onPress={() => setDeleteTarget(selected)}>
              Delete unused item
            </Button>
          )}
          <Button variant="tertiary" onPress={() => setSelected(null)}>
            Back to all items
          </Button>
        </ScrollView>
      ) : (
        <View className="flex-1">
          <View className="gap-2.5 px-5 pb-3">
            <SegmentedControl
              options={[
                { value: "items", label: `Items (${items.length})` },
                { value: "categories", label: `Categories (${categories.length})` },
              ]}
              value={viewTab}
              onChange={(next) => {
                setViewTab(next);
                if (next === "categories") setCategoryFilterId(null);
              }}
            />
            <SearchField
              value={query}
              onChangeText={setQuery}
              placeholder={viewTab === "items" ? "Search items" : "Search categories"}
            />
            {categoryFilterId !== null && viewTab === "items" ? (
              <View className="flex-row items-center justify-between">
                <Text variant="caption">
                  Filtered by {categories.find((c) => c.id === categoryFilterId)?.name ?? "category"}
                </Text>
                <TextButton onPress={() => setCategoryFilterId(null)} accessibilityLabel="Clear category filter">
                  Clear
                </TextButton>
              </View>
            ) : null}
          </View>
          {viewTab === "categories" ? (
            <ScrollView contentContainerClassName="gap-4 px-5 pb-12">
              <Card className="gap-0 overflow-hidden p-0">
                {filteredCategories.map((c, idx) => {
                  const catItems = items.filter((it) => it.categoryId === c.id);
                  const catUses = catItems.reduce((sum, it) => sum + (usage.get(it.id)?.uses ?? 0), 0);
                  return (
                    <View key={c.id}>
                      {idx > 0 && <Divider />}
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => {
                          setCategoryFilterId(c.id);
                          setViewTab("items");
                        }}
                        className="min-h-16 flex-row items-center justify-between gap-3 px-4 py-3 active:bg-surface-muted"
                      >
                        <View className="min-w-0 flex-1 flex-row items-center gap-3">
                          <View className="h-10 w-10 items-center justify-center rounded-tile bg-surface-muted">
                            <View className={cn("h-3.5 w-3.5 rounded-full", categoryColour(c.name))} />
                          </View>
                          <View className="min-w-0 flex-1">
                            <Text variant="body-strong" numberOfLines={1}>
                              {c.name}
                            </Text>
                            <Text variant="caption">
                              {catItems.length} {catItems.length === 1 ? "item" : "items"} · {catUses}{" "}
                              {catUses === 1 ? "payment" : "payments"}
                            </Text>
                          </View>
                        </View>
                        <View className="rounded-full bg-surface-muted px-3 py-1">
                          <Text variant="caption" className="font-sans-semibold text-neem">
                            View
                          </Text>
                        </View>
                      </Pressable>
                    </View>
                  );
                })}
              </Card>
              <Text variant="caption" className="px-4 text-center">
                Renaming or merging an item updates all past payments automatically.
              </Text>
            </ScrollView>
          ) : (
          <FlashList
            data={filteredItems}
            keyExtractor={(i) => String(i.id)}
            keyboardShouldPersistTaps="handled"
            contentContainerClassName="px-5 pt-2 pb-12"
            ListFooterComponent={
              <Text variant="caption" className="px-4 pt-4 text-center">
                Renaming or merging an item updates all past payments automatically.
              </Text>
            }
            renderItem={({ item: i }) => {
              const uses = usage.get(i.id)?.uses ?? 0;
              const deleteReason = blockReasonFor(i.id);
              const canMerge = items.some((other) => other.id !== i.id && !other.archived);
              return (
                <View className="flex-row items-center gap-1 border-b border-border">
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      setSelected(i);
                      setRename(i.name);
                      setMergeInto(null);
                      setMergeQuery("");
                      setError(undefined);
                    }}
                    className="min-h-[48px] flex-1 flex-row items-center justify-between gap-2 py-2 active:opacity-70"
                  >
                    <Text className={cn("flex-1", i.archived && "text-text-muted line-through")} numberOfLines={1}>
                      {i.name}
                    </Text>
                    <Text variant="caption" numberOfLines={1}>
                      {i.categoryName ?? "No category"}
                      {uses > 0 ? ` · ${uses}×` : ""}
                    </Text>
                  </Pressable>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`More actions for ${i.name}`}
                        className="h-[48px] w-[48px] items-center justify-center rounded-full active:bg-surface-muted"
                      >
                        <EllipsisVertical size={18} className="text-text-muted" />
                      </Pressable>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem
                        icon={<Pencil size={16} className="text-text-muted" />}
                        onPress={() => {
                          setRenameTarget(i);
                          setRenameDraft(i.name);
                          setRenameError(undefined);
                        }}
                      >
                        Rename
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        disabled={!canMerge}
                        icon={<GitMerge size={16} className="text-text-muted" />}
                        onPress={() => {
                          setMergePickerFrom(i);
                          setMergePickerQuery("");
                        }}
                      >
                        {canMerge ? "Merge into another…" : "Merge (no other items)"}
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        variant="destructive"
                        disabled={Boolean(deleteReason)}
                        accessibilityLabel={deleteReason ? `Delete disabled: ${deleteReason}` : `Delete ${i.name}`}
                        icon={<Trash2 size={16} className="text-sindoor" />}
                        onPress={() => setDeleteTarget(i)}
                      >
                        {deleteReason ? "Delete · In use" : "Delete"}
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </View>
              );
            }}
          />
          )}
        </View>
      )}

      <Dialog
        open={renameTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setRenameTarget(null);
            setRenameError(undefined);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rename item</DialogTitle>
            <DialogDescription>
              {renameTarget ? `Update "${renameTarget.name}" across all existing payments and rules.` : ""}
            </DialogDescription>
          </DialogHeader>
          <Input
            label="Item name"
            value={renameDraft}
            onChangeText={(t) => {
              setRenameDraft(t);
              setRenameError(undefined);
            }}
            maxLength={60}
            autoFocus
            returnKeyType="done"
            onSubmitEditing={submitDialogRename}
            error={renameError}
          />
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="tertiary">Cancel</Button>
            </DialogClose>
            <Button
              onPress={submitDialogRename}
              disabled={!renameDraft.trim() || renameDraft.trim() === renameTarget?.name}
            >
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={mergePickerFrom !== null}
        onOpenChange={(open) => {
          if (!open) {
            setMergePickerFrom(null);
            setMergePickerQuery("");
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{mergePickerFrom ? `Merge "${mergePickerFrom.name}"` : "Merge item"}</DialogTitle>
            <DialogDescription>
              Choose the item to keep. All payment history, limits, and auto-tag rules will move there.
            </DialogDescription>
          </DialogHeader>
          <SearchField
            value={mergePickerQuery}
            onChangeText={setMergePickerQuery}
            placeholder="Search target item"
          />
          <ScrollView className="max-h-60" keyboardShouldPersistTaps="handled">
            {pickerTargets.length ? (
              pickerTargets.map((target) => (
                <Pressable
                  key={target.id}
                  accessibilityRole="button"
                  onPress={() => {
                    const from = mergePickerFrom;
                    if (!from) return;
                    setMergePickerFrom(null);
                    setMergePickerQuery("");
                    setMergeConfirm({ from, into: target });
                  }}
                  className="min-h-[48px] flex-row items-center justify-between gap-2 rounded-tile px-3 py-2 active:bg-surface-muted"
                >
                  <Text variant="body-strong" className="flex-1" numberOfLines={1}>
                    {target.name}
                  </Text>
                  <Text variant="caption" numberOfLines={1}>
                    {target.categoryName ?? "No category"}
                  </Text>
                </Pressable>
              ))
            ) : (
              <Text variant="caption" className="py-3 text-center">
                No matching items found.
              </Text>
            )}
          </ScrollView>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="tertiary">Cancel</Button>
            </DialogClose>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={mergeConfirm !== null} onOpenChange={(open) => !open && setMergeConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {mergeConfirm ? `Merge into "${mergeConfirm.into.name}"?` : "Merge item?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {mergeConfirm
                ? `Every payment with "${mergeConfirm.from.name}" will show "${mergeConfirm.into.name}" instead. Goals and auto-tag rules will move too. You can undo for 5 seconds.`
                : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onPress={() => {
                if (!mergeConfirm) return;
                const { from, into } = mergeConfirm;
                setMergeConfirm(null);
                run(() => {
                  if (selected?.id === from.id) setSelected(null);
                  setMergeInto(null);
                  setMergeQuery("");
                  scheduleMerge(from.id, `Merged into "${into.name}"`, () =>
                    mutate((db) => mergeItems(db, from.id, into.id)),
                  );
                });
              }}
            >
              Merge
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={deleteTarget !== null} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete unused item?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteTarget ? `Remove "${deleteTarget.name}" permanently?` : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onPress={() => {
                if (!deleteTarget) return;
                const target = deleteTarget;
                setDeleteTarget(null);
                run(() => {
                  mutate((db) => deleteUnusedItem(db, target.id));
                  if (selected?.id === target.id) setSelected(null);
                  notify(`Deleted "${target.name}"`);
                });
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Screen>
  );
}
