import { useMemo, useState } from "react";
import { View } from "react-native";
import { BottomSheetScrollView, BottomSheetTextInput } from "@gorhom/bottom-sheet";
import type { BottomSheetModal } from "@gorhom/bottom-sheet";
import { AppBottomSheetModal } from "@/components/ui/bottom-sheet";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQuery } from "@/db/provider";
import { countPayments, listCategories, listShops, type PaymentFilters } from "@/db/repo";
import { DATE_PRESETS, datePresetRange, monthName, monthRange, type DatePreset } from "@/lib/days";
import { parseRupees } from "@/lib/money";
import { UPI_APPS } from "@/lib/starter";
import { useNow } from "@/hooks/use-now";
import { Button, Chip, SearchField, Text } from "@/components/ui/primitives";
import { useThemeColors } from "@/components/ui/theme";
import { useMonthPeriod } from "@/components/period/month-period";

export type StagedFilters = {
  datePreset: DatePreset;
  useGlobalMonth: boolean;
  status?: "untagged" | "tagged";
  direction?: "debit" | "credit";
  categoryIds: number[];
  itemId?: number;
  shopId?: number;
  upiApp?: string;
  minRupees: string;
  maxRupees: string;
};

export const EMPTY_STAGED_FILTERS: StagedFilters = {
  datePreset: "all",
  useGlobalMonth: true,
  categoryIds: [],
  minRupees: "",
  maxRupees: "",
};

/** Converts UI filter state into SQL-backed `PaymentFilters` (DESIGN_RULES §7). */
export function toPaymentFilters(s: StagedFilters, query: string, now: number, monthOffset = 0): PaymentFilters {
  const range = s.useGlobalMonth ? monthRange(now, monthOffset) : datePresetRange(s.datePreset, now);
  const minPaise = s.minRupees.trim() ? (parseRupees(s.minRupees) ?? undefined) : undefined;
  const maxPaise = s.maxRupees.trim() ? (parseRupees(s.maxRupees) ?? undefined) : undefined;
  return {
    query: query.trim() || undefined,
    status: s.status,
    direction: s.direction,
    from: range.from,
    to: range.to,
    categoryIds: s.categoryIds.length ? s.categoryIds : undefined,
    itemId: s.itemId,
    shopId: s.shopId,
    upiApp: s.upiApp,
    minPaise,
    maxPaise,
  };
}

export function activeAdvancedCount(s: StagedFilters): number {
  let n = 0;
  if (s.status !== undefined) n++;
  if (!s.useGlobalMonth) n++;
  if (s.direction) n++;
  if (s.categoryIds.length) n++;
  if (s.itemId !== undefined) n++;
  if (s.shopId !== undefined) n++;
  if (s.upiApp !== undefined) n++;
  if (s.minRupees.trim() || s.maxRupees.trim()) n++;
  return n;
}

function amountFilterError(s: StagedFilters): string | null {
  const minText = s.minRupees.trim();
  const maxText = s.maxRupees.trim();
  const min = minText ? parseRupees(minText) : null;
  const max = maxText ? parseRupees(maxText) : null;
  if (minText && min === null) return "Enter a valid minimum amount greater than zero, with up to two decimal places.";
  if (maxText && max === null) return "Enter a valid maximum amount greater than zero, with up to two decimal places.";
  if (min !== null && max !== null && min > max) return "Minimum amount must be less than or equal to maximum amount.";
  return null;
}

/**
 * Reusable advanced filter bottom sheet (DESIGN_RULES §7, §10): staged filters with searchable
 * category & merchant pickers, live SQLite match count, Reset, and explicit Apply.
 */
