import { GoalEditor, confirmGoalRemoval } from "@/components/kharcha/goal-editor";
import { useHideAmounts } from "@/components/ui/hide-amounts";
import { useDockPadding } from "@/components/navigation/dock";
import { and, eq, gte, lt, sql } from "drizzle-orm";
import { payment } from "@/db/schema";
import {
  BreakdownLine,
  ItemsHeader,
  TaggedSpend,
  RecapGroup,
  GroupedList,
  type BreakdownRow,
} from "@/components/kharcha/items-overview";
import { useState } from "react";
import { ScrollView, View, useWindowDimensions } from "react-native";
import { router } from "expo-router";
import { useDb, useQuery } from "@/db/provider";
import {
  countPayments,
  countTaggedPayments,
  deleteGoal,
  itemBreakdowns,
  listCategories,
  listGoalsWithProgress,
  listItems,
} from "@/db/repo";
import { formatINR } from "@/lib/money";
import { BETA_FEATURES } from "@/lib/features";
import { monthName, monthRange } from "@/lib/days";
import { appLabel, categoryColour, itemEmoji } from "@/lib/starter";
import { useNow } from "@/hooks/use-now";
import { PressableSpring, Reveal, SpringControls } from "@/components/ui/PressableSpring";
import { useThemeColors } from "@/components/ui/theme";
import { Skeleton } from "@/components/ui/Skeleton";
import { useDelayedLoading } from "@/hooks/use-delayed-loading";
import type { ErrorBoundaryProps } from "expo-router";
import { Card, Chip, Empty, SearchField, Section, Text, TextButton, cn } from "@/components/ui/primitives";

import { Screen } from "@/components/ui/screen";

import { GoalCard } from "@/components/kharcha/goal-card";

import { useMonthPeriod } from "@/components/period/month-period";

const TAGGED_NEEDED = 5;
const MAX_VISIBLE_ROWS = 5;

type Tab = "item" | "category" | "shop" | "app";
const TABS: { value: Tab; label: string }[] = [
  { value: "item", label: "Items" },
  { value: "category", label: "Categories" },
  ...(BETA_FEATURES.itemExtraTabs
    ? ([
        { value: "shop", label: "Shops" },
        { value: "app", label: "Apps" },
      ] as const)
    : []),
];

function countTimesLabel(n: number): string {
  return n === 1 ? "1 time" : `${n} times`;
}

