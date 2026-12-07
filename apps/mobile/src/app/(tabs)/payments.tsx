import { useDeferredValue, useEffect, useMemo, useRef, useState, type ComponentRef } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { FlashList } from "@shopify/flash-list";
import ReanimatedSwipeable, { type SwipeableMethods } from "react-native-gesture-handler/ReanimatedSwipeable";
import * as Haptics from "expo-haptics";
import type { BottomSheetModal } from "@gorhom/bottom-sheet";
import { useQuery } from "@/db/provider";
import {
  countPayments,
  countToTag,
  listCategories,
  listDailySpendTotals,
  listItems,
  listPayments,
  listShops,
  type PaymentRow as Row,
} from "@/db/repo";
import { formatINR } from "@/lib/money";
import { groupByDay, monthName } from "@/lib/days";
import { BETA_FEATURES } from "@/lib/features";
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
  Button,
  Chip,
  Empty,
  SearchField,
  SegmentedControl,
  Text,
  TextButton,
  cn,
} from "@/components/ui/primitives";
import { Screen } from "@/components/ui/screen";
import { SCREEN_COPY } from "@/i18n/strings";
import { Calendar, ChevronDown, Search, SlidersHorizontal, X } from "@/components/ui/icons";
import { useMonthPeriod } from "@/components/period/month-period";

const DAY_GROUP_VISIBLE_CAP = 7;

function SwipeablePaymentRow({
  payment,
  firstInDay,
  lastInDay,
  onPress,
  onOwed,
  onDelete,
}: {
  payment: Row;
  firstInDay: boolean;
  lastInDay: boolean;
  onPress: (p: Row) => void;
  onOwed: (p: Row) => void;
  onDelete: (p: Row) => void;
}) {
  const swipeRef = useRef<SwipeableMethods>(null);
  return (
    <View
      className={cn(
        "mx-5 overflow-hidden border-x border-border bg-surface px-2",
        firstInDay && "rounded-t-card border-t pt-1",
        lastInDay && "rounded-b-card border-b pb-1",
      )}
    >
      <ReanimatedSwipeable
        ref={swipeRef}
        friction={1.6}
        leftThreshold={72}
        rightThreshold={72}
        overshootLeft={false}
        overshootRight={false}
        onSwipeableOpen={(direction) => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
          swipeRef.current?.close();
          if (direction === "left") onDelete(payment);
          else if (direction === "right") onOwed(payment);
        }}
        renderLeftActions={() => (
          <View className="my-1 justify-center rounded-tile bg-haldi px-4">
            <Text variant="label" className="text-on-light">
              Owed
            </Text>
          </View>
        )}
        renderRightActions={() => (
          <View className="my-1 justify-center rounded-tile bg-sindoor px-4">
            <Text variant="label" className="text-on-hero">
              Delete
            </Text>
          </View>
        )}
      >
        <View className="bg-surface">
          <TransactionRow payment={payment} onPress={onPress} showDivider={!lastInDay} />
        </View>
      </ReanimatedSwipeable>
    </View>
  );
}

type ListEntry =
  | { type: "day"; key: string; label: string; total: number }
  | { type: "payment"; key: string; payment: Row; firstInDay: boolean; lastInDay: boolean }
  | { type: "seeAll"; key: string; dayKey: string; totalInGroup: number };

/**
 * Payments (§2.2): SearchField, SegmentedControl (All | To tag), neutral/active month chip,
 * Filters count badge, "Today · ₹X spent" day headers, and swipe-left Delete / swipe-right Owed.
 */
