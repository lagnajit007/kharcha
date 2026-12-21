import { useMemo, useState } from "react";
import { FlatList, Pressable, ScrollView, TextInput, View } from "react-native";
import { useDb, useQuery } from "@/db/provider";
import {
  InputError,
  listShopDetails,
  mergeShops,
  renameShop,
  setShopMerchantIdentity,
  type ShopRow,
} from "@/db/repo";
import { BUNDLED_BRANDS } from "@/merchants/bundled";
import { usePaymentsUi } from "@/components/payments/payments-ui";
import { useUndoableMerge } from "@/hooks/use-undoable-merge";
import { MerchantAvatar } from "@/components/kharcha/merchant-avatar";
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
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button, Card, Chip, Empty, Input, SearchField, Text, cn, inputClass } from "@/components/ui/primitives";
import { Screen } from "@/components/ui/screen";
import { SCREEN_COPY } from "@/i18n/strings";
import { EllipsisVertical, GitMerge, Pencil, Wallet } from "@/components/ui/icons";

const fieldClass = cn(inputClass, "flex-1");

/**
 * Shop names (PRD B8): bank SMS name the same shop in different ways ("UMBIKA S", umbika@okaxis).
 * Rename a shop or merge duplicates; every past payment follows (edge 19).
 */
export default function Shops() {
  const { mutate } = useDb();
  const { notify } = usePaymentsUi();
  const { pendingHiddenIds, scheduleMerge } = useUndoableMerge(notify);
  const allShops = useQuery(listShopDetails);
  const shops = useMemo(
    () => (pendingHiddenIds.length ? allShops.filter((s) => !pendingHiddenIds.includes(s.id)) : allShops),
    [allShops, pendingHiddenIds],
  );
  const [openId, setOpenId] = useState<number | null>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState<string>();
  const [identityKind, setIdentityKind] = useState<ShopRow["merchantKind"]>("unknown");
  const [identityBrandKey, setIdentityBrandKey] = useState<string | null>(null);
  const [identityQuery, setIdentityQuery] = useState("");
  const [identityError, setIdentityError] = useState<string>();
  const [renameTarget, setRenameTarget] = useState<ShopRow | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [renameError, setRenameError] = useState<string>();
  const [mergePickerFrom, setMergePickerFrom] = useState<ShopRow | null>(null);
  const [mergePickerQuery, setMergePickerQuery] = useState("");
  const [mergeConfirm, setMergeConfirm] = useState<{ from: ShopRow; into: ShopRow } | null>(null);
  const open = shops.find((s) => s.id === openId);

  const findClash = (shopId: number, candidate: string) => {
    const normalized = candidate.trim().replace(/\s+/g, " ").toLowerCase();
    if (!normalized) return undefined;
    return shops.find((s) => s.id !== shopId && s.displayName.trim().replace(/\s+/g, " ").toLowerCase() === normalized);
  };

  const pickerTargets = useMemo(() => {
    if (!mergePickerFrom) return [];
    const base = shops.filter((s) => s.id !== mergePickerFrom.id);
    const q = mergePickerQuery.trim().toLowerCase();
    const list = q
      ? base.filter(
          (s) =>
            s.displayName.toLowerCase().includes(q) ||
            s.aliases.some((a) => a.toLowerCase().includes(q)) ||
            s.upiIds.some((u) => u.toLowerCase().includes(q)),
        )
      : base;
    return list.slice(0, 30);
  }, [shops, mergePickerFrom, mergePickerQuery]);

  const identityBrands = useMemo(() => {
    const q = identityQuery.trim().toLowerCase();
    const brands = q
      ? BUNDLED_BRANDS.filter((brand) => `${brand.displayName} ${brand.category} ${brand.aliases.join(" ")}`.toLowerCase().includes(q))
      : BUNDLED_BRANDS;
    return brands.slice(0, 8);
  }, [identityQuery]);

  const select = (s: ShopRow) => {
    setOpenId(openId === s.id ? null : s.id);
    setName(s.displayName);
    setError(undefined);
    setIdentityKind(s.merchantKind);
    setIdentityBrandKey(s.identityBrandKey);
    setIdentityQuery("");
    setIdentityError(undefined);
  };

  function saveIdentity() {
    if (!open) return;
    try {
      mutate((db) =>
        setShopMerchantIdentity(db, open.id, identityKind, identityKind === "business" ? identityBrandKey : null),
      );
      setIdentityError(undefined);
      notify("Shop identity updated");
    } catch (e) {
      setIdentityError(e instanceof InputError ? e.message : "Couldn't update this shop. Please try again.");
    }
  }

  function save() {
    if (!open) return;
    const clash = findClash(open.id, name);
    if (clash) {
      setError(`"${clash.displayName}" already exists. Use Merge below instead.`);
      return;
    }
    try {
      const next = name.trim();
      mutate((db) => renameShop(db, open.id, next));
      setOpenId(null);
      notify(`Renamed to "${next}"`);
    } catch (e) {
      setError(e instanceof InputError ? e.message : "Couldn't rename. Please try again.");
    }
  }

  function submitDialogRename() {
    if (!renameTarget) return;
    setRenameError(undefined);
    const next = renameDraft.trim().replace(/\s+/g, " ");
    const clash = findClash(renameTarget.id, next);
    if (clash) {
      setRenameError(`"${clash.displayName}" already exists. Use Merge instead so shops aren't combined by accident.`);
      return;
    }
    try {
      mutate((db) => renameShop(db, renameTarget.id, next));
      if (openId === renameTarget.id) setName(next);
      setRenameTarget(null);
      notify(`Renamed to "${next}"`);
    } catch (e) {
      setRenameError(e instanceof InputError ? e.message : "Couldn't rename. Please try again.");
    }
  }

  function merge(into: ShopRow) {
    if (!open) return;
    setMergeConfirm({ from: open, into });
  }

  const featured = open ?? shops[0] ?? null;

  return (
    <Screen
      title={SCREEN_COPY.shops.title}
      subtitle={SCREEN_COPY.shops.subtitle}
      showSettings={false}
      headerRight={
        shops.length > 1 && featured ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Merge ${featured.displayName} into another shop`}
            hitSlop={6}
            onPress={() => {
              setMergePickerFrom(featured);
              setMergePickerQuery("");
            }}
            className="min-h-10 items-center justify-center rounded-full border border-border bg-surface px-3.5 py-1.5 active:bg-surface-muted"
          >
            <Text variant="label" className="text-neem">
              Merge
            </Text>
          </Pressable>
        ) : undefined
      }
    >
      <FlatList
        data={shops}
        keyExtractor={(s) => String(s.id)}
        keyboardShouldPersistTaps="handled"
        contentContainerClassName="px-5 pb-28"
        ListHeaderComponent={
          featured ? (
            <View className="gap-3 pb-3 pt-1">
              <Card className="gap-3">
                <View className="flex-row items-start justify-between gap-3">
                  <View className="min-w-0 flex-1 flex-row items-center gap-3">
                    <MerchantAvatar
                      size={48}
                      merchant={{
                        shopId: featured.id,
                        displayName: featured.displayName,
                        merchantKind: featured.merchantKind,
                        logoUri: featured.logoUri,
                        bundledKey: featured.bundledKey,
                        cacheKey: featured.cacheKey,
                        domain: featured.verifiedDomain,
                        logoStatus: featured.logoStatus,
                        userConfirmed: featured.userConfirmed,
                      }}
                    />
                    <View className="min-w-0 flex-1 gap-0.5">
                      <Text variant="heading" numberOfLines={1}>
                        {featured.displayName}
                      </Text>
                      <Text variant="caption" style={{ fontVariant: ["tabular-nums"] }}>
                        {featured.payments} {featured.payments === 1 ? "payment" : "payments"}
                      </Text>
                    </View>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Rename ${featured.displayName}`}
                    hitSlop={6}
                    onPress={() => {
                      setRenameTarget(featured);
                      setRenameDraft(featured.displayName);
                      setRenameError(undefined);
                    }}
                    className="min-h-10 items-center justify-center rounded-full border border-border bg-surface-muted px-3.5 py-1.5 active:opacity-80"
                  >
                    <Text variant="caption" className="font-sans-semibold text-neem">
                      Rename
                    </Text>
                  </Pressable>
                </View>

                {(featured.aliases.length > 0 || featured.upiIds.length > 0) && (
                  <View className="gap-1.5 border-t border-border pt-2.5">
                    <Text variant="caption">UPI IDs &amp; aliases</Text>
                    <View className="flex-row flex-wrap gap-1.5">
                      {[...featured.upiIds, ...featured.aliases]
                        .filter(Boolean)
                        .slice(0, 6)
                        .map((token) => (
                          <View key={token} className="rounded-full bg-surface-muted px-3 py-1">
                            <Text variant="caption">{token}</Text>
                          </View>
                        ))}
                    </View>
                  </View>
                )}
              </Card>
              <Text variant="label" className="text-text-muted">
                All shops
              </Text>
            </View>
          ) : undefined
        }
        ListEmptyComponent={
          <Empty
            icon={<Wallet size={24} className="text-text-muted" />}
            title="No shops yet"
            body="Shops appear here as you add payments or Kharcha reads them from bank SMS."
          />
        }
        renderItem={({ item: s }) => (
          <View className={cn("border-b border-border py-2.5", openId === s.id && "gap-3 pb-3")}>
            <View className="flex-row items-center gap-1">
              <Pressable
                accessibilityRole="button"
                onPress={() => select(s)}
                className="min-h-[48px] flex-1 flex-row items-center gap-3 active:opacity-70"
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
                  {(s.aliases.length > 0 || s.upiIds.length > 0) && (
                    <Text variant="caption" numberOfLines={openId === s.id ? undefined : 1}>
                      {[...s.aliases, ...s.upiIds].filter(Boolean).join(" · ")}
                    </Text>
                  )}
                </View>
              </Pressable>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`More actions for ${s.displayName}`}
                    className="h-[48px] w-[48px] items-center justify-center rounded-full active:bg-surface-muted"
                  >
                    <EllipsisVertical size={18} className="text-text-muted" />
                  </Pressable>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem
                    icon={<Pencil size={16} className="text-text-muted" />}
                    onPress={() => {
                      setRenameTarget(s);
                      setRenameDraft(s.displayName);
                      setRenameError(undefined);
                    }}
                  >
                    Rename
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    disabled={shops.length <= 1}
                    icon={<GitMerge size={16} className="text-text-muted" />}
                    onPress={() => {
                      setMergePickerFrom(s);
                      setMergePickerQuery("");
                    }}
                  >
                    {shops.length > 1 ? "Merge into another…" : "Merge (no other shops)"}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </View>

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
                {error && <Text className="text-sindoor">{error}</Text>}
                <View className="gap-2 rounded-card border border-border bg-surface p-3">
                  <Text variant="label">Shop identity</Text>
                  <Text variant="caption">Correct whether this is a business or person. Choose a brand only when you’re sure.</Text>
                  <View className="flex-row flex-wrap gap-2">
                    {([
                      ["business", "Business"],
                      ["individual", "Person"],
                      ["unknown", "Not sure"],
                    ] as const).map(([kind, label]) => (
                      <Chip
                        key={kind}
                        label={label}
                        selected={identityKind === kind}
                        onPress={() => {
                          setIdentityKind(kind);
                          if (kind !== "business") setIdentityBrandKey(null);
                        }}
                      />
                    ))}
                  </View>
                  {identityKind === "business" && (
                    <>
                      <SearchField
                        value={identityQuery}
                        onChangeText={setIdentityQuery}
                        placeholder="Find a brand (optional)"
                        accessibilityLabel="Find a merchant brand"
                      />
                      <View className="flex-row flex-wrap gap-2">
                        <Chip label="No brand" selected={!identityBrandKey} onPress={() => setIdentityBrandKey(null)} />
                        {identityBrands.map((brand) => (
                          <Chip
                            key={brand.key}
                            label={brand.displayName}
                            selected={identityBrandKey === brand.key}
                            onPress={() => setIdentityBrandKey(brand.key)}
                          />
                        ))}
                      </View>
                      {identityBrands.length === 0 && <Text variant="caption">No matching brand. You can leave this unbranded.</Text>}
                    </>
                  )}
                  {identityError && <Text className="text-sindoor">{identityError}</Text>}
                  <Button
                    variant="secondary"
                    onPress={saveIdentity}
                    disabled={identityKind === s.merchantKind && identityBrandKey === s.identityBrandKey}
                  >
                    Save identity
                  </Button>
                </View>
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

      <Dialog
        open={renameTarget !== null}
        onOpenChange={(openState) => {
          if (!openState) {
            setRenameTarget(null);
            setRenameError(undefined);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rename shop</DialogTitle>
            <DialogDescription>
              {renameTarget ? `Update "${renameTarget.displayName}" across all past payments.` : ""}
            </DialogDescription>
          </DialogHeader>
          <Input
            label="Shop name"
            value={renameDraft}
            onChangeText={(t) => {
              setRenameDraft(t);
              setRenameError(undefined);
            }}
            maxLength={120}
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
              disabled={!renameDraft.trim() || renameDraft.trim() === renameTarget?.displayName}
            >
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={mergePickerFrom !== null}
        onOpenChange={(openState) => {
          if (!openState) {
            setMergePickerFrom(null);
            setMergePickerQuery("");
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{mergePickerFrom ? `Merge "${mergePickerFrom.displayName}"` : "Merge shop"}</DialogTitle>
            <DialogDescription>
              Choose the shop to keep. All payments, aliases, UPI IDs, and rules will move there.
            </DialogDescription>
          </DialogHeader>
          <SearchField
            value={mergePickerQuery}
            onChangeText={setMergePickerQuery}
            placeholder="Search target shop"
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
                  className="min-h-[48px] flex-row items-center justify-between gap-3 rounded-tile px-2 py-2 active:bg-surface-muted"
                >
                  <MerchantAvatar
                    merchant={{
                      shopId: target.id,
                      displayName: target.displayName,
                      merchantKind: target.merchantKind,
                      logoUri: target.logoUri,
                      bundledKey: target.bundledKey,
                      cacheKey: target.cacheKey,
                      domain: target.verifiedDomain,
                      logoStatus: target.logoStatus,
                      userConfirmed: target.userConfirmed,
                    }}
                    size={32}
                  />
                  <Text variant="body-strong" className="flex-1" numberOfLines={1}>
                    {target.displayName}
                  </Text>
                  <Text variant="caption" numberOfLines={1}>
                    {target.payments}×
                  </Text>
                </Pressable>
              ))
            ) : (
              <Text variant="caption" className="py-3 text-center">
                No matching shops found.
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

      <AlertDialog open={mergeConfirm !== null} onOpenChange={(openState) => !openState && setMergeConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {mergeConfirm ? `Merge into "${mergeConfirm.into.displayName}"?` : "Merge shop?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {mergeConfirm
                ? `${mergeConfirm.from.payments} ${mergeConfirm.from.payments === 1 ? "payment" : "payments"} from "${mergeConfirm.from.displayName}" will move to "${mergeConfirm.into.displayName}", along with its names and UPI IDs. You can undo for 5 seconds.`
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
                if (openId === from.id) setOpenId(null);
                scheduleMerge(from.id, `Merged into "${into.displayName}"`, () =>
                  mutate((db) => mergeShops(db, from.id, into.id)),
                );
              }}
            >
              Merge
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Screen>
  );
}
