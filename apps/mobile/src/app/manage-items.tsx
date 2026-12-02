import { useMemo, useState } from "react";
import { Alert, Pressable, View } from "react-native";
import { FlashList } from "@shopify/flash-list";
import { useDb, useQuery } from "@/db/provider";
import {
  InputError,
  addItem,
  archiveItem,
  listCategories,
  listItems,
  mergeItems,
  renameItem,
  setItemCategory,
  type ItemRow,
} from "@/db/repo";
import { Button, Chip, Input, Text, cn } from "@/components/ui/primitives";
import { Screen } from "@/components/ui/screen";

/** Categories and items (A7): add, rename, merge, archive and re-categorise, keeping every past payment. */
export default function ManageItems() {
  const { mutate } = useDb();
  const items = useQuery((db) => listItems(db));
  const categories = useQuery(listCategories);
  const [selected, setSelected] = useState<ItemRow | null>(null);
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

  const others = useMemo(() => items.filter((i) => i.id !== selected?.id && !i.archived), [items, selected]);

  return (
    <Screen title="Items" showSettings={false}>
      <View className="flex-row items-end gap-2 px-4 pb-3">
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
              mutate((db) => addItem(db, draft));
              setDraft("");
            })
          }
        >
          Add
        </Button>
      </View>
      {error && <Text className="px-4 text-sindoor">{error}</Text>}

      {selected ? (
        <View className="gap-4 px-4">
          <Text variant="heading">{selected.name}</Text>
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
                  mutate((db) => renameItem(db, selected.id, rename));
                  setSelected(null);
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
                  })
                }
              />
            ))}
          </View>

          <Text variant="label">Merge into another item</Text>
          <View className="flex-row flex-wrap gap-2">
            {others.slice(0, 30).map((o) => (
              <Chip key={o.id} label={o.name} selected={mergeInto === o.id} onPress={() => setMergeInto(o.id)} />
            ))}
          </View>
          <Button
            variant="secondary"
            disabled={!mergeInto}
            onPress={() => {
              const into = others.find((o) => o.id === mergeInto);
              if (!into) return;
              Alert.alert(
                `Merge into ${into.name}?`,
                `Every payment with ${selected.name} will show ${into.name} instead. This can't be undone.`,
                [
                  { text: "Cancel", style: "cancel" },
                  {
                    text: "Merge",
                    onPress: () =>
                      run(() => {
                        mutate((db) => mergeItems(db, selected.id, into.id));
                        setSelected(null);
                        setMergeInto(null);
                      }),
                  },
                ],
              );
            }}
          >
            Merge
          </Button>

          <Button
            variant="tertiary"
            onPress={() =>
              run(() => {
                mutate((db) => archiveItem(db, selected.id, !selected.archived));
                setSelected(null);
              })
            }
          >
            {selected.archived ? "Bring back" : "Archive (keeps its history)"}
          </Button>
          <Button variant="tertiary" onPress={() => setSelected(null)}>
            Back to all items
          </Button>
        </View>
      ) : (
        <FlashList
          data={items}
          keyExtractor={(i) => String(i.id)}
          contentContainerClassName="px-4 pb-10"
          renderItem={({ item: i }) => (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setSelected(i);
                setRename(i.name);
                setMergeInto(null);
              }}
              className="min-h-12 flex-row items-center justify-between border-b border-border py-2 active:opacity-70"
            >
              <Text className={cn(i.archived && "text-text-muted line-through")}>{i.name}</Text>
              <Text variant="caption">{i.categoryName ?? "No category"}</Text>
            </Pressable>
          )}
        />
      )}
    </Screen>
  );
}