export default function Payments() {
  const { openAdd, openDetail, openOwed, scheduleDelete, isPendingDelete } = usePaymentsUi();
  const { monthOffset, isSwitchingMonth, setMonthOffset, openMonthPicker } = useMonthPeriod();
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
  const [expandedDays, setExpandedDays] = useState<Record<string, boolean>>({});
  const deferredQuery = useDeferredValue(query);
  const filterSig = useMemo(() => JSON.stringify({ q: deferredQuery, s: staged, monthOffset }), [deferredQuery, staged, monthOffset]);
  const [paging, setPaging] = useState({ sig: filterSig, limit: 150 });
  const limit = paging.sig === filterSig ? paging.limit : 150;
  const now = useNow();
  const filterNow = staged.useGlobalMonth || staged.datePreset !== "all" ? now : 0;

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
    () => toPaymentFilters(staged, deferredQuery, filterNow, monthOffset),
    [staged, deferredQuery, filterNow, monthOffset],
  );
  const toTagBadge = useQuery(countToTag);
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
    const searching = query.trim().length > 0;
    for (const g of groupByDay(rows, now)) {
      const total = dailyTotals[g.key] ?? 0;
      out.push({ type: "day", key: `d${g.key}`, label: g.label, total });
      const expanded = searching || !!expandedDays[g.key];
      const visible = expanded ? g.items : g.items.slice(0, DAY_GROUP_VISIBLE_CAP);
      const hasSeeAll = !expanded && g.items.length > DAY_GROUP_VISIBLE_CAP;
      visible.forEach((p, idx) => {
        out.push({
          type: "payment",
          key: `p${p.id}`,
          payment: p,
          firstInDay: idx === 0,
          lastInDay: idx === visible.length - 1 && !hasSeeAll,
        });
      });
      if (hasSeeAll) {
        out.push({ type: "seeAll", key: `sa${g.key}`, dayKey: g.key, totalInGroup: g.items.length });
      }
    }
    return out;
  }, [rows, now, dailyTotals, expandedDays, query]);

  useEffect(() => {
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, [filterSig]);

  const advCount = activeAdvancedCount(staged);
  const hasAnyFilter = advCount > 0 || staged.status !== undefined || query.trim().length > 0;
  const globalMonthLabel = monthName(now, monthOffset);
  const isCustomMonth = monthOffset !== 0 || !staged.useGlobalMonth;

  const activeChips = useMemo(() => {
    const list: { key: string; label: string; clear: () => void }[] = [];
    if (!staged.useGlobalMonth) {
      list.push({
        key: "date",
        label: "Custom range ×",
        clear: () => setStaged((s) => ({ ...s, useGlobalMonth: true, datePreset: "all" })),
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
  }, [staged, categories, shops, items]);

  if (!anyPayments) {
    return (
      <Screen title={SCREEN_COPY.payments.title} bottomInset={false}>
        <Empty
          layout="centered"
          illustration="emptyPaymentsLedger"
          title="No payments yet"
          body={
            BETA_FEATURES.smsCapture
              ? "Add payments yourself, or fill them automatically from supported bank SMS."
              : "Add your first payment to start your spending history."
          }
          action={<Button onPress={() => openAdd()}>Add payment</Button>}
        />
      </Screen>
    );
  }

  return (
    <Screen title={SCREEN_COPY.payments.title} bottomInset={false}>
      <View className="gap-3 px-5 pb-2">
        <SearchField value={query} onChangeText={setQuery} placeholder="Search merchant, item or note" />

        <SegmentedControl
          value={staged.status === "untagged" ? "untagged" : "all"}
          onChange={(next) => setStaged((s) => ({ ...s, status: next === "untagged" ? "untagged" : undefined }))}
          options={[
            { value: "all", label: "All" },
            { value: "untagged", label: "To tag", badgeCount: toTagBadge },
          ]}
        />

        <View className="flex-row items-center justify-between gap-2">
          <View className="flex-row items-center gap-1">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Date period: ${globalMonthLabel}. Choose month`}
              onPress={openMonthPicker}
              className={cn(
                "min-h-11 flex-row items-center gap-1.5 rounded-full px-3.5 active:opacity-80",
                isCustomMonth ? "bg-lime-soft" : "bg-surface-muted",
              )}
            >
              <Calendar size={15} className={isCustomMonth ? "text-neem" : "text-text-muted"} />
              <Text variant="label" className={isCustomMonth ? "text-neem" : "text-text"} numberOfLines={1}>
                {staged.useGlobalMonth ? globalMonthLabel : "Custom"}
              </Text>
              <ChevronDown size={14} className={isCustomMonth ? "text-neem" : "text-text-muted"} />
            </Pressable>
            {isCustomMonth ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Reset month filter"
                hitSlop={6}
                onPress={() => {
                  setMonthOffset(0);
                  setStaged((s) => ({ ...s, useGlobalMonth: true, datePreset: "all" }));
                }}
                className="h-9 w-9 items-center justify-center rounded-full bg-lime-soft active:opacity-80"
              >
                <X size={14} className="text-neem" />
              </Pressable>
            ) : null}
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={advCount ? `Filters, ${advCount} active` : "Filters"}
            onPress={() => filterSheetRef.current?.present()}
            className="min-h-11 flex-row items-center gap-1.5 rounded-full bg-surface-muted px-3.5 active:opacity-80"
          >
            <SlidersHorizontal size={15} className="text-text-muted" />
            <Text variant="label" className="text-text">
              Filters
            </Text>
            {advCount > 0 ? (
              <View className="min-w-[20px] items-center justify-center rounded-full bg-haldi px-1.5 py-0.5">
                <Text variant="caption" className="font-sans-bold text-on-light">
                  {advCount}
                </Text>
              </View>
            ) : null}
          </Pressable>
        </View>

        {activeChips.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2">
            {activeChips.slice(0, 3).map((c) => (
              <Chip key={c.key} label={c.label} suggested onPress={c.clear} />
            ))}
            <Chip label="Clear all" onPress={() => setStaged(EMPTY_STAGED_FILTERS)} />
          </ScrollView>
        )}
      </View>

      {entries.length ? (
        <FlashList
          ref={listRef}
          data={entries}
          keyExtractor={(e) => e.key}
          getItemType={(e) => e.type}
          keyboardShouldPersistTaps="handled"
          style={{ opacity: isSwitchingMonth ? 0.6 : 1 }}
          contentContainerClassName="pb-10"
          onEndReachedThreshold={0.4}
          onEndReached={() => {
            if (rows.length < totalCount) {
              setPaging({ sig: filterSig, limit: limit + 150 });
            }
          }}
          renderItem={({ item: e }) =>
            e.type === "day" ? (
              <View className="flex-row items-baseline justify-between px-6 pb-1.5 pt-4">
                <Text variant="label" className="text-text-muted">
                  {e.label}
                </Text>
                <Text variant="caption" className="text-text-muted" style={{ fontVariant: ["tabular-nums"] }}>
                  {`${formatINR(e.total)} spent`}
                </Text>
              </View>
            ) : e.type === "seeAll" ? (
              <View className="mx-5 rounded-b-card border-x border-b border-border bg-surface px-4 pb-1">
                <TextButton
                  accessibilityLabel={`See all ${e.totalInGroup} payments for this day`}
                  onPress={() => setExpandedDays((prev) => ({ ...prev, [e.dayKey]: true }))}
                >
                  {`See all (${e.totalInGroup})`}
                </TextButton>
              </View>
            ) : (
              <SwipeablePaymentRow
                payment={e.payment}
                firstInDay={e.firstInDay}
                lastInDay={e.lastInDay}
                onPress={openDetail}
                onOwed={openOwed}
                onDelete={scheduleDelete}
              />
            )
          }
        />
      ) : (
        <ScrollView
          className="flex-1"
          contentContainerClassName="flex-grow"
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Empty
            layout="centered"
            illustration={query.trim().length > 0 ? "searchNoResults" : undefined}
            icon={query.trim().length > 0 ? undefined : <Search size={24} className="text-text-muted" />}
            title={hasAnyFilter ? "No payments found" : "No payments yet"}
            body={
              hasAnyFilter
                ? "Try another shop name, item, or amount."
                : "Add a payment yourself to start your spending history."
            }
            action={
              hasAnyFilter ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Clear search and filters"
                  className="min-h-12 items-center justify-center rounded-full bg-surface-muted px-5"
                  onPress={() => {
                    setQuery("");
                    setStaged(EMPTY_STAGED_FILTERS);
                  }}
                >
                  <Text variant="label" className="text-neem">
                    Clear
                  </Text>
                </Pressable>
              ) : (
                <Button onPress={() => openAdd()}>Add payment</Button>
              )
            }
          />
        </ScrollView>
      )}

      <FilterSheet sheetRef={filterSheetRef} applied={staged} query={deferredQuery} onApply={setStaged} />
    </Screen>
  );
}
