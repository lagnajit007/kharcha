import { Children, useState, type ReactNode } from "react";
import { Pressable, View, useWindowDimensions } from "react-native";
import { Card, MonthPill, Text, cn } from "@/components/ui/primitives";
import { Money } from "@/components/ui/money";
import { PressableSpring } from "@/components/ui/PressableSpring";
import { useHideAmounts } from "@/components/ui/hide-amounts";
import {
  Bus,
  ChartColumn,
  ChevronRight,
  Coffee,
  Eye,
  EyeOff,
  ReceiptText,
  ShoppingBag,
  ShoppingBasket,
  Smartphone,
  Store,
  Tag,
  Target,
} from "@/components/ui/icons";
import { formatINR } from "@/lib/money";
import { formatSpokenRupees } from "@/lib/split-math";
import { useThemeColors } from "@/components/ui/theme";

type Action = () => void;
export function ItemsHeader({ month, pick }: { month: string; pick: Action }) {
  return <MonthPill label={month} onPress={pick} />;
}

export function GroupedList({ children, inset = 0 }: { children: ReactNode; inset?: number }) {
  const colors = useThemeColors();
  return (
    <View>
      {Children.toArray(children).map((child, i) => (
        <View key={typeof child === "object" && child && "key" in child ? child.key : i}>
          {i > 0 && <View style={{ height: 1, marginLeft: inset, backgroundColor: colors.itemsBorder }} />}
          <View style={{ minHeight: 64, justifyContent: "center" }}>{child}</View>
        </View>
      ))}
    </View>
  );
}
type Summary = { total: number; count: number; previous: number };
export function TaggedSpend({
  summary,
  prior,
  coverage,
  open,
  fees,
  items,
}: {
  summary: Summary;
  prior: string;
  coverage?: number;
  open: Action;
  fees: number;
  items: number;
  tag?: Action;
}) {
  const { hidden, toggle } = useHideAmounts();
  const { total, count, previous } = summary;
  const delta = previous ? Math.round((100 * (total - previous)) / previous) : null;
  const [expanded, setExpanded] = useState(false);
  return (
    <View className="items-center pb-2">
      <View className="w-full flex-row items-center">
        <View className="w-12" />
        <PressableSpring
          accessibilityLabel={`View tagged spend, ${count} transactions`}
          onPress={open}
          className="min-h-12 flex-1 flex-row items-center justify-center gap-1"
        >
          <Text variant="label" className="shrink text-center text-text-muted">
            {`Tagged spend · ${count} ${count === 1 ? "txn" : "txns"}`}
          </Text>
          <ChevronRight size={16} className="text-text-muted" />
        </PressableSpring>
        <PressableSpring
          accessibilityLabel={hidden ? "Show amounts" : "Hide amounts"}
          onPress={toggle}
          className="size-12 items-center justify-center rounded-full bg-surface"
        >
          {hidden ? <EyeOff size={20} className="text-text" /> : <Eye size={20} className="text-text" />}
        </PressableSpring>
      </View>
      <Money paise={total} size="overview" />
      {!hidden && (coverage !== undefined || delta !== null) && (
        <Text variant="label" className="mt-2 text-text-muted">
          {coverage !== undefined ? `${coverage}% of spending tagged` : `${(delta ?? 0) > 0 ? "+" : ""}${delta}% vs ${prior}`}
        </Text>
      )}
      <Pressable accessibilityRole="button" accessibilityState={{expanded}} onPress={() => setExpanded(!expanded)}
        className="min-h-12 justify-center px-4 active:opacity-60">
        <Text variant="label" className="text-neem">{expanded ? "Hide details" : "View details"}</Text>
      </Pressable>
      {expanded && coverage !== undefined && !hidden && delta !== null && <Text variant="caption">{`${delta > 0 ? "+" : ""}${delta}% vs ${prior}`}</Text>}
      {expanded && <Text variant="label" className="text-center text-text-muted">
        {`${items} ${items === 1 ? "item" : "items"} · ${hidden ? "••••" : formatINR(fees)} fees`}
      </Text>}
    </View>
  );
}

