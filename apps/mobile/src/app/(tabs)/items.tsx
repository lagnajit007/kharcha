import {useDockPadding} from "@/components/navigation/dock";
import { useState } from "react";
import { Alert, Pressable, ScrollView, TextInput, View } from "react-native";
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
  upsertGoal,
} from "@/db/repo";
import { formatINRCompact, parseRupees } from "@/lib/money";
import { BETA_FEATURES } from "@/lib/features";
import { monthName } from "@/lib/days";
import { appLabel, categoryColour, itemEmoji } from "@/lib/starter";
import { useNow } from "@/hooks/use-now";
import { ChevronRight, Lock, SlidersHorizontal } from "@/components/ui/icons";
import {
  Button,
  Card,
  Chip,
  Divider,
  Empty,
  MonthPill,
  Section,
  SegmentedControl,
  Text,
  TextButton,
  cn,
  inputClass,
} from "@/components/ui/primitives";
import { RowLink } from "@/components/ui/RowLink";
import { useThemeColors } from "@/components/ui/theme";
import { Screen } from "@/components/ui/screen";
import { SCREEN_COPY } from "@/i18n/strings";
import { GoalCard } from "@/components/kharcha/goal-card";
import { Illustration, IllustrationView } from "@/components/kharcha/illustrations";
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

type BarRow = {
  key: string | number;
  emoji: string;
  label: string;
  totalPaise: number;
  countLabel: string;
  sharePct: number;
  fill: string;
  onPress: () => void;
};

function countTimesLabel(n: number): string {
  return n === 1 ? "1 time" : `${n} times`;
}

/**
 * Items (§2.3): top-right month pill, 5-segment Unlock card, segmented Items | Categories,
 * ranked bar list with emoji tile, % share, max 5 + See all, Manage row inside card, and locked preview.
 */
