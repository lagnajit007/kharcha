import { Pressable, ScrollView, View } from "react-native";
import { useDb, useQuery } from "@/db/provider";
import {
  listOwedToMe,
  listPayments,
  matchingOwedForCredit,
  settleOwedPayment,
  unsettleOwedPayment,
  type PaymentRow,
} from "@/db/repo";
import { groupOwedByPerson } from "@/lib/owed-grouping";
import { dayLabel, istDayKey } from "@/lib/days";
import { formatINR } from "@/lib/money";
import { useNow } from "@/hooks/use-now";
import { useHideAmounts } from "@/components/ui/hide-amounts";
import { ArrowDownLeft } from "@/components/ui/icons";
import { usePaymentsUi } from "@/components/payments/payments-ui";
import { IllustrationView } from "@/components/kharcha/illustrations";
import { PressableSpring } from "@/components/ui/PressableSpring";
import { Button, Card, Divider, Empty, Text } from "@/components/ui/primitives";
import { Screen } from "@/components/ui/screen";

/**
 * Dedicated per-person Owed to me overview (Stitch v3-owed / OwedToMe).
 */
export default function OwedToMe() {
  const now = useNow();
  const { mutate } = useDb();
  const { hidden } = useHideAmounts();
  const { openDetail, notify, isPendingDelete } = usePaymentsUi();
  const owed = useQuery(listOwedToMe);
  const rows = owed.rows.filter((p) => !isPendingDelete(p.id));
  const totalPaise = rows.reduce((sum, p) => sum + p.amountPaise, 0);

  const recentCredits = useQuery((db) => listPayments(db, { direction: "credit" }, 12), []);
  const creditMatches = useQuery(
    (db) => {
      const seen = new Set<number>();
      const hits: { credit: PaymentRow; target: PaymentRow }[] = [];
      for (const c of recentCredits) {
        for (const o of matchingOwedForCredit(db, c.id)) {
          if (!seen.has(o.id) && !isPendingDelete(o.id)) {
            seen.add(o.id);
            hits.push({ credit: c, target: o });
          }
        }
      }
      return hits.slice(0, 2);
    },
    [recentCredits],
  );

  const groups = groupOwedByPerson(rows);

  function settle(target: PaymentRow) {
    mutate((db) => settleOwedPayment(db, target.id));
    notify(`Marked ${formatINR(target.amountPaise)} settled`, () =>
      mutate((db) => unsettleOwedPayment(db, target.id)),
    );
  }

  return (
    <Screen title="Owed to me" showSettings={false}>
      <ScrollView contentContainerClassName="gap-4 px-5 pb-12" showsVerticalScrollIndicator={false}>
        <View className="flex-row items-center justify-between gap-4 pt-1">
          <View className="flex-1 gap-1">
            <Text variant="caption" className="text-text-muted">
              {groups.length === 0
                ? "All settled"
                : `${groups.length} ${groups.length === 1 ? "person owes you" : "people owe you"}`}
            </Text>
            <Text variant="hero" style={{ fontVariant: ["tabular-nums"] }}>
              {hidden ? "₹••••" : formatINR(totalPaise)}
            </Text>
          </View>
          <IllustrationView id="owedEmpty" maxWidth={76} maxHeight={76} accessibilityMode="decorative" />
        </View>

        {creditMatches.map(({ credit, target }) => (
          <View
            key={target.id}
            className="flex-row items-center justify-between gap-3 rounded-card bg-lime-soft p-4"
          >
            <View className="flex-row items-center gap-3 flex-1 min-w-0">
              <View className="h-11 w-11 items-center justify-center rounded-tile bg-lime">
                <ArrowDownLeft size={20} className="text-neem" />
              </View>
              <View className="flex-1 min-w-0">
                <Text variant="body-strong" className="text-neem" numberOfLines={1}>
                  {hidden ? "Incoming payment match" : `+${formatINR(credit.amountPaise)} from ${credit.shopName ?? target.paidForName ?? "payee"}`}
                </Text>
                <Text variant="caption" className="text-neem" numberOfLines={1}>
                  Matches {target.shopName ?? target.paidForName ?? "split"}
                </Text>
              </View>
            </View>
            <Button size="md" onPress={() => settle(target)}>
              Settle
            </Button>
          </View>
        ))}

        {groups.length === 0 ? (
          <Empty
            layout="centered"
            illustration="owedEmpty"
            title="All settled"
            body="Nobody owes you right now."
          />
        ) : (
          <View className="gap-3">
            <Text variant="label" className="text-text-muted">
              Pending splits
            </Text>
            <Card className="gap-0 overflow-hidden p-0">
              {groups.map((group, idx) => (
                <View key={group.person}>
                  {idx > 0 && <Divider className="mx-4" />}
                  <View className="gap-3 px-4 py-3.5">
                    <View className="flex-row items-center justify-between gap-3">
                      <View className="flex-row items-center gap-3 flex-1 min-w-0">
                        <View className="h-11 w-11 items-center justify-center rounded-tile bg-surface-muted">
                          <Text variant="body-strong" className="text-neem">
                            {group.initial}
                          </Text>
                        </View>
                        <View className="flex-1 min-w-0">
                          <Text variant="body-strong" numberOfLines={1}>
                            {group.person}
                          </Text>
                          <Text variant="caption" numberOfLines={1}>
                            {group.rows.length === 1
                              ? `${group.rows[0]!.shopName ?? "Split"} · ${dayLabel(istDayKey(group.rows[0]!.occurredAt), now)}`
                              : `${group.rows.length} pending splits`}
                          </Text>
                        </View>
                      </View>
                      <Text variant="body-strong" style={{ fontVariant: ["tabular-nums"] }}>
                        {hidden ? "₹••••" : formatINR(group.totalPaise)}
                      </Text>
                    </View>

                    <View className="pl-14">
                      {group.rows.map((row, rIdx) => (
                        <View key={row.id}>
                          {rIdx > 0 && <Divider className="my-0.5" />}
                          <View className="flex-row items-center justify-between gap-2">
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`Open ${row.shopName ?? group.person} payment details`}
                            onPress={() => openDetail(row)}
                            className="min-h-11 flex-1 justify-center py-1 active:opacity-75"
                          >
                            <Text variant="caption" numberOfLines={1}>
                              {row.shopName ?? "Payment"} · {dayLabel(istDayKey(row.occurredAt), now)} ·{" "}
                              {hidden ? "₹••••" : formatINR(row.amountPaise)}
                            </Text>
                          </Pressable>
                          <PressableSpring
                            accessibilityRole="button"
                            accessibilityLabel={`Settle ${formatINR(row.amountPaise)} with ${group.person}`}
                            hitSlop={4}
                            onPress={() => settle(row)}
                            className="min-h-10 items-center justify-center rounded-full border border-border bg-surface px-3.5 py-1.5"
                          >
                            <Text variant="label" className="text-neem">
                              Settle
                            </Text>
                          </PressableSpring>
                          </View>
                        </View>
                      ))}
                    </View>
                  </View>
                </View>
              ))}
            </Card>
          </View>
        )}
      </ScrollView>
    </Screen>
  );
}
