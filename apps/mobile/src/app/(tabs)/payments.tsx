import { useDeferredValue, useEffect, useMemo, useRef, useState, type ComponentRef } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { useLocalSearchParams, router } from "expo-router";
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
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button, Chip, Empty, SearchField, Text, cn } from "@/components/ui/primitives";
import { Screen } from "@/components/ui/screen";
import { SCREEN_COPY } from "@/i18n/strings";
import {
  Calendar,
  ChevronDown,
  Copy,
  EllipsisVertical,
  Pencil,
  Search,
  SlidersHorizontal,
  Trash2,
} from "@/components/ui/icons";
import { useQuickAddScrollReporter } from "@/components/navigation/quick-add-scroll-context";
import { useMonthPeriod } from "@/components/period/month-period";

const DAY_GROUP_VISIBLE_CAP = 7;

type ListEntry =
  | { type: "day"; key: string; label: string; total: number }
  | { type: "payment"; key: string; payment: Row }
  | { type: "seeAll"; key: string; dayKey: string; totalInGroup: number };

const STATUS_TABS = [
  { id: undefined, label: "All" },
  { id: "untagged", label: "To tag" },
  ...(BETA_FEATURES.paymentsExtendedTabs ? ([{ id: "tagged", label: "Tagged" }] as const) : []),
] as const;

/**
 * Payments (DESIGN_RULES §6–§7): search, status segments, compact date-period control, and
 * one Filters entry point opening the FilterSheet.
 */
export default function Payments() {
  const { openAdd, openDetail, openEdit, openDuplicate, scheduleDelete, isPendingDelete } = usePaymentsUi();
  const { monthOffset, openMonthPicker } = useMonthPeriod();
  const reportScrollY = useQuickAddScrollReporter();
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
      for (const p of visible) out.push({ type: "payment", key: `p${p.id}`, payment: p });
      if (!expanded && g.items.length > DAY_GROUP_VISIBLE_CAP) {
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
      <Screen title={SCREEN_COPY.payments.title} subtitle={SCREEN_COPY.payments.subtitle} bottomInset={false}>
        <Empty
          layout="centered"
          illustration="emptyPaymentsLedger"
          title="No payments yet"
          body={
            BETA_FEATURES.smsCapture
              ? "Add payments yourself, or fill them automatically from supported bank SMS."
              : "Add your first payment to start your spending history."
          }
          action={
            <View className="flex-row flex-wrap items-center justify-center gap-3">
              <Button onPress={() => openAdd()}>Add payment</Button>
              {BETA_FEATURES.smsCapture && (
                <Button variant="secondary" onPress={() => router.push("/capture")}>
                  Fill automatically
                </Button>
              )}
            </View>
          }
        />
      </Screen>
    );
  }

  return (
    <Screen title={SCREEN_COPY.payments.title} subtitle={SCREEN_COPY.payments.subtitle} bottomInset={false}>
      <View className="gap-3 px-5 pb-2">
        <SearchField value={query} onChangeText={setQuery} placeholder="Search merchant, item or note" />

        <View className="flex-row rounded-full bg-surface-muted p-1">
          {STATUS_TABS.map((t) => {
            const active = staged.status === t.id;
            return (
              <Pressable
                key={t.label}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                onPress={() => setStaged((s) => ({ ...s, status: t.id }))}
                className={cn(
                  "min-h-10 flex-1 items-center justify-center rounded-full px-3",
                  active && "border border-border/60 bg-surface",
                )}
              >
                <Text variant="label" className={active ? "text-neem" : "text-text-muted"} numberOfLines={1}>
                  {t.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View className="flex-row items-center justify-between gap-2">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Date period: ${globalMonthLabel}. Choose month`}
            onPress={openMonthPicker}
            className={cn(
              "min-h-11 flex-row items-center gap-1.5 rounded-full px-3.5",
              staged.useGlobalMonth ? "bg-lime-soft" : "bg-surface-muted",
            )}
          >
            <Calendar size={15} className={staged.useGlobalMonth ? "text-neem" : "text-text-muted"} />
            <Text variant="label" className={staged.useGlobalMonth ? "text-neem" : "text-text"} numberOfLines={1}>
              {globalMonthLabel}
            </Text>
            <ChevronDown size={14} className={staged.useGlobalMonth ? "text-neem" : "text-text-muted"} />
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={advCount ? `Filters, ${advCount} active` : "Filters"}
            onPress={() => filterSheetRef.current?.present()}
            className={cn(
              "min-h-11 flex-row items-center gap-1.5 rounded-full px-3.5",
              advCount > 0 ? "bg-neem" : "bg-surface-muted",
            )}
          >
            <SlidersHorizontal size={15} className={advCount > 0 ? "text-on-hero" : "text-text-muted"} />
            <Text variant="label" className={advCount > 0 ? "text-on-hero" : "text-text"}>
              {advCount > 0 ? `Filters · ${advCount}` : "Filters"}
            </Text>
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

        <Text variant="caption" testID="results-summary">
          {rows.length < totalCount
            ? `Showing ${rows.length} of ${totalCount} payments`
            : `${totalCount} ${totalCount === 1 ? "payment" : "payments"}`}
        </Text>
      </View>

      {entries.length ? (
        <FlashList
          ref={listRef}
          data={entries}
          keyExtractor={(e) => e.key}
          getItemType={(e) => e.type}
          keyboardShouldPersistTaps="handled"
          onScroll={(event) => reportScrollY(event.nativeEvent.contentOffset.y)}
          scrollEventThrottle={16}
          contentContainerClassName="pb-28"
          onEndReachedThreshold={0.4}
          onEndReached={() => {
            if (rows.length < totalCount) {
              setPaging({ sig: filterSig, limit: limit + 150 });
            }
          }}
          renderItem={({ item: e, index }) =>
            e.type === "day" ? (
              <View className="flex-row justify-between bg-canvas px-7 pb-1 pt-4">
                <Text variant="label" className="text-text-muted">
                  {e.label}
                </Text>
                <Text variant="caption" className="text-text-muted" style={{ fontVariant: ["tabular-nums"] }}>
                  Own spend · {formatINR(e.total)}
                </Text>
              </View>
            ) : e.type === "seeAll" ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`See all ${e.totalInGroup} payments for this day`}
                onPress={() => setExpandedDays((prev) => ({ ...prev, [e.dayKey]: true }))}
                className="mx-5 my-1 min-h-11 items-center justify-center rounded-input bg-surface-muted px-4 active:opacity-80"
              >
                <Text variant="label" className="text-neem">
                  See all ({e.totalInGroup})
                </Text>
              </Pressable>
            ) : (
              <View className="px-5">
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
              </View>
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
                  className="min-h-11 items-center justify-center rounded-full bg-surface-muted px-5"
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
