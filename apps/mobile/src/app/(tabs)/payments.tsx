import { BETA_FEATURES } from "@/lib/features";
import { useHideAmounts } from "@/components/ui/hide-amounts";
import {useMonthPeriod} from "@/components/period/month-period";

import { KharchaAnimatedIcon } from "@/components/ui/animated-icon";
import { useContext } from "react";
import { FilterVisibility, useDockPadding } from "@/components/navigation/dock";
import { useThemeColors } from "@/components/ui/theme";
import Animated, { FadeIn } from "react-native-reanimated";
import { MOTION, useMotionEnabled } from "@/components/ui/motion";
import { createSwipeGroup } from "@/components/payments/swipe-group";
import { SwipeEdit } from "@/components/payments/swipe-edit";
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, type ComponentRef } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { FlashList } from "@shopify/flash-list";
import type { BottomSheetModal } from "@gorhom/bottom-sheet";
import { useQuery } from "@/db/provider";
import {
  countPayments,
  listCategories,
  listDailySpendTotals,
  listItems,
  listPayments,
  listShops,
  type PaymentRow as Row,
} from "@/db/repo";
import { formatINR } from "@/lib/money";
import { DATE_PRESETS, monthName, groupByDay } from "@/lib/days";

import { UPI_APPS } from "@/lib/starter";
import { usePaymentsUi } from "@/components/payments/payments-ui";
import {
  EMPTY_STAGED_FILTERS,
  FilterSheet,
  activeAdvancedCount,
  toPaymentFilters,
  type StagedFilters,
} from "@/components/payments/filter-sheet";
import { useNow } from "@/hooks/use-now";
import { TransactionRow } from "@/components/kharcha/transaction-row";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,


  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { MonthPill, Button, Chip, Empty, SearchField, Text, cn } from "@/components/ui/primitives";
import { Screen } from "@/components/ui/screen";
import { Copy, EllipsisVertical, Pencil, Trash2 } from "@/components/ui/icons";

type ListEntry =
  { type: "day"; key: string; label: string; total: number } | { type: "payment"; key: string; payment: Row };

const STATUS_TABS = [
  { id: undefined, label: "All" },
  { id: "untagged", label: "To tag" },
  { id: "tagged", label: "Tagged" },
] as const;

/**
 * Payments (DESIGN_RULES §6–§7): search, status segments, compact date-period control, and
 * one Filters entry point opening the FilterSheet.
 */