export function FilterSheet({onClose,
  sheetRef,
  applied,
  query,
  onApply,
}: {
  onClose?:()=>void; sheetRef: React.RefObject<BottomSheetModal | null>;
  applied: StagedFilters;
  query: string;
  onApply: (next: StagedFilters) => void;
}) {
  const insets = useSafeAreaInsets();
  const now = useNow();
  const { monthOffset } = useMonthPeriod();
  const globalMonthLabel = monthName(now, monthOffset);
  const colors = useThemeColors();
  const categories = useQuery(listCategories);
  const shops = useQuery(listShops);

  const [draft, setDraft] = useState<StagedFilters>(applied);
  const [catSearch, setCatSearch] = useState("");
  const [shopSearch, setShopSearch] = useState("");
  const amountError = amountFilterError(draft);

  const draftSql = useMemo(() => toPaymentFilters(draft, query, now, monthOffset), [draft, query, now, monthOffset]);
  const matchCount = useQuery((db) => countPayments(db, draftSql), [draftSql]);

  const filteredCats = useMemo(() => {
    const q = catSearch.trim().toLowerCase();
    return q ? categories.filter((c) => c.name.toLowerCase().includes(q)) : categories;
  }, [categories, catSearch]);

  const filteredShops = useMemo(() => {
    const q = shopSearch.trim().toLowerCase();
    const list = q ? shops.filter((s) => s.displayName.toLowerCase().includes(q)) : shops;
    return list.slice(0, 18);
  }, [shops, shopSearch]);

  const toggleCat = (id: number) => {
    setDraft((d) => ({
      ...d,
      categoryIds: d.categoryIds.includes(id) ? d.categoryIds.filter((c) => c !== id) : [...d.categoryIds, id],
    }));
  };

  return (
    <AppBottomSheetModal onDismiss={onClose}
      ref={sheetRef}
      snapPoints={["88%"]}
      enableDynamicSizing={false}
      keyboardBehavior="interactive"
      android_keyboardInputMode="adjustResize"
      onChange={(idx) => {
        if (idx >= 0) {
          setDraft(applied);
          setCatSearch("");
          setShopSearch("");
        }
      }}
    >
      <View className="flex-1">
        <BottomSheetScrollView keyboardShouldPersistTaps="handled" contentContainerClassName="gap-5 px-5 pb-6 pt-2">
          <View className="flex-row items-center justify-between">
            <Text variant="screen-title">Filters</Text>
            <Button
              variant="tertiary"
              size="md"
              onPress={() => {
                setDraft({ ...EMPTY_STAGED_FILTERS });
                setCatSearch("");
                setShopSearch("");
              }}
            >
              Reset
            </Button>
          </View>

          <View className="gap-2">
            <Text variant="label">Status</Text>
            <View className="flex-row flex-wrap gap-2">
              {(
                [
                  [undefined, "All"],
                  ["untagged", "To tag"],
                  ["tagged", "Tagged"],
                ] as const
              ).map(([val, label]) => (
                <Chip
                  key={label}
                  label={label}
                  selected={draft.status === val}
                  onPress={() => setDraft((d) => ({ ...d, status: val }))}
                />
              ))}
            </View>
          </View>

          <View className="gap-2">
            <Text variant="label">Date range</Text>
            <View className="flex-row flex-wrap gap-2">
              {DATE_PRESETS.map((p) => (
                <Chip
                  key={p.id}
                  label={p.label}
                  selected={!draft.useGlobalMonth && draft.datePreset === p.id}
                  onPress={() => setDraft((d) => ({ ...d, useGlobalMonth: false, datePreset: p.id }))}
                />
              ))}
            </View>
            {!draft.useGlobalMonth && (
              <Button
                variant="tertiary"
                size="md"
                onPress={() => setDraft((d) => ({ ...d, useGlobalMonth: true, datePreset: "all" }))}
              >
                Back to {globalMonthLabel}
              </Button>
            )}
          </View>

          <View className="gap-2">
            <Text variant="label">Type</Text>
            <View className="flex-row flex-wrap gap-2">
              {(
                [
                  [undefined, "All"],
                  ["debit", "Expenses"],
                  ["credit", "Income"],
                ] as const
              ).map(([val, label]) => (
                <Chip
                  key={label}
                  label={label}
                  selected={draft.direction === val}
                  onPress={() => setDraft((d) => ({ ...d, direction: val }))}
                />
              ))}
            </View>
          </View>

          <View className="gap-2">
            <Text variant="label">
              Categories{draft.categoryIds.length ? ` (${draft.categoryIds.length} selected)` : ""}
            </Text>
            {categories.length > 6 && (
              <SearchField
                value={catSearch}
                onChangeText={setCatSearch}
                placeholder="Search categories"
                className="border border-border bg-surface"
              />
            )}
            <View className="flex-row flex-wrap gap-2">
              {filteredCats.map((c) => (
                <Chip
                  key={c.id}
                  label={c.name}
                  selected={draft.categoryIds.includes(c.id)}
                  onPress={() => toggleCat(c.id)}
                />
              ))}
            </View>
          </View>

          {shops.length > 0 && (
            <View className="gap-2">
              <Text variant="label">Merchant</Text>
              {shops.length > 6 && (
                <SearchField
                  value={shopSearch}
                  onChangeText={setShopSearch}
                  placeholder="Search merchants"
                  className="border border-border bg-surface"
                />
              )}
              <View className="flex-row flex-wrap gap-2">
                {filteredShops.map((s) => (
                  <Chip
                    key={s.id}
                    label={s.displayName}
                    selected={draft.shopId === s.id}
                    onPress={() => setDraft((d) => ({ ...d, shopId: d.shopId === s.id ? undefined : s.id }))}
                  />
                ))}
              </View>
            </View>
          )}

          <View className="gap-2">
            <Text variant="label">Amount (₹)</Text>
            <View className="flex-row flex-wrap gap-2">
              <Chip
                label="₹500+"
                selected={draft.minRupees === "500" && !draft.maxRupees.trim()}
                onPress={() =>
                  setDraft((d) =>
                    d.minRupees === "500" && !d.maxRupees.trim()
                      ? { ...d, minRupees: "", maxRupees: "" }
                      : { ...d, minRupees: "500", maxRupees: "" },
                  )
                }
              />
            </View>
            <View className="flex-row gap-3">
              <BottomSheetTextInput
                accessibilityLabel="Minimum amount"
                placeholder="Min ₹"
                placeholderTextColor={colors.textFaint}
                keyboardType="numeric"
                value={draft.minRupees}
                onChangeText={(v) => setDraft((d) => ({ ...d, minRupees: v }))}
                className="min-h-12 flex-1 rounded-input border border-border bg-surface px-4 font-sans text-body text-text"
              />
              <BottomSheetTextInput
                accessibilityLabel="Maximum amount"
                placeholder="Max ₹"
                placeholderTextColor={colors.textFaint}
                keyboardType="numeric"
                value={draft.maxRupees}
                onChangeText={(v) => setDraft((d) => ({ ...d, maxRupees: v }))}
                className="min-h-12 flex-1 rounded-input border border-border bg-surface px-4 font-sans text-body text-text"
              />
            </View>
            {amountError && (
              <Text className="text-label text-sindoor" accessibilityRole="alert" accessibilityLiveRegion="polite">
                {amountError}
              </Text>
            )}
          </View>

          <View className="gap-2">
            <Text variant="label">Payment app</Text>
            <View className="flex-row flex-wrap gap-2">
              {UPI_APPS.map((a) => (
                <Chip
                  key={a.value}
                  label={a.label}
                  selected={draft.upiApp === a.value}
                  onPress={() => setDraft((d) => ({ ...d, upiApp: d.upiApp === a.value ? undefined : a.value }))}
                />
              ))}
            </View>
          </View>
        </BottomSheetScrollView>

        <View
          className="border-t border-border bg-surface px-5 pt-3"
          style={{ paddingBottom: Math.max(insets.bottom, 12) + 8 }}
        >
          <Button
            disabled={amountError !== null}
            onPress={() => {
              onApply(draft);
              sheetRef.current?.dismiss();
            }}
          >
            {amountError ? "Fix amount filters" : `Show ${matchCount} ${matchCount === 1 ? "payment" : "payments"}`}
          </Button>
        </View>
      </View>
    </AppBottomSheetModal>
  );
}
