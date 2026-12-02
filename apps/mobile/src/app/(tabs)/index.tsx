import { ScrollView, View } from "react-native";
import { router } from "expo-router";
import { useDb, useQuery } from "@/db/provider";
import { countToTag, listToTag, monthSummary, tagPayment, tagSuggestions, untagPayment } from "@/db/repo";
import { formatINR, formatINRCompact } from "@/lib/money";
import { monthName } from "@/lib/days";
import { categoryColour, itemEmoji } from "@/lib/starter";
import { usePaymentsUi } from "@/components/payments/payments-ui";
import { useNow } from "@/hooks/use-now";
import { TransactionRow } from "@/components/kharcha/transaction-row";
import { MoneyCard } from "@/components/kharcha/money-card";
import { InboxCard } from "@/components/kharcha/inbox-card";
import { Button, Empty, Section, Text, cn } from "@/components/ui/primitives";
import { Screen } from "@/components/ui/screen";
import { Wallet } from "@/components/ui/icons";

const RECENT_ROWS = 5;

/** Horizontal bars (DESIGN.md §6 charts): category colour fill, amount at the end. */
function Bars({
  rows,
}: {
  rows: { key: string | number; name: string; totalPaise: number; meta?: string; fill: string }[];
}) {
  const max = Math.max(...rows.map((r) => r.totalPaise), 1);
  return (
    <View className="gap-3">
      {rows.map((r) => (
        <View
          key={r.key}
          className="gap-2"
          accessible
          accessibilityLabel={`${r.name}, ${formatINR(r.totalPaise)}${r.meta ? `, ${r.meta}` : ""}`}
        >
          <View className="flex-row items-baseline justify-between gap-2">
            <Text variant="body-strong" className="flex-1" numberOfLines={1}>
              {r.name}
            </Text>
            {r.meta && <Text variant="caption">{r.meta}</Text>}
          </View>
          <View className="flex-row items-center gap-3">
            <View className="h-2 flex-1 overflow-hidden rounded-full bg-surface-muted">
              <View
                className={cn("h-full rounded-full", r.fill)}
                style={{ width: `${Math.max((r.totalPaise / max) * 100, 3)}%` }}
              />
            </View>
            <Text variant="label" style={{ fontVariant: ["tabular-nums"] }} className="w-16 text-right">
              {formatINRCompact(r.totalPaise)}
            </Text>
          </View>
        </View>
      ))}
    </View>
  );
}

/**
 * Home (A6, UX-PRINCIPLES §2.2): "Where did my money go this month?" At most 5 blocks: the money
 * card, payments to tag (only when there are some), top items and recent payments.
 */
export default function Home() {
  const { mutate } = useDb();
  const { openAdd, openDetail, notify } = usePaymentsUi();
  const now = useNow();
  const s = useQuery((db) => monthSummary(db, now), [now]);
  const toTagCount = useQuery(countToTag);
  const toTag = useQuery((db) => listToTag(db, 3));
  const tops = useQuery((db) => new Map(toTag.map((p) => [p.id, tagSuggestions(db, p.id, 1)[0] ?? null])), [toTag]);

  if (!s.recent.length) {
    return (
      <Screen title="Kharcha">
        <Empty
          icon={<Wallet size={24} className="text-neem" />}
          title="No payments yet"
          body="Kharcha can read your bank SMS and bring payments in by itself."
          action={
            <View className="w-full gap-2">
              <Button onPress={() => router.push("/capture")}>Fill automatically</Button>
              <Button variant="tertiary" onPress={() => openAdd()}>
                Add one by hand
              </Button>
            </View>
          }
        />
      </Screen>
    );
  }

  return (
    <Screen title="Kharcha">
      <ScrollView contentContainerClassName="gap-3 px-5 pb-28">
        <MoneyCard
          monthLabel={monthName(now)}
          thisMonthPaise={s.thisMonthPaise}
          lastMonthPaise={s.lastMonthPaise}
          lastMonthLabel={monthName(now, -1)}
        />

        <InboxCard
          total={toTagCount}
          rows={toTag}
          topSuggestion={(id) => tops.get(id) ?? null}
          onOpen={openDetail}
          onAccept={(p, tag) => {
            mutate((db) => tagPayment(db, p.id, [tag.itemId]));
            notify(`Tagged ${formatINR(p.amountPaise)} as ${tag.name}`, () => mutate((db) => untagPayment(db, p.id)));
          }}
        />

        {s.topItems.length > 0 && (
          <Section title="Top items">
            <Bars
              rows={s.topItems.map((i) => ({
                key: i.id,
                name: `${itemEmoji(i.name, i.categoryName)} ${i.name}`,
                totalPaise: i.totalPaise,
                meta: i.qty > i.count ? `${i.qty} bought` : `${i.count}×`,
                fill: categoryColour(i.categoryName),
              }))}
            />
          </Section>
        )}

        <Section
          title="Recent"
          action={
            <Button variant="tertiary" size="md" onPress={() => router.navigate("/payments")}>
              See all
            </Button>
          }
        >
          {s.recent.slice(0, RECENT_ROWS).map((p) => (
            <TransactionRow key={p.id} payment={p} onPress={openDetail} />
          ))}
        </Section>
      </ScrollView>
    </Screen>
  );
}
