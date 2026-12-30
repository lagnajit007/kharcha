import { WeeklySpend } from "@/components/kharcha/weekly-spend";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ScrollView, Share, View } from "react-native";
import { useQuery } from "@/db/provider";
import { listDailySpendTotals, monthlyRecap, monthSummary } from "@/db/repo";
import { formatINR } from "@/lib/money";
import { monthAtOffset, monthName, monthRange, recapOffset } from "@/lib/days";
import { buildRecapImagePayload, buildRecapShareText } from "@/lib/recap-share";
import { shareRecapImage, shareRecapImageAvailable } from "@/lib/files";
import { useMonthPeriod } from "@/components/period/month-period";
import { RecapStats } from "@/components/kharcha/recap-stats";
import { appLabel, itemEmoji } from "@/lib/starter";
import { useNow } from "@/hooks/use-now";
import { ReceiptEdge } from "@/components/kharcha/receipt-edge";
import { useHideAmounts } from "@/components/ui/hide-amounts";
import { Eye, EyeOff, Share2 } from "@/components/ui/icons";
import { Money } from "@/components/ui/money";
import { Button, IconButton, SegmentedControl, Text } from "@/components/ui/primitives";
import { Screen } from "@/components/ui/screen";

/** Monthly recap card with receipt edge (PRD E4). */
export default function Recap() {
  const now = useNow();
  const { period } = useLocalSearchParams<{ period?: string }>();
  const { hidden, toggle } = useHideAmounts();
  const { monthOffset } = useMonthPeriod();
  const initial = recapOffset(now, period, monthOffset);
  const earlier = Math.min(-1, initial);
  const [offset, setOffset] = useState(initial);
  const month = (value: number) => `${monthName(now, value)} ${monthAtOffset(now, value).year}`;
  const r = useQuery((db) => monthlyRecap(db, offset, now), [offset, now]);

  const mRange = monthRange(now, offset);
  const dailyTotals = useQuery((db) => listDailySpendTotals(db, { from: mRange.from, to: mRange.to }), [mRange.from, mRange.to]);
  const spending = useQuery((db) => monthSummary(db, now, offset, 0), [offset, now]);

  async function handleShareSummary() {
    await Share.share({ message: buildRecapShareText(r, month(offset)) }).catch(() => {});
  }

  async function handleShareImage() {
    const label = month(offset);
    try {
      if (shareRecapImageAvailable()) {
        const shared = await shareRecapImage(JSON.stringify(buildRecapImagePayload(r, label)));
        if (shared) return;
      }
    } catch {
      // Fall back to text share if bitmap creation or chooser fails.
    }
    await handleShareSummary();
  }

  return (
    <Screen overview
      title="Monthly recap"
      showSettings={false}
      headerRight={
        <IconButton
          outlined
          label={hidden ? "Show amounts" : "Hide amounts"}
          onPress={toggle}
          icon={hidden ? <EyeOff size={20} className="text-text" /> : <Eye size={20} className="text-text" />}
        />
      }
    >
      <ScrollView contentContainerClassName="gap-4 px-5 pb-12">
        <SegmentedControl
          options={[
            { value: "previous", label: month(earlier) },
            { value: "current", label: month(0) },
          ]}
          value={offset < 0 ? "previous" : "current"}
          onChange={(v) => setOffset(v === "previous" ? earlier : 0)}
        />

        <RecapStats data={r} now={now} spending={spending} />
        {r.paymentCount > 0 && <WeeklySpend key={offset} now={now} offset={offset} totals={dailyTotals} />}

        <View>
          <View className="gap-5 rounded-t-card bg-surface px-5 py-6">
            <View className="gap-2">
              <Text variant="label" className="text-text-muted">
                {r.paymentCount === 0 ? `No spending in ${monthName(now, offset)}` : "Top 3 items"}
              </Text>
              {r.paymentCount === 0 ? (
                <Text variant="caption">Choose another month or add a payment from Home.</Text>
              ) : r.topItems.length === 0 ? (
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

            {(r.topShop || (r.topApp && r.topApp.app !== "other")) && (
              <View className="gap-2 border-t border-border pt-4">
                {r.topShop && (
                  <View className="flex-row items-center justify-between py-0.5">
                    <View className="flex-1">
                      <Text variant="caption">Top shop</Text>
                      <Text variant="body-strong" numberOfLines={1}>
                        {r.topShop.name}
                      </Text>
                    </View>
                    <Money paise={r.topShop.totalPaise} />
                  </View>
                )}
                {r.topApp && r.topApp.app !== "other" && (
                  <View className="flex-row items-center justify-between py-0.5">
                    <View className="flex-1">
                      <Text variant="caption">Top UPI app</Text>
                      <Text variant="body-strong" numberOfLines={1}>
                        {appLabel(r.topApp.app)}
                      </Text>
                    </View>
                    <Money paise={r.topApp.totalPaise} />
                  </View>
                )}
              </View>
            )}

            {r.paymentCount > 0 && r.biggestDrop && (
              <View className="gap-1 rounded-input bg-lime-soft p-3.5">
                <Text variant="label" className="text-neem">
                  Biggest drop
                </Text>
                <Text>
                  {hidden
                    ? `Spent less on ${itemEmoji(r.biggestDrop.name, r.biggestDrop.categoryName)} ${r.biggestDrop.name} than ${monthName(now, offset - 1)}.`
                    : `Spent ${formatINR(r.biggestDrop.savedPaise)} less on ${itemEmoji(r.biggestDrop.name, r.biggestDrop.categoryName)} ${r.biggestDrop.name} than ${monthName(now, offset - 1)}.`}
                </Text>
              </View>
            )}

            {r.deliveryHandlingPaise > 0 && (
              <View className="gap-1 border-t border-border pt-3">
                <Text variant="caption">
                  {hidden ? "Delivery and handling included" : formatINR(r.deliveryHandlingPaise)}
                  {hidden ? "" : " on delivery and handling"}{" "}
                  {offset === 0 ? "this month" : `in ${monthName(now, offset)}`}
                </Text>
              </View>
            )}

            {r.receivedPaise > 0 && (
              <View className="gap-1 border-t border-border pt-3">
                <View className="flex-row items-center justify-between">
                  <Text variant="label" className="text-text-muted">
                    Money received {offset === 0 ? "this month" : `in ${monthName(now, offset)}`}
                  </Text>
                  <Money paise={r.receivedPaise} credit />
                </View>
                <Text variant="caption">
                  Spending totals are never reduced by money received.
                </Text>
              </View>
            )}

            {r.owedCount > 0 && (
              <View className="gap-1 rounded-input bg-haldi-soft p-3.5">
                <Text variant="label">Owed to me · all months</Text>
                <Text>
                  {hidden
                    ? `Pending across ${r.owedCount} ${r.owedCount === 1 ? "payment" : "payments"}.`
                    : `${formatINR(r.owedUnsettledPaise)} across ${r.owedCount} ${r.owedCount === 1 ? "payment" : "payments"}.`}
                </Text>
              </View>
            )}
          </View>
          <ReceiptEdge />
        </View>

        {r.paymentCount > 0 && !hidden && (
          <View className="gap-2">
            <Button size="lg" icon={<Share2 size={18} className="text-on-lime" />} onPress={handleShareImage}>
              Share recap image
            </Button>
            <Button variant="secondary" onPress={handleShareSummary}>
              Share text summary
            </Button>
          </View>
        )}
      </ScrollView>
    </Screen>
  );
}
