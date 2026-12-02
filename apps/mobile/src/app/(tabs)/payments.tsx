import { useDeferredValue, useMemo, useState } from "react";
import { ScrollView, TextInput, View } from "react-native";
import { router } from "expo-router";
import { FlashList } from "@shopify/flash-list";
import { useQuery } from "@/db/provider";
import {
  listCategories,
  listItems,
  listPayments,
  listShops,
  type PaymentFilters,
  type PaymentRow as Row,
} from "@/db/repo";
import { formatINR } from "@/lib/money";
import { groupByDay } from "@/lib/days";
import { UPI_APPS } from "@/lib/starter";
import { usePaymentsUi } from "@/components/payments/payments-ui";
import { useNow } from "@/hooks/use-now";
import { PaymentRow } from "@/components/payments/payment-row";
import { Button, Chip, Empty, Text } from "@/components/ui/primitives";
import { Screen } from "@/components/ui/screen";
import { ReceiptText, Search } from "@/components/ui/icons";

type ListEntry =
  { type: "day"; key: string; label: string; total: number } | { type: "payment"; key: string; payment: Row };

type FilterKind = "upiApp" | "shopId" | "categoryId" | "itemId";

/** Payments (A5): day-grouped list, search, filters by app, shop, category and item. */
export default function Payments() {
  const { openAdd, openDetail } = usePaymentsUi();
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState<Omit<PaymentFilters, "query">>({});
  const [open, setOpen] = useState<FilterKind | null>(null);
  const deferredQuery = useDeferredValue(query);
  const now = useNow();

  const rows = useQuery((db) => listPayments(db, { ...filters, query: deferredQuery }), [filters, deferredQuery]);
  const anyPayments = useQuery((db) => listPayments(db, {}, 1).length > 0);
  const shops = useQuery(listShops);
  const categories = useQuery(listCategories);
  const items = useQuery((db) => listItems(db));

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

  const options: Record<FilterKind, { label: string; values: { value: string | number; label: string }[] }> = {
    upiApp: { label: "App", values: UPI_APPS.map((a) => ({ value: a.value, label: a.label })) },
    shopId: { label: "Shop", values: shops.map((s) => ({ value: s.id, label: s.displayName })) },
    categoryId: { label: "Category", values: categories.map((c) => ({ value: c.id, label: c.name })) },
    itemId: { label: "Item", values: items.map((i) => ({ value: i.id, label: i.name })) },
  };
  const activeLabel = (k: FilterKind) => options[k].values.find((v) => v.value === filters[k])?.label;
  const hasFilters = Object.values(filters).some((v) => v !== undefined && v !== false) || query.trim().length > 0;

  if (!anyPayments) {
    return (
      <Screen title="Payments">
        <Empty
          icon={<ReceiptText size={24} className="text-secondary" />}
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
    <Screen title="Payments">
      <View className="gap-3 px-4 pb-2">
        <View className="h-12 flex-row items-center gap-2 rounded-control border border-border bg-surface px-3">
          <Search size={18} className="text-secondary" />
          <TextInput
            accessibilityLabel="Search payments"
            placeholder="Shop, item or note"
            placeholderClassName="text-secondary"
            value={query}
            onChangeText={setQuery}
            className="flex-1 text-base text-foreground"
            returnKeyType="search"
          />
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2">
          <Chip
            label="To tag"
            selected={!!filters.untagged}
            onPress={() => setFilters({ ...filters, untagged: filters.untagged ? undefined : true })}
          />
          {(Object.keys(options) as FilterKind[]).map((k) => (
            <Chip
              key={k}
              label={activeLabel(k) ? `${options[k].label}: ${activeLabel(k)}` : options[k].label}
              selected={filters[k] !== undefined || open === k}
              onPress={() => setOpen(open === k ? null : k)}
            />
          ))}
          {hasFilters && (
            <Chip
              label="Clear"
              onPress={() => {
                setFilters({});
                setQuery("");
                setOpen(null);
              }}
            />
          )}
        </ScrollView>
        {open && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2">
            {options[open].values.map((v) => (
              <Chip
                key={String(v.value)}
                label={v.label}
                selected={filters[open] === v.value}
                onPress={() => {
                  setFilters({ ...filters, [open]: filters[open] === v.value ? undefined : v.value });
                  setOpen(null);
                }}
              />
            ))}
          </ScrollView>
        )}
        <Text variant="small" testID="results-summary">
          {rows.length} {rows.length === 1 ? "payment" : "payments"}
        </Text>
      </View>

      {entries.length ? (
        <FlashList
          data={entries}
          keyExtractor={(e) => e.key}
          getItemType={(e) => e.type}
          contentContainerClassName="px-4 pb-28"
          renderItem={({ item: e }) =>
            e.type === "day" ? (
              <View className="flex-row justify-between px-2 pb-1 pt-4">
                <Text variant="label" className="text-secondary">
                  {e.label}
                </Text>
                <Text variant="label" className="text-secondary">
                  {formatINR(e.total)}
                </Text>
              </View>
            ) : (
              <PaymentRow payment={e.payment} onPress={openDetail} />
            )
          }
        />
      ) : (
        <Empty
          icon={<Search size={24} className="text-secondary" />}
          title="No matching payments"
          body="Try another search or clear the filters."
        />
      )}
    </Screen>
  );
}
