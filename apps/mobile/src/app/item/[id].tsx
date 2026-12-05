import { useState } from "react";
import { ScrollView, TextInput, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import Svg, { Circle, Line, Polyline } from "react-native-svg";
import { useDb, useQuery } from "@/db/provider";
import { deleteGoal, itemDetail, listGoalsWithProgress, upsertGoal } from "@/db/repo";
import { formatINR, parseRupees } from "@/lib/money";
import { BETA_FEATURES } from "@/lib/features";
import { dayLabel, istDayKey, monthName } from "@/lib/days";
import { itemEmoji } from "@/lib/starter";
import { useNow } from "@/hooks/use-now";
import { GoalCard } from "@/components/kharcha/goal-card";
import { Money } from "@/components/ui/money";
import { Button, Empty, Section, Text, inputClass } from "@/components/ui/primitives";
import { Screen } from "@/components/ui/screen";
import { useThemeColors } from "@/components/ui/theme";

const CHART_W = 280;
const CHART_H = 96;
const PAD_X = 14;
const PAD_Y = 12;

function SixMonthTrend({ points, now }: { points: { offset: number; totalPaise: number }[]; now: number }) {
  const colors = useThemeColors();
  const max = Math.max(...points.map((p) => p.totalPaise), 1);
  const coords = points.map((p, idx) => {
    const x = PAD_X + (idx / Math.max(points.length - 1, 1)) * (CHART_W - PAD_X * 2);
    const y = PAD_Y + (1 - p.totalPaise / max) * (CHART_H - PAD_Y * 2);
    return { x, y, ...p };
  });
  const poly = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(" ");

  return (
    <View className="gap-2">
      <Svg width="100%" height={CHART_H} viewBox={`0 0 ${CHART_W} ${CHART_H}`}>
        <Line
          x1={PAD_X}
          y1={CHART_H - PAD_Y}
          x2={CHART_W - PAD_X}
          y2={CHART_H - PAD_Y}
          stroke={colors.border}
          strokeWidth={1}
          strokeDasharray="4 4"
        />
        <Line
          x1={PAD_X}
          y1={CHART_H / 2}
          x2={CHART_W - PAD_X}
          y2={CHART_H / 2}
          stroke={colors.border}
          strokeWidth={1}
          strokeDasharray="4 4"
        />
        <Polyline fill="none" stroke={colors.neem} strokeWidth={2} strokeLinejoin="round" points={poly} />
        {coords.map((c) => (
          <Circle
            key={c.offset}
            cx={c.x}
            cy={c.y}
            r={c.offset === 0 ? 4 : 3}
            fill={c.offset === 0 ? colors.lime : colors.surface}
            stroke={colors.neem}
            strokeWidth={2}
          />
        ))}
      </Svg>
      <View className="flex-row justify-between px-1">
        {points.map((p) => (
          <Text key={p.offset} variant="caption">
            {monthName(now, p.offset).slice(0, 3)}
          </Text>
        ))}
      </View>
    </View>
  );
}

/** Item detail (PRD E2, E3): monthly total, 6-month trend, price history per shop, and item goal. */
export default function ItemDetail() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const itemId = Number(id);
  const { mutate } = useDb();
  const now = useNow();
  const colors = useThemeColors();
  const detail = useQuery((db) => (Number.isInteger(itemId) ? itemDetail(db, itemId, now) : null), [itemId, now]);
  const existingGoal = useQuery(
    (db) => listGoalsWithProgress(db, now).find((g) => g.itemId === itemId) ?? null,
    [itemId, now],
  );
  const [editingGoal, setEditingGoal] = useState(false);
  const [limitText, setLimitText] = useState("");
  const [error, setError] = useState<string>();

  if (!detail) {
    return (
      <Screen title="Item" showSettings={false}>
        <Empty title="Item not found" body="It may have been merged or removed." />
      </Screen>
    );
  }

  const emoji = itemEmoji(detail.item.name, detail.item.categoryName);

  function saveGoal() {
    setError(undefined);
    const limitPaise = parseRupees(limitText);
    if (!limitPaise) return setError("Enter a monthly limit in rupees");
    mutate((db) => upsertGoal(db, { itemId: detail!.item.id, limitPaise }, now));
    setEditingGoal(false);
    setLimitText("");
  }

  return (
    <Screen title={`${emoji} ${detail.item.name}`} showSettings={false}>
      <ScrollView contentContainerClassName="gap-3 px-5 pb-12">
        <Section title={monthName(now)}>
          <Money paise={detail.thisMonth.totalPaise} size="hero" />
          <Text variant="caption">
            {detail.thisMonth.count} {detail.thisMonth.count === 1 ? "payment" : "payments"}
            {detail.thisMonth.qty > detail.thisMonth.count ? ` · ${detail.thisMonth.qty} bought` : ""}
            {detail.thisMonth.avgPaise > 0 ? ` · avg ${formatINR(detail.thisMonth.avgPaise)}` : ""}
          </Text>
          {detail.item.categoryName && <Text variant="caption">Category · {detail.item.categoryName}</Text>}
          <Button
            variant="secondary"
            size="md"
            onPress={() => router.navigate({ pathname: "/payments", params: { itemId: String(detail.item.id) } })}
          >
            See all payments
          </Button>
        </Section>

        <Section title="Last 6 months">
          <SixMonthTrend points={detail.sixMonths} now={now} />
        </Section>

        <Section title="Shops & prices">
          {detail.shops.length === 0 ? (
            <Text variant="caption">No shops recorded for this item yet.</Text>
          ) : (
            detail.shops.map((s) => (
              <View
                key={s.shopId}
                className="min-h-12 flex-row items-center justify-between border-b border-border py-2"
              >
                <View className="flex-1 gap-0.5 pr-3">
                  <Text variant="body-strong" numberOfLines={1}>
                    {s.shopName}
                  </Text>
                  <Text variant="caption">
                    {s.count}× · last {dayLabel(istDayKey(s.lastAt), now)}
                  </Text>
                </View>
                <View className="items-end">
                  <Text variant="body-strong" style={{ fontVariant: ["tabular-nums"] }}>
                    avg {formatINR(s.avgUnitPaise)}
                  </Text>
                  <Text variant="caption" style={{ fontVariant: ["tabular-nums"] }}>
                    last {formatINR(s.lastPaise)}
                  </Text>
                </View>
              </View>
            ))
          )}
        </Section>

        {BETA_FEATURES.goals && (
          <Section
            title="Monthly goal"
            action={
              <Button
                variant="tertiary"
                size="md"
                onPress={() => {
                  setEditingGoal((v) => !v);
                  setLimitText(existingGoal?.limitPaise ? String(existingGoal.limitPaise / 100) : "");
                  setError(undefined);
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
                <Button variant="tertiary" size="md" onPress={() => mutate((db) => deleteGoal(db, existingGoal.id))}>
                  Remove goal
                </Button>
              </View>
            )}
            {!existingGoal && !editingGoal && (
              <Text variant="caption">Keep a monthly limit on {detail.item.name} to track progress here.</Text>
            )}
            {editingGoal && (
              <View className="gap-2">
                <TextInput
                  accessibilityLabel="Monthly limit in rupees"
                  placeholder="Monthly limit (₹)"
                  placeholderTextColor={colors.textFaint}
                  keyboardType="decimal-pad"
                  value={limitText}
                  onChangeText={setLimitText}
                  className={inputClass}
                />
                {error && <Text className="text-label text-sindoor">{error}</Text>}
                <Button size="md" onPress={saveGoal}>
                  Save goal
                </Button>
              </View>
            )}
          </Section>
        )}
      </ScrollView>
    </Screen>
  );
}