export default function Payments() {
  const { hidden } = useHideAmounts();
  const colors = useThemeColors();
  const {monthOffset,openMonthPicker}=useMonthPeriod();const setFilter = useContext(FilterVisibility);
  const [filterActive, activate] = useState(false);
  const paddingBottom = useDockPadding();
  const { openAdd, sheetOpen, openDetail, openEdit, openDuplicate, scheduleDelete, isPendingDelete } = usePaymentsUi();
  const motion = useMotionEnabled();
  const [swipes] = useState(createSwipeGroup);
  useFocusEffect(useCallback(() => () => swipes.close(), [swipes]));
  useEffect(() => {
    if (sheetOpen) swipes.close();
  }, [sheetOpen, swipes]);
  const params = useLocalSearchParams<{
    categoryId?: string;
    shopId?: string;
    upiApp?: string;
    itemId?: string;
    status?: string;
  }>();
  const filterSheetRef = useRef<BottomSheetModal>(null);
  const listRef = useRef<ComponentRef<typeof FlashList<ListEntry>>>(null);
  const [query, setQuery] = useState("");
  const [staged, setStaged] = useState<StagedFilters>(EMPTY_STAGED_FILTERS);
  const deferredQuery = useDeferredValue(query);
  const filterSig = useMemo(() => JSON.stringify({ q: deferredQuery, s: staged,monthOffset }), [deferredQuery, staged,monthOffset]);
  const [paging, setPaging] = useState({ sig: filterSig, limit: 150 });
  const limit = paging.sig === filterSig ? paging.limit : 150;
  const now = useNow();
  const filterNow = !staged.useGlobalMonth && staged.datePreset === "all" ? 0 : now;

  useEffect(() => {
    if (!params.categoryId && !params.shopId && !params.upiApp && !params.itemId && !params.status) return;
    const catId = params.categoryId ? Number(params.categoryId) : undefined;
    const sId = params.shopId ? Number(params.shopId) : undefined;
    const iId = params.itemId ? Number(params.itemId) : undefined;
    const nextStatus = params.status === "untagged" || params.status === "tagged" ? params.status : undefined;
    const t = setTimeout(() => {
      setStaged({
        ...EMPTY_STAGED_FILTERS,
        status: nextStatus,
        categoryIds: catId && Number.isInteger(catId) ? [catId] : [],
        shopId: sId && Number.isInteger(sId) ? sId : undefined,
        itemId: iId && Number.isInteger(iId) ? iId : undefined,
        upiApp: params.upiApp || undefined,
      });
    }, 0);
    return () => clearTimeout(t);
  }, [params.categoryId, params.shopId, params.upiApp, params.itemId, params.status]);

  const sqlFilters = useMemo(
    () => toPaymentFilters(staged, deferredQuery, filterNow,monthOffset),
    [staged, deferredQuery, filterNow,monthOffset],
  );
  const totalCount = useQuery((db) => countPayments(db, sqlFilters), [sqlFilters]);
  const dailyTotals = useQuery((db) => listDailySpendTotals(db, sqlFilters), [sqlFilters]);
  const rawRows = useQuery((db) => listPayments(db, sqlFilters, limit), [sqlFilters, limit]);
  const rows = useMemo(() => rawRows.filter((p) => !isPendingDelete(p.id)), [rawRows, isPendingDelete]);
  const anyPayments = useQuery((db) => listPayments(db, {}, 1).length > 0);
  const shops = useQuery(listShops);
  const categories = useQuery(listCategories);
  const items = useQuery((db) => listItems(db, { includeArchived: true }));

  const entries = useMemo<ListEntry[]>(() => {
    const out: ListEntry[] = [];
    for (const g of groupByDay(rows, now)) {
      const total = dailyTotals[g.key] ?? 0;
      out.push({ type: "day", key: `d${g.key}`, label: g.label, total });
      for (const p of g.items) out.push({ type: "payment", key: `p${p.id}`, payment: p });
    }
    return out;
  }, [rows, now, dailyTotals]);

  useEffect(() => {
    swipes.close();
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, [filterSig, swipes]);

  const dayHeaders = useMemo(
    () => entries.flatMap((entry, index) => (entry.type === "day" ? [index] : [])),
    [entries],
  );

  const advCount = activeAdvancedCount(staged);
  const hasAnyFilter = advCount > 0 || staged.status !== undefined || query.trim().length > 0;
  const periodLabel = DATE_PRESETS.find((p) => p.id === staged.datePreset)?.label ?? "All time";

  const activeChips = useMemo(() => {
    const list: { key: string; label: string; clear: () => void }[] = [];
    if (!staged.useGlobalMonth) {
      list.push({
        key: "date",
        label: `${periodLabel} ×`,
        clear: () => setStaged((s) => ({ ...s,useGlobalMonth:true, datePreset: "all" })),
      });
    }
    if (staged.direction) {
      list.push({
        key: "dir",
        label: `${staged.direction === "credit" ? "Income" : "Expenses"} ×`,
        clear: () => setStaged((s) => ({ ...s, direction: undefined })),
      });
    }
    for (const cid of staged.categoryIds) {
      const name = categories.find((c) => c.id === cid)?.name;
      if (name) {
        list.push({
          key: `cat-${cid}`,
          label: `${name} ×`,
          clear: () => setStaged((s) => ({ ...s, categoryIds: s.categoryIds.filter((id) => id !== cid) })),
        });
      }
    }
    if (staged.shopId !== undefined) {
      const name = shops.find((s) => s.id === staged.shopId)?.displayName;
      if (name) {
        list.push({
          key: "shop",
          label: `${name} ×`,
          clear: () => setStaged((s) => ({ ...s, shopId: undefined })),
        });
      }
    }
    if (staged.itemId !== undefined) {
      const name = items.find((i) => i.id === staged.itemId)?.name;
      if (name) {
        list.push({
          key: "item",
          label: `${name} ×`,
          clear: () => setStaged((s) => ({ ...s, itemId: undefined })),
        });
      }
    }
    if (staged.upiApp) {
      const label = UPI_APPS.find((a) => a.value === staged.upiApp)?.label ?? staged.upiApp;
      list.push({
        key: "app",
        label: `${label} ×`,
        clear: () => setStaged((s) => ({ ...s, upiApp: undefined })),
      });
    }
    if (staged.minRupees.trim() || staged.maxRupees.trim()) {
      const range =
        staged.minRupees.trim() && staged.maxRupees.trim()
          ? `₹${staged.minRupees}–₹${staged.maxRupees}`
          : staged.minRupees.trim()
            ? `≥ ₹${staged.minRupees}`
            : `≤ ₹${staged.maxRupees}`;
      list.push({
        key: "amount",
        label: `${range} ×`,
        clear: () => setStaged((s) => ({ ...s, minRupees: "", maxRupees: "" })),
      });
    }
    return list;
  }, [staged, periodLabel, categories, shops, items]);

  const showEmpty = !anyPayments;
  const toTagCount = useQuery((db) => countPayments(db, { ...sqlFilters, status: "untagged" }), [sqlFilters]);
  const quickAmount = staged.minRupees === "500" && !staged.maxRupees;
  const extraChips = activeChips.filter(c =>
    !(c.key === "amount" && quickAmount) &&
    !(c.key === "app" && (staged.upiApp === "gpay" || staged.upiApp === "phonepe")));
  return (
    <Screen overview
      title="Payments"
      showSettings={false}
      showBack={false}
      bottomInset={false}
      headerRight={
        showEmpty ? undefined : (
          <MonthPill
            label={staged.useGlobalMonth ? monthName(now, monthOffset) : periodLabel}
            onPress={() => {
              setStaged((s) => ({ ...s, useGlobalMonth: true, datePreset: "all" }));
              openMonthPicker();
            }}
          />
        )
      }
    >
      {!showEmpty && (
      <View className="gap-3 px-5 pb-3">
        <SearchField value={query} onChangeText={setQuery} placeholder="Search merchant, item or note" />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="items-center gap-2">
          {STATUS_TABS.slice(0,2).map(({id,label}) => {
            const selected = id ? staged.status === id : !hasAnyFilter;
            return <Pressable key={label} accessibilityRole="tab" accessibilityLabel={label}
              accessibilityState={{selected}} onPress={() => {
                if (!id) { setQuery(""); setStaged(EMPTY_STAGED_FILTERS); }
                else setStaged(s => ({...s,status:s.status === id ? undefined : id}));
              }}
              className={cn("min-h-12 min-w-12 justify-center rounded-full px-4 active:opacity-75",selected ? "bg-lime" : "border border-border bg-surface")}>
              <Text variant="label" className={selected ? "text-on-lime" : "text-text"}>{id && toTagCount ? `To tag (${toTagCount})` : label}</Text>
            </Pressable>;
          })}
          {(["gpay","phonepe"] as const).map(app => <Chip key={app} label={app === "gpay" ? "GPay" : "PhonePe"}
            selected={staged.upiApp === app} onPress={() => setStaged(s=>({...s, upiApp:s.upiApp===app ? undefined : app}))} />)}
          <Chip label="₹500+" selected={quickAmount} onPress={()=>setStaged(s=>({...s,minRupees:quickAmount ? "" : "500",maxRupees:""}))} />
          <Chip label="Tagged" selected={staged.status==="tagged"} onPress={()=>setStaged(s=>({...s,status:s.status==="tagged"?undefined:"tagged"}))} />
        </ScrollView>

        {extraChips.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2">
            {extraChips.map((c) => (
              <Chip key={c.key} label={c.label} accessibilityHint="Remove filter" suggested onPress={c.clear} />
            ))}
            <Chip label="Clear all" onPress={() => setStaged(EMPTY_STAGED_FILTERS)} />
          </ScrollView>
        )}

        <View className="flex-row items-center justify-between gap-2">
          <Text accessibilityLiveRegion="polite" variant="caption" testID="results-summary" className="shrink">
            {rows.length < totalCount
              ? `Showing ${rows.length} of ${totalCount} payments`
              : `${totalCount} ${totalCount === 1 ? "payment" : "payments"}`}
          </Text>

          <Pressable
            accessibilityRole="button"
            hitSlop={{ top: 4, bottom: 4 }}
            accessibilityLabel={advCount ? `Filters, ${advCount} active` : "Filters"}
            onPress={() => {
              swipes.close();
              activate(true);
              setFilter(true);
              filterSheetRef.current?.present();
            }}
            className={cn(
              "my-1 min-h-compact flex-row items-center gap-1.5 rounded-full border border-transparent px-3 active:opacity-75",
              advCount > 0 ? "bg-lime" : "border-border bg-surface",
            )}
          >
            <KharchaAnimatedIcon
              name="SlidersHorizontal"
              active={filterActive}
              size={20}
              color={advCount ? colors.onLime : colors.textMuted}
            />
            <Text variant="label" className={advCount > 0 ? "text-on-lime" : "text-text"}>
              Filters
            </Text>
            {advCount > 0 && (
              <Animated.View
                key={advCount}
                entering={motion ? FadeIn.duration(MOTION.chipSelectMs) : undefined}
                className="min-h-6 min-w-6 items-center justify-center rounded-full bg-on-lime px-1.5"
              >
                <Text variant="caption" className="font-sans-bold text-lime">
                  {advCount}
                </Text>
              </Animated.View>
            )}
          </Pressable>
        </View>
      </View>
      )}

      {showEmpty ? (
        <ScrollView contentContainerStyle={{paddingBottom}} contentContainerClassName="flex-grow">
          <Empty layout="centered" illustration="emptyPaymentsLedger" title="No payments yet"
            body={BETA_FEATURES.smsCapture ? "Payments from bank SMS or manual entries appear here." : "Payments you record appear here."}
            action={<View className="gap-1">
              <Button onPress={()=>openAdd()}>Add payment</Button>
              {BETA_FEATURES.smsCapture && <Button variant="tertiary" onPress={()=>router.push("/capture")}>Set up SMS import (optional)</Button>}
            </View>} />
        </ScrollView>
      ) : entries.length ? (
        <FlashList
          ref={listRef}
          data={entries}
          stickyHeaderIndices={dayHeaders}
          extraData={hidden}
          keyExtractor={(e) => e.key}
          getItemType={(e) => e.type}
          keyboardShouldPersistTaps="handled"
          onScrollBeginDrag={swipes.close}
          contentContainerStyle={{ paddingBottom }}
          onEndReachedThreshold={0.4}
          onEndReached={() => {
            if (rows.length < totalCount) {
              setPaging({ sig: filterSig, limit: limit + 150 });
            }
          }}
          renderItem={({ item: e, index }) =>
            e.type === "day" ? (
              <View className="flex-row flex-wrap items-center justify-between gap-1 bg-canvas px-5 pb-2 pt-4">
                <Text variant="caption" className="font-sans-bold tracking-wide text-text-muted">
                  {e.label}
                </Text>
                <Text variant="caption" className="text-text-muted" style={{ fontVariant: ["tabular-nums"] }}>
                  Own spend · {hidden ? "\u2022".repeat(4) : formatINR(e.total)}
                </Text>
              </View>
            ) : (
              <View className="px-5">
                <SwipeEdit group={swipes} identity={e.key} onEdit={() => openEdit(e.payment)}>
                  <TransactionRow
                    payment={e.payment}
                    onPress={openDetail}
                    showDivider={entries[index + 1]?.type === "payment"}
                    actions={
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`More actions for ${e.payment.shopName ?? "payment"}`}
                            className="h-[48px] w-[48px] items-center justify-center rounded-full active:bg-surface-muted"
                          >
                            <EllipsisVertical size={18} className="text-text-muted" />
                          </Pressable>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem
                            icon={<Pencil size={16} className="text-text-muted" />}
                            onPress={() => openEdit(e.payment)}
                          >
                            Edit
                          </DropdownMenuItem>
                          {e.payment.direction === "debit" && (
                            <DropdownMenuItem
                              icon={<Copy size={16} className="text-text-muted" />}
                              onPress={() => openDuplicate(e.payment)}
                            >
                              Duplicate
                            </DropdownMenuItem>
                          )}
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            variant="destructive"
                            icon={<Trash2 size={16} className="text-sindoor" />}
                            onPress={() => scheduleDelete(e.payment)}
                          >
                            Delete
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    }
                  />
                </SwipeEdit>
              </View>
            )
          }
        />
      ) : (
        <ScrollView
          contentContainerStyle={{ paddingBottom }}
          className="flex-1"
          contentContainerClassName="flex-grow"
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Empty
            layout="centered"
            illustration={hasAnyFilter ? "searchNoResults" : "emptyPaymentsLedger"}
            title={hasAnyFilter ? "No payments found" : `No payments in ${monthName(now, monthOffset)}`}
            body={
              hasAnyFilter
                ? "Try another shop name, item, or amount."
                : "Choose another month to see your payments."
            }
            action={
              hasAnyFilter ? (
                <Button
                  variant="secondary"
                  size="md"
                  onPress={() => {
                    setQuery("");
                    setStaged(EMPTY_STAGED_FILTERS);
                  }}
                >
                  Clear filters
                </Button>
              ) : (
                <Button variant="secondary" size="md" onPress={openMonthPicker}>Choose month</Button>
              )
            }
          />
        </ScrollView>
      )}

      <FilterSheet
        onClose={() => {
          activate(false);
          setFilter(false);
        }}
        sheetRef={filterSheetRef}
        applied={staged}
        query={deferredQuery}
        onApply={setStaged}
      />
    </Screen>
  );
}
