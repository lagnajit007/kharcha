import { useState } from "react";
import { ScrollView, View } from "react-native";
import { useQuery } from "@/db/provider";
import { monthlyRecap } from "@/db/repo";
import { formatINR } from "@/lib/money";
import { monthName } from "@/lib/days";
import { itemEmoji } from "@/lib/starter";
import { useNow } from "@/hooks/use-now";
import { ReceiptEdge } from "@/components/kharcha/receipt-edge";
import { Money } from "@/components/ui/money";
import { Chip, Text } from "@/components/ui/primitives";
import { Screen } from "@/components/ui/screen";

/** Monthly recap card with receipt edge (PRD E4). */
export default function Recap() {
  return __DEV__ ? <MonthlyRecap /> : <RecapUnavailable />;
}

function RecapUnavailable() {
  return (
    <Screen title="Monthly recap" showSettings={false}>
      <View className="px-5">
        <Text>
          Monthly recaps aren&apos;t included in this Kharcha release. You can still review totals in Payments and
          Items.
        </Text>
      </View>
    </Screen>
  );
}

function MonthlyRecap() {
  const now = useNow();
  const [offset, setOffset] = useState<0 | -1>(0);
  const r = useQuery((db) => monthlyRecap(db, offset, now), [offset, now]);
  const delta = r.totalPaise - r.prevTotalPaise;
  const pctTagged = r.paymentCount > 0 ? Math.round((r.taggedCount / r.paymentCount) * 100) : 0;

  return (
    <Screen title="Monthly recap" showSettings={false}>
      <ScrollView contentContainerClassName="gap-4 px-5 pb-12">
        <View className="flex-row flex-wrap gap-2">
          <Chip label={monthName(now, 0)} selected={offset === 0} onPress={() => setOffset(0)} />
          <Chip label={monthName(now, -1)} selected={offset === -1} onPress={() => setOffset(-1)} />
        </View>

        <View>
          <View className="gap-5 rounded-t-card bg-surface px-5 py-6">
            <View className="gap-1">
              <Text variant="label" className="text-text-muted">
                {monthName(now, offset)} spending
              </Text>
              <Money paise={r.totalPaise} size="hero" />
              <Text variant="caption">
                {r.prevTotalPaise === 0
                  ? `${r.paymentCount} ${r.paymentCount === 1 ? "payment" : "payments"} · ${pctTagged}% tagged`
                  : delta < 0
                    ? `${formatINR(Math.abs(delta))} less than ${monthName(now, offset - 1)} · ${pctTagged}% tagged`
                    : delta > 0
                      ? `${formatINR(delta)} more than ${monthName(now, offset - 1)} · ${pctTagged}% tagged`
                      : `Same as ${monthName(now, offset - 1)} · ${pctTagged}% tagged`}
              </Text>
            </View>

            <View className="gap-2 border-t border-border pt-4">
              <Text variant="label" className="text-text-muted">
                Top 3 items
              </Text>
              {r.topItems.length === 0 ? (
                <Text variant="caption">Tag payments to see your top items for this month.</Text>
              ) : (
                r.topItems.map((i, idx) => (
                  <View key={i.id} className="flex-row items-center justify-between py-1">
                    <Text variant="body-strong" className="flex-1" numberOfLines={1}>
                      {idx + 1}. {itemEmoji(i.name, i.categoryName)} {i.name}
                    </Text>
                    <Money paise={i.totalPaise} />
                  </View>
                ))
              )}
            </View>

            {r.biggestDrop && (
              <View className="gap-1 rounded-input bg-lime-soft p-3.5">
                <Text variant="label" className="text-neem">
                  Biggest drop
                </Text>
                <Text>
                  Spent {formatINR(r.biggestDrop.savedPaise)} less on{" "}
                  {itemEmoji(r.biggestDrop.name, r.biggestDrop.categoryName)} {r.biggestDrop.name} than{" "}
                  {monthName(now, offset - 1)}.
                </Text>
              </View>
            )}

            {r.owedCount > 0 && (
              <View className="gap-1 rounded-input bg-haldi-soft p-3.5">
                <Text variant="label">Still owed to you</Text>
                <Text>
                  {formatINR(r.owedUnsettledPaise)} across {r.owedCount} {r.owedCount === 1 ? "payment" : "payments"}.
                </Text>
              </View>
            )}
          </View>
          <ReceiptEdge />
        </View>
      </ScrollView>
    </Screen>
  );
}
