import { GoalEditor, confirmGoalRemoval } from "@/components/kharcha/goal-editor";
import { useHideAmounts } from "@/components/ui/hide-amounts";
import { useState } from "react";
import { ScrollView, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { ItemTrend } from "@/components/kharcha/item-trend";
import { TransactionRow } from "@/components/kharcha/transaction-row";
import { usePaymentsUi } from "@/components/payments/payments-ui";
import { useMonthPeriod } from "@/components/period/month-period";
import { useDb, useQuery } from "@/db/provider";
import { deleteGoal, itemDetail, listGoalsWithProgress, listPayments } from "@/db/repo";
import { formatINR } from "@/lib/money";
import { BETA_FEATURES } from "@/lib/features";
import { dayLabel, istDayKey, monthName, monthRange, monthAtOffset } from "@/lib/days";
import { itemEmoji } from "@/lib/starter";
import { useNow } from "@/hooks/use-now";
import { GoalCard } from "@/components/kharcha/goal-card";
import { ItemStats } from "@/components/kharcha/recap-stats";
import { Button, Divider, Empty, MonthPill, Section, Text } from "@/components/ui/primitives";
import { Screen } from "@/components/ui/screen";

/** Item detail (PRD E2, E3): monthly total, 6-month trend, price history per shop, and item goal. */
export default function ItemDetail() {
  const { hidden } = useHideAmounts();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const itemId = Number(id);
  const { mutate } = useDb();
  const now = useNow();
  const { monthOffset, openMonthPicker } = useMonthPeriod();
  const { openDetail, isPendingDelete } = usePaymentsUi();
  const range = monthRange(now, monthOffset);
  const detail = useQuery(
    (db) => (Number.isInteger(itemId) ? itemDetail(db, itemId, range.from) : null),
    [itemId, range.from],
  );
  const recent = useQuery(
    (db) => (detail ? listPayments(db, { itemId, ...range }, 4) : []),
    [itemId, range.from, range.to],
  )
    .filter((p) => !isPendingDelete(p.id))
    .slice(0, 3);
  const existingGoal = useQuery(
    (db) => listGoalsWithProgress(db, now).find((g) => g.itemId === itemId) ?? null,
    [itemId, now],
  );
  const [editingGoal, setEditingGoal] = useState(false);

  if (!detail) {
    return (
      <Screen title="Item" showSettings={false}>
        <Empty title="Item not found" body="It may have been merged or removed." />
      </Screen>
    );
  }

  const emoji = itemEmoji(detail.item.name, detail.item.categoryName);

  return (
    <Screen overview title={`${emoji} ${detail.item.name}`} showSettings={false}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerClassName="gap-3 px-5 pb-12">
        <View className="flex-row flex-wrap items-center justify-between gap-2">
          <Text variant="heading" className="shrink">{detail.item.categoryName ?? "Summary"}</Text>
          <MonthPill
            label={monthName(now, monthOffset) + " " + monthAtOffset(now, monthOffset).year}
            onPress={openMonthPicker}
          />
        </View>
        <ItemStats detail={detail} now={now} monthOffset={monthOffset} />

        <Section title="Last 6 months">
          <ItemTrend key={range.from} points={detail.sixMonths} anchor={range.from} />
        </Section>

        <Section title="Recent payments">
          {recent.length ? (
            <>
              <Text variant="caption">Amounts show the full receipt.</Text>
              {recent.map((p, index) => (
                <TransactionRow
                  key={p.id}
                  className="-mx-4"
                  payment={p}
                  dateLabel={dayLabel(istDayKey(p.occurredAt), now)}
                  onPress={openDetail}
                  showDivider={index < recent.length - 1}
                />
              ))}
              <Button
                variant="secondary"
                size="md"
                onPress={() => router.navigate({ pathname: "/payments", params: { itemId: String(itemId) } })}
              >
                See all payments
              </Button>
            </>
          ) : (
            <Text variant="caption">No payments for this item in {monthName(now, monthOffset)}.</Text>
          )}
        </Section>
        <Section title="Shops & prices">
          {detail.shops.length > 0 && <Text variant="caption">All-time prices per unit</Text>}
          {detail.shops.length === 0 ? (
            <Text variant="caption">No shops recorded for this item yet.</Text>
          ) : (
            detail.shops.map((s, idx) => (
              <View key={s.shopId}>
                {idx > 0 && <Divider />}
                <View className="min-h-12 flex-row flex-wrap items-center justify-between gap-2 py-2">
                  <View className="grow basis-1/2 gap-1">
                    <Text variant="body-strong" numberOfLines={1}>
                      {s.shopName}
                    </Text>
                    <Text variant="caption">
                      {s.count}× · last {dayLabel(istDayKey(s.lastAt), now)}
                    </Text>
                  </View>
                  <View className="items-end">
                    <Text variant="body-strong" style={{ fontVariant: ["tabular-nums"] }}>
                      avg {hidden ? "\u2022".repeat(4) : formatINR(s.avgUnitPaise)}
                    </Text>
                    <Text variant="caption" style={{ fontVariant: ["tabular-nums"] }}>
                      last {hidden ? "\u2022".repeat(4) : formatINR(s.lastPaise)}
                    </Text>
                  </View>
                </View>
              </View>
            ))
          )}
        </Section>

        {BETA_FEATURES.goals && (
          <Section
            title={monthOffset === 0 ? "Monthly goal" : "Current goal"}
            action={
              <Button
                variant="tertiary"
                size="md"
                onPress={() => {
                  setEditingGoal((v) => !v);
                }}
              >
                {editingGoal ? "Cancel" : existingGoal ? "Edit" : "+ Set goal"}
              </Button>
            }
          >
            {existingGoal && !editingGoal && (
              <View className="gap-2">
                <GoalCard
                  name={existingGoal.name}
                  emoji={emoji}
                  spentPaise={existingGoal.spentPaise}
                  limitPaise={existingGoal.limitPaise ?? 0}
                  spentCount={existingGoal.count}
                  limitCount={existingGoal.limitCount ?? undefined}
                  countLabel={existingGoal.count ? `${existingGoal.count}×` : undefined}
                />
                <Button
                  variant="tertiary"
                  size="md"
                  onPress={() =>
                    confirmGoalRemoval(existingGoal, () => mutate((db) => deleteGoal(db, existingGoal.id)))
                  }
                >
                  Remove goal
                </Button>
              </View>
            )}
            {!existingGoal && !editingGoal && (
              <Text variant="caption">Keep a monthly limit on {detail.item.name} to track progress here.</Text>
            )}
            {editingGoal && <GoalEditor goal={existingGoal} itemId={itemId} onSaved={() => setEditingGoal(false)} />}
          </Section>
        )}
      </ScrollView>
    </Screen>
  );
}