export default function Items() {
  const { hidden } = useHideAmounts();
  const { mutate } = useDb();
  const now = useNow();
  const colors = useThemeColors();

  const { fontScale, width } = useWindowDimensions();
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState("");
  const paddingBottom = useDockPadding();
  const { monthOffset, isSwitchingMonth, openMonthPicker } = useMonthPeriod();
  const delayed = useDelayedLoading(isSwitchingMonth);
  const [tab, setTab] = useState<Tab>("item");
  const [showAllRows, setShowAllRows] = useState(false);
  const [addingGoal, setAddingGoal] = useState(false);
  const [goalType, setGoalType] = useState<"item" | "category">("item");
  const [pickedId, setPickedId] = useState<number | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const tagged = useQuery(countTaggedPayments);
  const data = useQuery((db) => itemBreakdowns(db, monthOffset, now), [monthOffset, now]);
  const goals = useQuery((db) => listGoalsWithProgress(db, now), [now]);
  const allItems = useQuery((db) => listItems(db, { includeArchived: false }));
  const allCategories = useQuery(listCategories);

  const left = Math.max(TAGGED_NEEDED - tagged, 0);
  const denominator = Math.max(data.totalSpendPaise, 1);

  const current = monthRange(now, monthOffset);
  const prior = monthRange(now, monthOffset - 1);
  // The Payments "tagged" filter includes non-spending entries. Match the recap's tagged debits.
  const summary = useQuery(
    (db) => {
      const read = (range: typeof current) =>
        db
          .select({ count: sql<number>`count(*)`, total: sql<number>`coalesce(sum(${payment.amountPaise}),0)` })
          .from(payment)
          .where(
            and(
              eq(payment.direction, "debit"),
              eq(payment.kind, "spend"),
              eq(payment.status, "tagged"),
              gte(payment.occurredAt, range.from),
              lt(payment.occurredAt, range.to),
            ),
          )
          .get();
      const selected = read(current);
      return { total: selected?.total ?? 0, count: selected?.count ?? 0, previous: read(prior)?.total ?? 0 };
    },
    [current.from],
  );
  const remaining = useQuery((db) => countPayments(db, { ...current, status: "untagged" }), [current.from]);
  const units = new Map(allItems.map((i) => [i.id, i.unit]));
  function itemCaption(id: number, qty: number, total: number) {
    const unit = units.get(id);
    const count = unit && /^[a-z]+$/i.test(unit) ? `${qty} ${unit}${qty === 1 ? "" : "s"}` : countTimesLabel(qty);
    return hidden || !qty ? count : `${count} · ${formatINR(Math.round(total / qty))} avg`;
  }
  const rows: BreakdownRow[] =
    tab === "item"
      ? data.byItem.map((i) => ({
          key: i.id,
          label: i.name,
          totalPaise: i.totalPaise,
          countLabel: itemCaption(i.id, i.qty || i.count, i.totalPaise),
          sharePct: Math.max(1, Math.round((i.totalPaise / denominator) * 100)),
          fill: categoryColour(i.categoryName),
          onPress: () => router.push({ pathname: "/item/[id]", params: { id: String(i.id) } }),
        }))
      : tab === "category"
        ? data.byCategory.map((c) => ({
            key: c.id,
            label: c.name,
            totalPaise: c.totalPaise,
            countLabel: countTimesLabel(c.count),
            sharePct: Math.max(1, Math.round((c.totalPaise / denominator) * 100)),
            fill: categoryColour(c.name),
            onPress: () => router.navigate({ pathname: "/payments", params: { categoryId: String(c.id) } }),
          }))
        : tab === "shop"
          ? data.byShop.map((s) => ({
              key: s.id,
              label: s.name,
              totalPaise: s.totalPaise,
              countLabel: countTimesLabel(s.count),
              sharePct: Math.max(1, Math.round((s.totalPaise / denominator) * 100)),
              fill: "shop",
              onPress: () => router.navigate({ pathname: "/payments", params: { shopId: String(s.id) } }),
            }))
          : data.byApp.map((a) => ({
              key: a.app,
              label: appLabel(a.app),
              totalPaise: a.totalPaise,
              countLabel: countTimesLabel(a.count),
              sharePct: Math.max(1, Math.round((a.totalPaise / denominator) * 100)),
              fill: "app",
              onPress: () => router.navigate({ pathname: "/payments", params: { upiApp: a.app } }),
            }));

  const filtered = rows.filter((row) => row.label.toLowerCase().includes(query.trim().toLowerCase()));
  const visibleRows = showAllRows ? filtered : filtered.slice(0, MAX_VISIBLE_ROWS);
  const currentGoals = new Map(goals.map((g) => [g.itemId ? `item-${g.itemId}` : `category-${g.categoryId}`, g]));
  function withGoal(row: BreakdownRow): BreakdownRow {
    const g = monthOffset === 0 ? currentGoals.get(`${tab}-${row.key}`) : null;
    if (!g) return row;
    const byCount = !g.limitPaise;
    const limit = byCount ? g.limitCount : g.limitPaise;
    return limit ? { ...row, goal: { byCount, limit, spent: byCount ? g.count : g.spentPaise } } : row;
  }
  function resetGoal() {
    setEditingId(null);
    setAddingGoal(false);
    setPickedId(null);
  }
  const tag = () => router.navigate({ pathname: "/payments", params: { status: "untagged" } });
  const label = TABS.find((t) => t.value === tab)!.label.toLowerCase();
  const expand = () => setShowAllRows((v) => !v);
  const more = filtered.length > MAX_VISIBLE_ROWS;
  const wrap = width < 360 || fontScale > 1.1;

  const month = monthName(now, monthOffset);
  return (
    <SpringControls.Provider value>
      <Screen
        title="Items"
        showSettings={false}
        showBack={false}
        headerInset={20}
        headerVertical={12}
        bottomInset={false}
        headerRight={<ItemsHeader month={month} pick={openMonthPicker} />}
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom, paddingHorizontal: 20, gap: 12, flexGrow: 1 }}
          showsVerticalScrollIndicator={false}
        >
          {delayed ? (
            <Skeleton.Items />
          ) : left > 0 ? (
            <Empty
              layout="centered"
              illustration="emptyItemsStack"
              title="Track your items"
              body={`Tag ${left} more ${left === 1 ? "payment" : "payments"} to see item and category breakdowns.`}
              action={<TextButton onPress={tag}>Go to payments</TextButton>}
            />
          ) : (
            <>
              <TaggedSpend
                summary={summary}
                prior={monthName(now, monthOffset - 1).slice(0, 3)}
                items={data.byItem.length}
                fees={data.deliveryHandlingPaise}
                tag={tag}
                open={() => router.navigate({ pathname: "/payments", params: { status: "tagged" } })}
              />
              <RecapGroup
                month={month}
                recap={BETA_FEATURES.monthlyRecap ? () => router.push("/recap?period=selected") : undefined}
                tag={tag}
                remaining={remaining}
                fees={data.deliveryHandlingPaise}
              />
              <View
                accessibilityRole="tablist"
                style={{ padding: 4, borderRadius: wrap ? 24 : 999 }}
                className="flex-row flex-wrap bg-surface-muted"
              >
                {TABS.map((t) => {
                  const selected = t.value === tab;
                  return (
                    <PressableSpring
                      key={t.value}
                      accessibilityRole="tab"
                      testID={`breakdown-${t.value}`}
                      accessibilityLabel={t.label}
                      accessibilityState={{ selected }}
                      onPress={() => {
                        if (!selected) {
                          setTab(t.value);
                          setShowAllRows(false);
                          setQuery("");
                        }
                      }}
                      style={[
                        { minHeight: 48, borderColor: selected ? colors.itemsBorder : "transparent" },
                        wrap ? { width: "50%" } : { flex: t.value === "category" ? 1.45 : 1 },
                      ]}
                      className={cn("items-center justify-center rounded-full border", selected && "bg-surface")}
                    >
                      <Text variant="label" className={cn("text-center", !selected && "text-text-muted")}>
                        {t.label}
                      </Text>
                    </PressableSpring>
                  );
                })}
              </View>
              {searching && (
                <Reveal>
                  <SearchField placeholder={`Search ${label}`} value={query} onChangeText={setQuery} />
                </Reveal>
              )}
              <Card style={{ padding: 0, borderColor: colors.itemsBorder, overflow: "hidden" }}>
                <View
                  className="flex-row flex-wrap items-center justify-between gap-1"
                  style={{ paddingHorizontal: 20, paddingTop: 20, paddingBottom: 8 }}
                >
                  <Text variant="heading">Tracked {label}</Text>
                  <Text variant="caption">Spend · share</Text>
                </View>
                <Reveal key={tab} fadeOnly>
                  {visibleRows.length === 0 ? (
                    <Empty
                      illustration={query ? "searchNoResults" : "emptyItemsStack"}
                      title={query ? "No matches" : `No ${label} in ${month}`}
                      body={query ? "Try a different name." : "Choose another month to see a breakdown."}
                      action={
                        <TextButton onPress={query ? () => setQuery("") : openMonthPicker}>
                          {query ? "Clear search" : "Choose month"}
                        </TextButton>
                      }
                    />
                  ) : (
                    <GroupedList>
                      {visibleRows.map((r) => (
                        <BreakdownLine key={r.key} row={withGoal(r)} />
                      ))}
                    </GroupedList>
                  )}
                  {more && (
                    <TextButton className="min-h-[48px]" onPress={expand}>
                      {showAllRows ? "Show less" : `Show all (${filtered.length})`}
                    </TextButton>
                  )}
                </Reveal>
              </Card>
              <View className="flex-row flex-wrap justify-between gap-x-2">
                <TextButton
                  onPress={() => {
                    setSearching(!searching);
                    setQuery("");
                  }}
                >
                  {searching ? "Close search" : "Search"}
                </TextButton>
                <TextButton onPress={() => router.push("/manage-items")}>Manage items</TextButton>
                <TextButton onPress={() => router.push("/prompts")}>Prompts</TextButton>
              </View>
            </>
          )}
          {BETA_FEATURES.goals && left === 0 && (
            <View>
              <Section
                title={monthOffset === 0 ? "Habit goals" : "Current month goals"}
                action={
                  <TextButton
                    onPress={() => {
                      resetGoal();
                      setAddingGoal(!addingGoal);
                    }}
                  >
                    {addingGoal ? "Cancel" : "+ Set goal"}
                  </TextButton>
                }
              >
                {addingGoal && (
                  <Reveal>
                    <View className="gap-3 rounded-input bg-surface-muted p-3">
                      <View className="flex-row gap-2">
                        <Chip
                          label="Item"
                          selected={goalType === "item"}
                          onPress={() => {
                            setGoalType("item");
                            setPickedId(null);
                          }}
                        />
                        <Chip
                          label="Category"
                          selected={goalType === "category"}
                          onPress={() => {
                            setGoalType("category");
                            setPickedId(null);
                          }}
                        />
                      </View>
                      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2">
                        {(goalType === "item" ? allItems : allCategories).map((entry) => (
                          <Chip
                            key={entry.id}
                            label={entry.name}
                            emoji={goalType === "item" ? itemEmoji(entry.name) : undefined}
                            selected={pickedId === entry.id}
                            onPress={() => setPickedId(entry.id)}
                          />
                        ))}
                      </ScrollView>
                      <GoalEditor
                        itemId={goalType === "item" ? pickedId : null}
                        categoryId={goalType === "category" ? pickedId : null}
                        onSaved={resetGoal}
                      />
                    </View>
                  </Reveal>
                )}

                {goals.length === 0 && !addingGoal ? (
                  <Text variant="caption">
                    Set a monthly limit on an item or category to watch habits calmly without surprise alerts.
                  </Text>
                ) : (
                  <View className="gap-3">
                    {goals.map((g) => (
                      <View key={g.id} className="gap-2">
                        <PressableSpring
                          accessibilityRole="button"
                          accessibilityLabel={
                            g.itemId
                              ? `${g.name} goal, view item details`
                              : `${g.name} category goal, view matching payments`
                          }
                          className="active:opacity-80"
                          onPress={() => {
                            if (g.itemId) router.push({ pathname: "/item/[id]", params: { id: String(g.itemId) } });
                            else if (g.categoryId)
                              router.navigate({ pathname: "/payments", params: { categoryId: String(g.categoryId) } });
                          }}
                        >
                          <GoalCard
                            name={g.name}
                            emoji={g.itemId ? itemEmoji(g.name, g.categoryName) : "🎯"}
                            spentPaise={g.spentPaise}
                            limitPaise={g.limitPaise ?? 0}
                            spentCount={g.count}
                            limitCount={g.limitCount ?? undefined}
                            countLabel={g.count ? countTimesLabel(g.count) : undefined}
                          />
                        </PressableSpring>
                        {editingId === g.id ? (
                          <>
                            <GoalEditor goal={g} itemId={g.itemId} categoryId={g.categoryId} onSaved={resetGoal} />
                            <TextButton onPress={resetGoal}>Cancel</TextButton>
                          </>
                        ) : (
                          <View className="flex-row flex-wrap justify-end gap-4">
                            <TextButton
                              accessibilityLabel={`Edit goal for ${g.name}`}
                              onPress={() => {
                                resetGoal();
                                setEditingId(g.id);
                              }}
                            >
                              Edit goal
                            </TextButton>
                            <TextButton
                              accessibilityLabel={`Remove goal for ${g.name}`}
                              onPress={() => confirmGoalRemoval(g, () => mutate((db) => deleteGoal(db, g.id)))}
                            >
                              Remove
                            </TextButton>
                          </View>
                        )}
                      </View>
                    ))}
                  </View>
                )}
              </Section>
            </View>
          )}
        </ScrollView>
        <View importantForAccessibility="no-hide-descendants" className="absolute inset-x-0 bottom-0 bg-canvas" style={{height:paddingBottom-8}} />
      </Screen>
    </SpringControls.Provider>
  );
}
export function ErrorBoundary({ retry }: ErrorBoundaryProps) {
  return (
    <Screen title="Items" showSettings={false} showBack={false}>
      <Empty
        layout="centered"
        title="Items couldn't load"
        body="Your payments are still on this device."
        action={<TextButton onPress={() => void retry()}>Retry</TextButton>}
      />
    </Screen>
  );
}
