import { useDeferredValue, useEffect, useMemo, useRef, useState, type ComponentRef } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { FlashList } from "@shopify/flash-list";
import type { BottomSheetModal } from "@gorhom/bottom-sheet";
import { useDb, useQuery } from "@/db/provider";
import {
  countPayments,
  deletePayment,
  listCategories,
  listItems,
  listPayments,
  listShops,
  type PaymentRow as Row,
} from "@/db/repo";
import { formatINR } from "@/lib/money";
import { DATE_PRESETS, groupByDay } from "@/lib/days";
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
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button, Chip, Empty, SearchField, Text, cn } from "@/components/ui/primitives";
import { Screen } from "@/components/ui/screen";
import {
  Calendar,
  ChevronDown,
  Copy,
  EllipsisVertical,
  Pencil,
  ReceiptText,
  Search,
  SlidersHorizontal,
  Trash2,
} from "@/components/ui/icons";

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
  const { mutate } = useDb();
  const { openAdd, openDetail, openEdit, openDuplicate, notify } = usePaymentsUi();
  const [deleteTarget, setDeleteTarget] = useState<Row | null>(null);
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
  const filterSig = useMemo(() => JSON.stringify({ q: deferredQuery, s: staged }), [deferredQuery, staged]);
  const [paging, setPaging] = useState({ sig: filterSig, limit: 150 });
  const limit = paging.sig === filterSig ? paging.limit : 150;
  const now = useNow();
  const filterNow = staged.datePreset === "all" ? 0 : now;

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

  const sqlFilters = useMemo(() => toPaymentFilters(staged, deferredQuery, filterNow), [staged, deferredQuery, filterNow]);
  const totalCount = useQuery((db) => countPayments(db, sqlFilters), [sqlFilters]);
  const rows = useQuery((db) => listPayments(db, sqlFilters, limit), [sqlFilters, limit]);
  const anyPayments = useQuery((db) => listPayments(db, {}, 1).length > 0);
  const shops = useQuery(listShops);
  const categories = useQuery(listCategories);
  const items = useQuery((db) => listItems(db, { includeArchived: true }));

  const entries = useMemo<ListEntry[]>(() => {
    const out: ListEntry[] = [];
    for (const g of groupByDay(rows, now)) {
      const total = g.items
        .filter((p) => p.direction === "debit" && p.kind === "spend")
        .reduce((s, p) => s + p.amountPaise, 0);
      out.push({ type: "day", key: `d${g.key}`, label: g.label, total });
      for (const p of g.items) out.push({ type: "payment", key: `p${p.id}`, payment: p });
    }
    return out;
  }, [rows, now]);

  useEffect(() => {
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, [filterSig]);

  const advCount = activeAdvancedCount(staged);
  const hasAnyFilter = advCount > 0 || staged.status !== undefined || query.trim().length > 0;
  const periodLabel = DATE_PRESETS.find((p) => p.id === staged.datePreset)?.label ?? "All time";

  const cyclePeriod = () => {
    const idx = DATE_PRESETS.findIndex((p) => p.id === staged.datePreset);
    const next = DATE_PRESETS[(idx + 1) % DATE_PRESETS.length];
    setStaged((s) => ({ ...s, datePreset: next.id }));
  };

  const activeChips = useMemo(() => {
    const list: { key: string; label: string; clear: () => void }[] = [];
    if (staged.datePreset !== "all") {
      list.push({
        key: "date",
        label: `${periodLabel} ×`,
        clear: () => setStaged((s) => ({ ...s, datePreset: "all" })),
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

  if (!anyPayments) {
    return (
      <Screen title="Payments" bottomInset={false}>
        <Empty
          icon={<ReceiptText size={24} className="text-text-muted" />}
          title="No payments yet"
          body="Let Kharcha read your bank SMS to bring payments in, or add one by hand."
          action={
            <View className="gap-2">
              <Button onPress={() => router.push("/capture")}>Read bank SMS</Button>
              <Button variant="secondary" onPress={() => openAdd()}>
                Add a payment
              </Button>
            </View>
          }
        />
      </Screen>
    );
  }

  return (
    <Screen title="Payments" bottomInset={false}>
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
            accessibilityLabel={`Date period: ${periodLabel}. Tap to switch`}
            onPress={cyclePeriod}
            className={cn(
              "min-h-11 flex-row items-center gap-1.5 rounded-full px-3.5",
              staged.datePreset !== "all" ? "bg-lime-soft" : "bg-surface-muted",
            )}
          >
            <Calendar size={15} className={staged.datePreset !== "all" ? "text-neem" : "text-text-muted"} />
            <Text variant="label" className={staged.datePreset !== "all" ? "text-neem" : "text-text"} numberOfLines={1}>
              {periodLabel}
            </Text>
            <ChevronDown size={14} className={staged.datePreset !== "all" ? "text-neem" : "text-text-muted"} />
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
            {activeChips.map((c) => (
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
                <Text variant="label" className="text-text-muted" style={{ fontVariant: ["tabular-nums"] }}>
                  {formatINR(e.total)}
                </Text>
              </View>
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
                          onPress={() => setDeleteTarget(e.payment)}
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
        <Empty
          icon={<Search size={24} className="text-text-muted" />}
          title="No matching payments"
          body="Try another search or clear the active filters."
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
                Reset filters
              </Button>
            ) : undefined
          }
        />
      )}

      <FilterSheet sheetRef={filterSheetRef} applied={staged} query={deferredQuery} onApply={setStaged} />

      <AlertDialog open={deleteTarget !== null} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this payment?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteTarget
                ? `${formatINR(deleteTarget.amountPaise)} at ${deleteTarget.shopName ?? "this payee"} will be removed with its items.`
                : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onPress={() => {
                if (!deleteTarget) return;
                const target = deleteTarget;
                setDeleteTarget(null);
                mutate((db) => deletePayment(db, target.id));
                notify(`Deleted ${formatINR(target.amountPaise)} at ${target.shopName ?? "payee"}`);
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