export function RecapGroup({
  month,
  recap,
  tag,
  remaining,
  fees,
}: {
  month: string;
  recap?: Action;
  tag: Action;
  remaining: number;
  fees: number;
}) {
  const { hidden } = useHideAmounts();
  const {fontScale}=useWindowDimensions();
  const colors = useThemeColors();
  if (!recap && !remaining) return null;
  return (
    <Card className="overflow-hidden p-0" style={{ borderColor: colors.itemsBorder }}>
      <GroupedList inset={0}>
        {recap && (
          <PressableSpring
            onPress={recap}
            accessibilityLabel={`Monthly recap, ${month} summary ready`}
            className="flex-row items-center"
            style={{ minHeight: 72, paddingHorizontal: 16, paddingVertical: 10, gap: 12 }}
          >
            <View
              className="items-center justify-center bg-lime-soft"
              style={{ width: 44, height: 44, borderRadius: 14 }}
            >
              <ChartColumn size={20} className="text-neem" />
            </View>
            <View className="flex-1 gap-1">
              <Text variant="body-strong">Monthly recap</Text>
              <Text variant="caption">{month} summary ready</Text>
            </View>
            <ChevronRight size={18} className="text-text-muted" />
          </PressableSpring>
        )}
        {remaining > 0 && (
          <PressableSpring
            accessibilityLabel={`Tag ${remaining} more`}
            accessibilityHint={`${remaining} payments to tag, opens To tag`}
            onPress={tag}
            className="flex-row flex-wrap items-center justify-between gap-2 bg-haldi-soft"
            style={{ minHeight: 72, paddingHorizontal: 16, paddingVertical: 10 }}
          >
            <View className="gap-1" style={{ flexGrow: 1, flexBasis: fontScale > 1.3 ? "100%" : 164 }}>
              <Text variant="body-strong">
                {remaining} {remaining === 1 ? "payment" : "payments"} to tag
              </Text>
              <Text variant="caption">
                {hidden ? "Delivery and handling fees hidden" : `${formatINR(fees)} in delivery and handling fees`}
              </Text>
            </View>
            <Text variant="label" className="text-neem">
              Tag {remaining} more
            </Text>
          </PressableSpring>
        )}
      </GroupedList>
    </Card>
  );
}
const tiles = {
  "bg-cat-food": [Coffee, "text-cat-food"],
  "bg-cat-groceries": [ShoppingBasket, "text-cat-groceries"],
  "bg-cat-travel": [Bus, "text-cat-travel"],
  "bg-cat-shopping": [ShoppingBag, "text-cat-shopping"],
  "bg-cat-habits": [Target, "text-cat-habits"],
  "bg-cat-bills": [ReceiptText, "text-cat-bills"],
  "bg-cat-other": [Tag, "text-cat-other"],
  shop: [Store, "text-neem"],
  app: [Smartphone, "text-neem"],
} as const;

export type BreakdownRow = {
  key: string | number;
  label: string;
  emoji?: string;
  fill: string;
  totalPaise: number;
  countLabel: string;
  sharePct: number;
  onPress: Action;
  goal?: { spent: number; limit: number; byCount: boolean };
};

export function BreakdownLine({ row }: { row: BreakdownRow }) {
  const { hidden } = useHideAmounts();
  const { width, fontScale } = useWindowDimensions();
  const colors = useThemeColors();
  const [Icon, tint] = tiles[row.fill as keyof typeof tiles] ?? tiles["bg-cat-other"];
  const { label, goal, totalPaise, sharePct } = row;
  const money = (value: number) => (hidden ? "••••" : formatINR(value));
  const amount = money(totalPaise);
  const stacked = fontScale > 1.2 || amount.length > 10 || (width < 380 && amount.length > 7);
  const ratio = goal ? goal.spent / goal.limit : 0;
  const pct = Math.round(ratio * 100);
  const detail = goal
    ? goal.byCount
      ? `${goal.spent} of ${goal.limit} times`
      : `${money(goal.spent)} of ${money(goal.limit)} cap`
    : row.countLabel;
  const values = (
    <View className={stacked ? "flex-row flex-wrap items-center gap-2" : "items-end gap-1"}>
      <Text variant="body-strong" className="text-text" style={{ fontVariant: ["tabular-nums"] }}>
        {amount}
      </Text>
      <Text variant="caption" style={{ fontVariant: ["tabular-nums"] }}>
        {sharePct}%
      </Text>
    </View>
  );
  return (
    <PressableSpring
      accessibilityLabel={[
        label,
        hidden ? "amount hidden" : formatSpokenRupees(totalPaise),
        goal ? `${pct} percent of monthly cap` : detail,
        `${sharePct} percent share`,
      ].join(", ")}
      accessibilityHint="Double-tap to open"
      onPress={row.onPress}
      style={{ minHeight: 72, paddingHorizontal: 16, paddingVertical: 8, gap: 12 }}
      className="flex-row items-center"
    >
      <View style={{ width: 44, height: 44, borderRadius: 14 }} className="items-center justify-center overflow-hidden">
        <View
          className={cn("absolute inset-0", row.fill.startsWith("bg-") ? row.fill : "bg-neem")}
          style={{ opacity: 0.18 }}
        />
        {row.emoji ? (
          <Text style={{ fontSize: 20 }} maxFontSizeMultiplier={1.2}>
            {row.emoji}
          </Text>
        ) : (
          <Icon size={20} className={tint} />
        )}
      </View>
      <View className="flex-1 gap-1">
        <View className="flex-row flex-wrap items-center gap-x-1.5 gap-y-1">
          <Text variant="body" className="shrink">
            {label}
          </Text>
          {goal && (
            <View className="rounded-full bg-haldi-soft px-2 py-0.5">
              <Text variant="caption" className="text-neem">
                {pct}% limit
              </Text>
            </View>
          )}
        </View>
        <Text variant="caption">{detail}</Text>
        {goal ? (
          <View className="overflow-hidden rounded-full bg-surface-muted" style={{ height: 6 }}>
            <View
              style={{
                height: 6,
                width: `${Math.min(100, pct)}%`,
                backgroundColor: ratio >= 1 ? colors.sindoor : ratio >= 0.8 ? colors.haldi : colors.lime,
              }}
            />
          </View>
        ) : (
          <View className="overflow-hidden rounded-full bg-surface-muted" style={{ height: 6 }}>
            <View
              className={cn("rounded-full", row.fill.startsWith("bg-") ? row.fill : "bg-neem")}
              style={{ height: 6, width: `${Math.min(100, Math.max(2, sharePct))}%` }}
            />
          </View>
        )}
        {stacked && values}
      </View>
      {!stacked && values}
    </PressableSpring>
  );
}
