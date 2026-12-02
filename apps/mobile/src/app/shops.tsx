import { useState } from "react";
import { Alert, FlatList, Pressable, TextInput, View } from "react-native";
import { useDb, useQuery } from "@/db/provider";
import { InputError, listShopDetails, mergeShops, renameShop, type ShopRow } from "@/db/repo";
import { Button, Chip, Empty, Text, cn } from "@/components/ui/primitives";
import { Screen } from "@/components/ui/screen";
import { Wallet } from "@/components/ui/icons";

const fieldClass = "h-12 flex-1 rounded-control border border-border bg-surface px-3 text-base text-foreground";

/**
 * Shop names (PRD B8): bank SMS name the same shop in different ways ("UMBIKA S", umbika@okaxis).
 * Rename a shop or merge duplicates; every past payment follows (edge 19).
 */
export default function Shops() {
  const { mutate } = useDb();
  const shops = useQuery(listShopDetails);
  const [openId, setOpenId] = useState<number | null>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState<string>();
  const open = shops.find((s) => s.id === openId);

  const select = (s: ShopRow) => {
    setOpenId(openId === s.id ? null : s.id);
    setName(s.displayName);
    setError(undefined);
  };

  function save() {
    if (!open) return;
    try {
      mutate((db) => renameShop(db, open.id, name));
      setOpenId(null);
    } catch (e) {
      setError(e instanceof InputError ? e.message : "Couldn't rename. Please try again.");
    }
  }

  function merge(into: ShopRow) {
    if (!open) return;
    Alert.alert(
      `Merge into ${into.displayName}?`,
      `${open.payments} ${open.payments === 1 ? "payment" : "payments"} from ${open.displayName} will move to ${into.displayName}, along with its names and UPI IDs.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Merge",
          onPress: () => {
            mutate((db) => mergeShops(db, open.id, into.id));
            setOpenId(null);
          },
        },
      ],
    );
  }

  return (
    <Screen title="Shop names" showSettings={false}>
      <FlatList
        data={shops}
        keyExtractor={(s) => String(s.id)}
        contentContainerClassName="px-4 pb-28"
        ListEmptyComponent={
          <Empty
            icon={<Wallet size={24} className="text-secondary" />}
            title="No shops yet"
            body="Shops appear here as you add payments or Kharcha reads them from bank SMS."
          />
        }
        renderItem={({ item: s }) => (
          <View className={cn("border-b border-border py-3", openId === s.id && "gap-3")}>
            <Pressable accessibilityRole="button" onPress={() => select(s)} className="gap-1 active:opacity-70">
              <View className="flex-row justify-between">
                <Text className="font-semibold">{s.displayName}</Text>
                <Text variant="small">
                  {s.payments} {s.payments === 1 ? "payment" : "payments"}
                </Text>
              </View>
              {(s.aliases.length > 0 || s.upiIds.length > 0) && (
                <Text variant="small" numberOfLines={openId === s.id ? undefined : 1}>
                  Also: {[...s.aliases, ...s.upiIds].join(", ")}
                </Text>
              )}
            </Pressable>

            {openId === s.id && (
              <>
                <View className="flex-row gap-2">
                  <TextInput
                    accessibilityLabel="Shop name"
                    value={name}
                    onChangeText={setName}
                    className={fieldClass}
                    maxLength={120}
                  />
                  <Button onPress={save} disabled={!name.trim() || name.trim() === s.displayName}>
                    Save
                  </Button>
                </View>
                {error && <Text className="text-danger">{error}</Text>}
                {shops.length > 1 && (
                  <>
                    <Text variant="label">Same shop as…</Text>
                    <View className="flex-row flex-wrap gap-2">
                      {shops
                        .filter((x) => x.id !== s.id)
                        .slice(0, 12)
                        .map((x) => (
                          <Chip key={x.id} label={x.displayName} onPress={() => merge(x)} />
                        ))}
                    </View>
                  </>
                )}
              </>
            )}
          </View>
        )}
      />
    </Screen>
  );
}
