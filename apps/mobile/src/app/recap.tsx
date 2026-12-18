import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ScrollView, Share, View } from "react-native";
import { useQuery } from "@/db/provider";
import { monthlyRecap } from "@/db/repo";
import { formatINR } from "@/lib/money";
import { isRecapWindow, monthName } from "@/lib/days";
import { appLabel, itemEmoji } from "@/lib/starter";
import { useNow } from "@/hooks/use-now";
import { IllustrationView } from "@/components/kharcha/illustrations";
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
  const [offset, setOffset] = useState<0 | -1>(() => (period === "previous" || isRecapWindow(now) ? -1 : 0));
  const r = useQuery((db) => monthlyRecap(db, offset, now), [offset, now]);
  const delta = r.totalPaise - r.prevTotalPaise;
  const pctTagged = r.paymentCount > 0 ? Math.round((r.taggedCount / r.paymentCount) * 100) : 0;

  async function handleShareSummary() {
    const title = `Kharcha — ${monthName(now, offset)} recap`;
    const lines = [
      title,
      `Total spent: ${formatINR(r.totalPaise)} (${r.paymentCount} payments, ${pctTagged}% tagged)`,
      r.topItems.length
        ? `Top items: ${r.topItems.slice(0, 3).map((i) => `${i.name} (${formatINR(i.totalPaise)})`).join(", ")}`
        : null,
      r.topShop ? `Top shop: ${r.topShop.name} (${formatINR(r.topShop.totalPaise)})` : null,
      r.topApp ? `Top UPI app: ${appLabel(r.topApp.app)} (${formatINR(r.topApp.totalPaise)})` : null,
    ].filter(Boolean);
    await Share.share({ message: lines.join("\n") }).catch(() => {});
  }

  return (
    <Screen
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
            { value: "previous", label: monthName(now, -1) },
            { value: "current", label: monthName(now, 0) },
          ]}
          value={offset === -1 ? "previous" : "current"}
          onChange={(v) => setOffset(v === "previous" ? -1 : 0)}
        />

        <View className="items-center pt-1">
          <IllustrationView id="heroCardChai" maxWidth={148} maxHeight={128} accessibilityMode="decorative" />
        </View>

        <View>
          <View className="gap-5 rounded-t-card bg-surface px-5 py-6">
            <View className="gap-1">
              <Text variant="label" className="text-text-muted">
                {monthName(now, offset)} spending
              </Text>
              <Money paise={r.totalPaise} size="hero" />
              <Text variant="caption">
                {hidden || r.prevTotalPaise === 0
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

            {(r.topShop || r.topApp) && (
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
                {r.topApp && (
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

            {r.biggestDrop && (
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

            {r.owedCount > 0 && (
              <View className="gap-1 rounded-input bg-haldi-soft p-3.5">
                <Text variant="label">Still owed to you</Text>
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
          <Button variant="secondary" icon={<Share2 size={18} className="text-neem" />} onPress={handleShareSummary}>
            Share summary
          </Button>
        )}
      </ScrollView>
    </Screen>
  );
}
