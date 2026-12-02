import { useMemo, useState } from "react";
import { Alert, Pressable, ScrollView, View } from "react-native";
import { FlashList } from "@shopify/flash-list";
import { useDb, useQuery } from "@/db/provider";
import {
  InputError,
  addItem,
  archiveItem,
  deleteUnusedItem,
  itemUsage,
  listCategories,
  listItems,
  mergeItems,
  renameItem,
  setItemCategory,
  type ItemRow,
} from "@/db/repo";
import { usePaymentsUi } from "@/components/payments/payments-ui";
import { Button, Chip, Input, SearchField, Text, cn } from "@/components/ui/primitives";
import { Screen } from "@/components/ui/screen";

/** Categories and items (A7): search, add, rename, merge, archive, and remove unused items. */
export default function ManageItems() {
  const { mutate } = useDb();
  const { notify } = usePaymentsUi();
  const items = useQuery((db) => listItems(db));
  const usage = useQuery(itemUsage);
  const categories = useQuery(listCategories);
  const [selected, setSelected] = useState<ItemRow | null>(null);
  const [query, setQuery] = useState("");
  const [mergeQuery, setMergeQuery] = useState("");
  const [draft, setDraft] = useState("");
  const [rename, setRename] = useState("");
  const [mergeInto, setMergeInto] = useState<number | null>(null);
  const [error, setError] = useState<string>();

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
    return q ? items.filter((i) => i.name.toLowerCase().includes(q)) : items;
  }, [items, query]);

  const mergeTargets = useMemo(() => {
    const base = items.filter((i) => i.id !== selected?.id && !i.archived);
    const q = mergeQuery.trim().toLowerCase();
    const list = q ? base.filter((i) => i.name.toLowerCase().includes(q)) : base;
    return list.slice(0, 30);
  }, [items, selected, mergeQuery]);

  const selectedUses = selected ? (usage.get(selected.id)?.uses ?? 0) : 0;

  return (
    <Screen title="Manage items" showSettings={false}>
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
              notify(`Added "${name}"`);
            })
          }
        >
          Add
        </Button>
      </View>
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
                Alert.alert(
                  `Merge into ${into.name}?`,
                  `Every payment with ${selected.name} will show ${into.name} instead. Goals and auto-tag rules will move too. This can't be undone.`,
                  [
                    { text: "Cancel", style: "cancel" },
                    {
                      text: "Merge",
                      onPress: () =>
                        run(() => {
                          mutate((db) => mergeItems(db, selected.id, into.id));
                          setSelected(null);
                          setMergeInto(null);
                          setMergeQuery("");
                          notify(`Merged into "${into.name}"`);
                        }),
                    },
                  ],
                );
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
          {selectedUses === 0 && (
            <Button
              variant="destructive"
              onPress={() =>
                Alert.alert("Delete unused item?", `Remove "${selected.name}" permanently?`, [
                  { text: "Keep", style: "cancel" },
                  {
                    text: "Delete",
                    style: "destructive",
                    onPress: () =>
                      run(() => {
                        const deletedName = selected.name;
                        mutate((db) => deleteUnusedItem(db, selected.id));
                        setSelected(null);
                        notify(`Deleted "${deletedName}"`);
                      }),
                  },
                ])
              }
            >
              Delete unused item
            </Button>
          )}
          <Button variant="tertiary" onPress={() => setSelected(null)}>
            Back to all items
          </Button>
        </ScrollView>
      ) : (
        <View className="flex-1">
          <View className="px-5 pb-2">
            <SearchField value={query} onChangeText={setQuery} placeholder="Search items" />
          </View>
          <FlashList
            data={filteredItems}
            keyExtractor={(i) => String(i.id)}
            contentContainerClassName="px-5 pb-12"
            renderItem={({ item: i }) => {
              const uses = usage.get(i.id)?.uses ?? 0;
              return (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setSelected(i);
                    setRename(i.name);
                    setMergeInto(null);
                    setMergeQuery("");
                    setError(undefined);
                  }}
                  className="min-h-12 flex-row items-center justify-between border-b border-border py-2 active:opacity-70"
                >
                  <Text className={cn(i.archived && "text-text-muted line-through")}>{i.name}</Text>
                  <Text variant="caption">
                    {i.categoryName ?? "No category"}
                    {uses > 0 ? ` · ${uses}×` : ""}
                  </Text>
                </Pressable>
              );
            }}
          />
        </View>
      )}
    </Screen>
  );
}
