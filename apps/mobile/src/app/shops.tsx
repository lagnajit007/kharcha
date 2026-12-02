import { useState } from "react";
import { Alert, FlatList, Pressable, TextInput, View } from "react-native";
import { useDb, useQuery } from "@/db/provider";
import {
  InputError,
  clearShopLogo,
  listShopDetails,
  mergeShops,
  renameShop,
  setShopDomainAndRetry,
  type ShopRow,
} from "@/db/repo";
import { MerchantAvatar } from "@/components/kharcha/merchant-avatar";
import { Button, Chip, Empty, Text, cn, inputClass } from "@/components/ui/primitives";
import { useThemeColors } from "@/components/ui/theme";
import { Screen } from "@/components/ui/screen";
import { Wallet } from "@/components/ui/icons";

const fieldClass = cn(inputClass, "flex-1");

/**
 * Shop names (PRD B8): bank SMS name the same shop in different ways ("UMBIKA S", umbika@okaxis).
 * Rename a shop or merge duplicates; every past payment follows (edge 19).
 */
export default function Shops() {
  const { mutate } = useDb();
  const colors = useThemeColors();
  const shops = useQuery(listShopDetails);
  const [openId, setOpenId] = useState<number | null>(null);
  const [name, setName] = useState("");
  const [domainDraft, setDomainDraft] = useState("");
  const [error, setError] = useState<string>();
  const open = shops.find((s) => s.id === openId);

  const select = (s: ShopRow) => {
    setOpenId(openId === s.id ? null : s.id);
    setName(s.displayName);
    setDomainDraft(s.verifiedDomain ?? "");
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
        contentContainerClassName="px-5 pb-28"
        ListEmptyComponent={
          <Empty
            icon={<Wallet size={24} className="text-text-muted" />}
            title="No shops yet"
            body="Shops appear here as you add payments or Kharcha reads them from bank SMS."
          />
        }
        renderItem={({ item: s }) => (
          <View className={cn("border-b border-border py-3", openId === s.id && "gap-3")}>
            <Pressable
              accessibilityRole="button"
              onPress={() => select(s)}
              className="flex-row items-center gap-3 active:opacity-70"
            >
              <MerchantAvatar
                merchant={{
                  shopId: s.id,
                  displayName: s.displayName,
                  merchantKind: s.merchantKind,
                  logoUri: s.logoUri,
                  bundledKey: s.bundledKey,
                  cacheKey: s.cacheKey,
                  domain: s.verifiedDomain,
                  logoStatus: s.logoStatus,
                  userConfirmed: s.userConfirmed,
                }}
              />
              <View className="flex-1 gap-0.5">
                <View className="flex-row justify-between gap-2">
                  <Text className="flex-1 font-sans-semibold" numberOfLines={1}>
                    {s.displayName}
                  </Text>
                  <Text variant="caption">
                    {s.payments} {s.payments === 1 ? "payment" : "payments"}
                  </Text>
                </View>
                <Text variant="caption" numberOfLines={openId === s.id ? undefined : 1}>
                  {s.logoUri || s.bundledKey
                    ? [s.verifiedDomain, "Logo found", ...s.aliases, ...s.upiIds].filter(Boolean).join(" · ")
                    : ["Local merchant · No logo", ...s.aliases, ...s.upiIds].filter(Boolean).join(" · ")}
                </Text>
              </View>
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
                <View className="flex-row gap-2">
                  <TextInput
                    accessibilityLabel="Website domain"
                    placeholder="Website domain (e.g. swiggy.com)"
                    placeholderTextColor={colors.textFaint}
                    value={domainDraft}
                    onChangeText={setDomainDraft}
                    autoCapitalize="none"
                    className={fieldClass}
                    maxLength={120}
                  />
                  <Button
                    variant="secondary"
                    size="md"
                    disabled={!domainDraft.trim()}
                    onPress={() => {
                      setError(undefined);
                      try {
                        mutate((db) => setShopDomainAndRetry(db, s.id, domainDraft));
                      } catch (e) {
                        setError(e instanceof InputError ? e.message : "Couldn't save domain.");
                      }
                    }}
                  >
                    Verify
                  </Button>
                </View>
                {(s.logoUri || s.bundledKey) && (
                  <Button
                    variant="tertiary"
                    size="md"
                    className="self-start"
                    onPress={() => mutate((db) => clearShopLogo(db, s.id))}
                  >
                    Remove logo
                  </Button>
                )}
                {error && <Text className="text-sindoor">{error}</Text>}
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
