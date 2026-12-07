import { useState } from "react";
import { Alert, Pressable, ScrollView, TextInput, View } from "react-native";
import { router } from "expo-router";
import { useDb, useQuery } from "@/db/provider";
import {
  countTaggedPayments,
  countPayments,
  deleteGoal,
  itemBreakdowns,
  listCategories,
  listGoalsWithProgress,
  listItems,
  upsertGoal,
} from "@/db/repo";
import { formatINRCompact, parseRupees } from "@/lib/money";
import { BETA_FEATURES } from "@/lib/features";
import { monthName } from "@/lib/days";
import { appLabel, categoryColour, itemEmoji } from "@/lib/starter";
import { useNow } from "@/hooks/use-now";
import { Calendar, ChartColumn, ChevronDown, ChevronRight } from "@/components/ui/icons";
import { Button, Chip, Divider, Empty, Section, Text, cn, inputClass } from "@/components/ui/primitives";
import { useThemeColors } from "@/components/ui/theme";
import { Screen } from "@/components/ui/screen";
import { SCREEN_COPY } from "@/i18n/strings";
import { GoalCard } from "@/components/kharcha/goal-card";
import { IllustrationView } from "@/components/kharcha/illustrations";
import { usePaymentsUi } from "@/components/payments/payments-ui";
import { useMonthPeriod } from "@/components/period/month-period";

const TAGGED_NEEDED = 5;

type Tab = "item" | "category" | "shop" | "app";
const TABS: { id: Tab; label: string; hint: string }[] = [
  { id: "item", label: "Items", hint: "Specific goods & services you bought" },
  { id: "category", label: "Categories", hint: "Broader groups across items" },
  ...(BETA_FEATURES.itemExtraTabs
    ? ([
        { id: "shop", label: "Shops", hint: "Payees and merchants you paid" },
        { id: "app", label: "Apps", hint: "UPI apps and payment rails" },
      ] as const)
    : []),
];

type BarRow = {
  key: string | number;
  label: string;
  totalPaise: number;
  meta: string;
  fill: string;
  onPress: () => void;
};