export default function Items() {
  const { mutate } = useDb();
  const now = useNow();
  const colors = useThemeColors();
  const paddingBottom=useDockPadding(); const { monthOffset, isSwitchingMonth, openMonthPicker } = useMonthPeriod();
  const [tab, setTab] = useState<Tab>("item");
  const [showAllRows, setShowAllRows] = useState(false);
  const [addingGoal, setAddingGoal] = useState(false);
  const [goalType, setGoalType] = useState<"item" | "category">("item");
  const [pickedId, setPickedId] = useState<number | null>(null);
  const [limitRupees, setLimitRupees] = useState("");
  const [goalError, setGoalError] = useState<string>();

  const tagged = useQuery(countTaggedPayments);
  const paymentCount = useQuery(countPayments);
  const data = useQuery((db) => itemBreakdowns(db, monthOffset, now), [monthOffset, now]);
  const goals = useQuery((db) => listGoalsWithProgress(db, now), [now]);
  const allItems = useQuery((db) => listItems(db, { includeArchived: false }));
  const allCategories = useQuery(listCategories);

  const left = Math.max(TAGGED_NEEDED - tagged, 0);
  const denominator = Math.max(data.totalSpendPaise, 1);

  const rows: BarRow[] =
    tab === "item"
      ? data.byItem.map((i) => ({
          key: i.id,
          emoji: itemEmoji(i.name, i.categoryName),
          label: i.name,
          totalPaise: i.totalPaise,
          countLabel: countTimesLabel(i.qty > i.count ? i.qty : i.count),
          sharePct: Math.max(1, Math.round((i.totalPaise / denominator) * 100)),
          fill: categoryColour(i.categoryName),
          onPress: () => router.push({ pathname: "/item/[id]", params: { id: String(i.id) } }),
        }))
      : tab === "category"
        ? data.byCategory.map((c) => ({
            key: c.id,
            emoji: "•",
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
              emoji: "🏪",
              label: s.name,
              totalPaise: s.totalPaise,
              countLabel: countTimesLabel(s.count),
              sharePct: Math.max(1, Math.round((s.totalPaise / denominator) * 100)),
              fill: "bg-neem",
              onPress: () => router.navigate({ pathname: "/payments", params: { shopId: String(s.id) } }),
            }))
          : data.byApp.map((a) => ({
              key: a.app,
              emoji: "₹",
              label: appLabel(a.app),
              totalPaise: a.totalPaise,
              countLabel: countTimesLabel(a.count),
              sharePct: Math.max(1, Math.round((a.totalPaise / denominator) * 100)),
              fill: "bg-neem",
              onPress: () => router.navigate({ pathname: "/payments", params: { upiApp: a.app } }),
            }));

  const max = Math.max(...rows.map((r) => r.totalPaise), 1);
  const visibleRows = showAllRows ? rows : rows.slice(0, MAX_VISIBLE_ROWS);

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

  const monthPill = <MonthPill label={monthName(now, monthOffset)} onPress={openMonthPicker} />;

  const recap=BETA_FEATURES.monthlyRecap?<RowLink label="Monthly recap" onPress={()=>router.push("/recap")}/>:null;
  if (paymentCount === 0) {
    return (
      <Screen title={SCREEN_COPY.items.title} headerRight={monthPill} bottomInset={false}>
        <ScrollView contentContainerStyle={{paddingBottom,flexGrow:1}}><Empty
          layout="centered"
          illustration="emptyItemsStack"
          title={SCREEN_COPY.items.emptyTitle}
          body={SCREEN_COPY.items.emptyBody}
        />{recap}</ScrollView>
      </Screen>
    );
  }

  return (
    <Screen title={SCREEN_COPY.items.title} headerRight={monthPill} bottomInset={false}>
      <ScrollView
        style={{ opacity: isSwitchingMonth ? 0.6 : 1 }}
        contentContainerStyle={{paddingBottom}} contentContainerClassName="gap-3 px-5"
        showsVerticalScrollIndicator={false}
      >
        {left > 0 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${tagged} of ${TAGGED_NEEDED} tagged. Tap to open payments to tag`}
            onPress={() => router.navigate({ pathname: "/payments", params: { status: "untagged" } })}
            className="gap-3 rounded-card border border-border bg-surface p-4 active:bg-surface-muted/60"
          >
            <View className="flex-row items-center gap-1.5" accessibilityLabel={`${tagged} of ${TAGGED_NEEDED} tagged`}>
              {Array.from({ length: TAGGED_NEEDED }, (_, idx) => (
                <View
                  key={idx}
                  className={cn("h-2 flex-1 rounded-full", idx < tagged ? "bg-lime" : "bg-surface-muted")}
                />
              ))}
            </View>
            <View className="flex-row items-center justify-between gap-2">
              <View className="flex-1 gap-0.5">
                <Text variant="body-strong">{`${tagged} of ${TAGGED_NEEDED} tagged`}</Text>
                <Text variant="caption">{`Tag ${left} more to see trends`}</Text>
              </View>
              <ChevronRight size={18} className="shrink-0 text-text-muted" />
            </View>
          </Pressable>
        ) : null}

        <SegmentedControl
          value={tab}
          onChange={(next) => {
            setShowAllRows(false);
            setTab(next);
          }}
          options={TABS}
        />

        <Card className="gap-2">
          <View className="flex-row items-center justify-between gap-2 pb-1">
            <Text variant="heading">{monthName(now, monthOffset)}</Text>
            <Text variant="heading" style={{ fontVariant: ["tabular-nums"] }}>
              {formatINRCompact(data.totalSpendPaise)}
            </Text>
          </View>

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
            <View>
              {visibleRows.map((r, i) => (
                <View key={r.key}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${r.label}, ${r.countLabel}, ${formatINRCompact(r.totalPaise)}, ${r.sharePct}%`}
                    onPress={r.onPress}
                    className="min-h-14 flex-row items-center gap-3 py-2.5 active:bg-surface-muted"
                  >
                    <View className="h-10 w-10 shrink-0 items-center justify-center rounded-tile bg-surface-muted">
                      {r.emoji === "•" ? (
                        <View className={cn("h-3 w-3 rounded-full", r.fill)} />
                      ) : (
                        <Text className="text-body">{r.emoji}</Text>
                      )}
                    </View>
                    <View className="min-w-0 flex-1 gap-1.5">
                      <View className="flex-row items-baseline justify-between gap-2">
                        <Text variant="body-strong" className="flex-1" numberOfLines={1}>
                          {r.label}
                        </Text>
                        <Text variant="caption">{r.countLabel}</Text>
                        <Text variant="body-strong" style={{ fontVariant: ["tabular-nums"] }}>
                          {formatINRCompact(r.totalPaise)}
                        </Text>
                      </View>
                      <View className="flex-row items-center gap-2">
                        <View className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-muted">
                          <View
                            className={cn("h-full rounded-full", r.fill)}
                            style={{ width: `${Math.max((r.totalPaise / max) * 100, 3)}%` }}
                          />
                        </View>
                        <Text
                          variant="caption"
                          numberOfLines={1}
                          className="min-w-[44px] shrink-0 text-right"
                          style={{ fontVariant: ["tabular-nums"] }}
                        >
                          {`${r.sharePct}%`}
                        </Text>
                      </View>
                    </View>
                    <ChevronRight size={16} className="shrink-0 text-text-muted" />
                  </Pressable>
                  {i < visibleRows.length - 1 && <Divider />}
                </View>
              ))}
              {rows.length > MAX_VISIBLE_ROWS ? (
                <TextButton onPress={() => setShowAllRows((v) => !v)} className="self-start">
                  {showAllRows ? "Show less" : "See all"}
                </TextButton>
              ) : null}
            </View>
          )}

          <Divider />
          {data.deliveryHandlingPaise > 0 ? (
            <>
              <View className="flex-row items-center justify-between gap-2 py-2">
                <Text variant="caption" className="flex-1">
                  {`${formatINRCompact(data.deliveryHandlingPaise)} on delivery and handling ${monthOffset === 0 ? "this month" : `in ${monthName(now, monthOffset)}`}`}
                </Text>
              </View>
              <Divider />
            </>
          ) : null}
          <RowLink
            icon={<SlidersHorizontal size={18} className="text-text-muted" />}
            label="Manage items & categories"
            className="min-h-[52px] px-0 py-2"
            onPress={() => router.push("/manage-items")}
          />
        </Card>

        {left > 0 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Trends preview locked. Tap to open payments to tag"
            onPress={() => router.navigate({ pathname: "/payments", params: { status: "untagged" } })}
            className="items-center gap-3 rounded-card border border-border bg-surface p-4 active:bg-surface-muted/60"
          >
            <View className="w-full flex-row items-center justify-between gap-2">
              <Text variant="heading" className="text-text-muted">
                Trends preview
              </Text>
              <Lock size={16} className="text-text-muted" />
            </View>
            <Illustration name="itemsLocked" size={112} />
            <View className="w-full gap-2.5 opacity-60" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <View className="h-3 w-11/12 rounded-full bg-surface-muted" />
              <View className="h-3 w-8/12 rounded-full bg-surface-muted" />
              <View className="h-3 w-5/12 rounded-full bg-surface-muted" />
            </View>
            <View className="flex-row items-center gap-1">
              <Text variant="caption" className="text-center">
                Tag 5 payments to see item and category breakdowns.
              </Text>
              <ChevronRight size={14} className="shrink-0 text-text-muted" />
            </View>
          </Pressable>
        ) : null}

        {recap}
        {BETA_FEATURES.goals && left === 0 && (
          <Section
            title="Habit goals"
            action={
              <TextButton
                onPress={() => {
                  setAddingGoal((v) => !v);
                  setGoalError(undefined);
                }}
              >
                {addingGoal ? "Cancel" : "+ Set goal"}
              </TextButton>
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
                      countLabel={g.count ? countTimesLabel(g.count) : undefined}
                    />
                  </Pressable>
                ))}
                {goals.length > 0 && <Text variant="caption">Hold a goal card to remove it.</Text>}
              </View>
            )}
          </Section>
        )}
      </ScrollView>
    </Screen>
  );
}