/** Item, category and merchant insights for recorded payments. */
export default function Items() {
  const { mutate } = useDb();
  const { openAdd } = usePaymentsUi();
  const now = useNow();
  const colors = useThemeColors();
  const { monthOffset, openMonthPicker } = useMonthPeriod();
  const [tab, setTab] = useState<Tab>("item");
  const [addingGoal, setAddingGoal] = useState(false);
  const [goalType, setGoalType] = useState<"item" | "category">("item");
  const [pickedId, setPickedId] = useState<number | null>(null);
  const [limitRupees, setLimitRupees] = useState("");
  const [goalError, setGoalError] = useState<string>();

  const tagged = useQuery(countTaggedPayments);
  const paymentCount = useQuery(countPayments);
  const untaggedCount = useQuery((db) => countPayments(db, { status: "untagged" }));
  const data = useQuery((db) => itemBreakdowns(db, monthOffset, now), [monthOffset, now]);
  const goals = useQuery((db) => listGoalsWithProgress(db, now), [now]);
  const allItems = useQuery((db) => listItems(db, { includeArchived: false }));
  const allCategories = useQuery(listCategories);

  const left = Math.max(TAGGED_NEEDED - tagged, 0);

  const rows: BarRow[] =
    tab === "item"
      ? data.byItem.map((i) => ({
          key: i.id,
          label: `${itemEmoji(i.name, i.categoryName)} ${i.name}`,
          totalPaise: i.totalPaise,
          meta: i.qty > i.count ? `${i.qty} bought · ${i.count}×` : `${i.count}×`,
          fill: categoryColour(i.categoryName),
          onPress: () => router.push({ pathname: "/item/[id]", params: { id: String(i.id) } }),
        }))
      : tab === "category"
        ? data.byCategory.map((c) => ({
            key: c.id,
            label: c.name,
            totalPaise: c.totalPaise,
            meta: `${c.count}×`,
            fill: categoryColour(c.name),
            onPress: () => router.navigate({ pathname: "/payments", params: { categoryId: String(c.id) } }),
          }))
        : tab === "shop"
          ? data.byShop.map((s) => ({
              key: s.id,
              label: s.name,
              totalPaise: s.totalPaise,
              meta: `${s.count}×`,
              fill: "bg-neem",
              onPress: () => router.navigate({ pathname: "/payments", params: { shopId: String(s.id) } }),
            }))
          : data.byApp.map((a) => ({
              key: a.app,
              label: appLabel(a.app),
              totalPaise: a.totalPaise,
              meta: `${a.count}×`,
              fill: "bg-neem",
              onPress: () => router.navigate({ pathname: "/payments", params: { upiApp: a.app } }),
            }));

  const max = Math.max(...rows.map((r) => r.totalPaise), 1);

  function saveGoal() {
    setGoalError(undefined);
    const limitPaise = parseRupees(limitRupees);
    if (!pickedId) return setGoalError(`Choose ${goalType === "item" ? "an item" : "a category"}`);
    if (!limitPaise) return setGoalError("Enter a monthly limit in rupees");
    mutate((db) =>
      upsertGoal(
        db,
        goalType === "item" ? { itemId: pickedId, limitPaise } : { categoryId: pickedId, limitPaise },
        now,
      ),
    );
    setAddingGoal(false);
    setPickedId(null);
    setLimitRupees("");
  }

  const activeTab = TABS.find((t) => t.id === tab) ?? TABS[0]!;

  if (paymentCount === 0) {
    return (
      <Screen title={SCREEN_COPY.items.title} subtitle={SCREEN_COPY.items.subtitle} bottomInset={false}>
        <Empty
          layout="centered"
          illustration="emptyItemsStack"
          title={SCREEN_COPY.items.emptyTitle}
          body={SCREEN_COPY.items.emptyBody}
          action={
            <View className="w-full items-center gap-3">
              <Text variant="caption">0 of {TAGGED_NEEDED} tagged</Text>
              <Button onPress={() => openAdd()}>Add a payment</Button>
            </View>
          }
        />
      </Screen>
    );
  }

  return (
    <Screen title={SCREEN_COPY.items.title} subtitle={SCREEN_COPY.items.subtitle} bottomInset={false}>
      <ScrollView contentContainerClassName="gap-3 px-5 pb-28">
        <View className="flex-row items-center justify-between gap-2">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Choose month, ${monthName(now, monthOffset)}`}
            onPress={openMonthPicker}
            className="min-h-11 flex-row items-center gap-2 rounded-full bg-surface-muted px-3.5"
          >
            <Calendar size={15} className="text-text-muted" />
            <Text variant="label">{monthName(now, monthOffset)}</Text>
            <ChevronDown size={14} className="text-text-muted" />
          </Pressable>
          {BETA_FEATURES.monthlyRecap && (
            <Button variant="secondary" size="md" onPress={() => router.push("/recap")}>
              Recap
            </Button>
          )}
        </View>

        {left > 0 ? (
          <View className="gap-2 rounded-card border border-border bg-surface p-4">
            <View className="flex-row items-center gap-2.5">
              <View className="h-9 w-9 items-center justify-center rounded-tile bg-lime-soft">
                <ChartColumn size={18} className="text-neem" />
              </View>
              <View className="flex-1 gap-0.5">
                <Text variant="body-strong">
                  {tagged} of {TAGGED_NEEDED} payments tagged
                </Text>
                <Text variant="caption">
                  {untaggedCount > 0
                    ? "Review untagged payments to build clearer item price insights."
                    : "Add and tag another payment to build clearer item price insights."}
                </Text>
              </View>
            </View>
            <Button
              variant={untaggedCount > 0 ? "secondary" : "primary"}
              size="md"
              onPress={() =>
                untaggedCount > 0
                  ? router.navigate({ pathname: "/payments", params: { status: "untagged" } })
                  : openAdd()
              }
            >
              {untaggedCount > 0 ? "Review untagged payments" : "Add a payment"}
            </Button>
          </View>
        ) : null}

        <View className="gap-1.5">
          <View className="flex-row rounded-full bg-surface-muted p-1">
            {TABS.map((t) => {
              const active = tab === t.id;
              return (
                <Pressable
                  key={t.id}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                  onPress={() => setTab(t.id)}
                  className={cn(
                    "min-h-10 items-center justify-center rounded-full px-2",
                    t.id === "category" ? "flex-[1.35]" : "flex-1",
                    active && "border border-border/60 bg-surface",
                  )}
                >
                  <Text
                    variant="label"
                    className={active ? "text-neem" : "text-text-muted"}
                  >
                    {t.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <Text variant="caption" className="px-1">
            {activeTab.hint}
          </Text>
        </View>

        <Section
          title={`${monthName(now, monthOffset)} · ${activeTab.label}`}
          action={
            <Text variant="caption" style={{ fontVariant: ["tabular-nums"] }}>
              {formatINRCompact(data.totalSpendPaise)} total
            </Text>
          }
        >
          {rows.length === 0 ? (
            <View className="items-center gap-2 px-4 py-4">
              <IllustrationView id="emptyItemsStack" maxWidth={126} maxHeight={122} />
              <Text variant="body-strong" className="text-center">
                Nothing tagged for this month yet
              </Text>
              <Text variant="caption" className="text-center">
                Tag a payment to see item insights here.
              </Text>
            </View>
          ) : (
            rows.map((r, i) => (
              <View key={r.key}>
                <Pressable
                  accessibilityRole="button"
                  onPress={r.onPress}
                  className="min-h-12 gap-1.5 rounded-tile px-1 py-2 active:bg-surface-muted"
                >
                  <View className="flex-row items-center justify-between gap-2">
                    <Text variant="body-strong" className="flex-1" numberOfLines={1}>
                      {r.label}
                    </Text>
                    <Text variant="caption">{r.meta}</Text>
                    <ChevronRight size={16} className="text-text-muted" />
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
                </Pressable>
                {i < rows.length - 1 && <Divider />}
              </View>
            ))
          )}
        </Section>

        {BETA_FEATURES.goals && (
          <Section
            title="Habit goals"
            action={
              <Button
                variant="tertiary"
                size="md"
                onPress={() => {
                  setAddingGoal((v) => !v);
                  setGoalError(undefined);
                }}
              >
                {addingGoal ? "Cancel" : "+ Set goal"}
              </Button>
            }
          >
            {addingGoal && (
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
                <TextInput
                  accessibilityLabel="Monthly limit in rupees"
                  placeholder="Monthly limit (₹), e.g. 1500"
                  placeholderTextColor={colors.textFaint}
                  keyboardType="decimal-pad"
                  value={limitRupees}
                  onChangeText={setLimitRupees}
                  className={inputClass}
                />
                {goalError && <Text className="text-label text-sindoor">{goalError}</Text>}
                <Button size="md" onPress={saveGoal}>
                  Save goal
                </Button>
              </View>
            )}

            {goals.length === 0 && !addingGoal ? (
              <Text variant="caption">
                Set a monthly limit on an item or category to watch habits calmly without surprise alerts.
              </Text>
            ) : (
              <View className="gap-3">
                {goals.map((g) => (
                  <Pressable
                    key={g.id}
                    onPress={() => {
                      if (g.itemId) router.push({ pathname: "/item/[id]", params: { id: String(g.itemId) } });
                    }}
                    onLongPress={() =>
                      Alert.alert("Remove goal?", `Stop tracking the monthly limit for ${g.name}?`, [
                        { text: "Keep", style: "cancel" },
                        { text: "Remove", style: "destructive", onPress: () => mutate((db) => deleteGoal(db, g.id)) },
                      ])
                    }
                  >
                    <GoalCard
                      name={g.name}
                      emoji={g.itemId ? itemEmoji(g.name, g.categoryName) : "🎯"}
                      spentPaise={g.spentPaise}
                      limitPaise={g.limitPaise ?? 0}
                      spentCount={g.count}
                      limitCount={g.limitCount ?? undefined}
                      countLabel={g.count ? `${g.count}×` : undefined}
                    />
                  </Pressable>
                ))}
                {goals.length > 0 && <Text variant="caption">Hold a goal card to remove it.</Text>}
              </View>
            )}
          </Section>
        )}

        <View className="items-start pt-1">
          <Button variant="tertiary" size="md" onPress={() => router.push("/manage-items")}>
            Manage items & categories
          </Button>
        </View>
      </ScrollView>
    </Screen>
  );
}
