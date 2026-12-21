import { Children, type ReactNode } from "react";
import { View, useWindowDimensions } from "react-native";
import { Card, Text, cn } from "@/components/ui/primitives";
import { PressableSpring } from "@/components/ui/PressableSpring";
import { useHideAmounts } from "@/components/ui/hide-amounts";
import {
  ArrowDown,
  ArrowUp,
  Bus,
  ChartColumn,
  ChevronDown,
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
import { formatINR, inrParts } from "@/lib/money";
import { formatSpokenRupees } from "@/lib/split-math";
import { useThemeColors } from "@/components/ui/theme";

type Action = () => void;
export function ItemsHeader({ month, pick }: { month: string; pick: Action }) {
  const colors = useThemeColors();
  const { width, fontScale } = useWindowDimensions();
  const compact = fontScale > 1.5 && width < 400;
  return (
    <PressableSpring
      accessibilityLabel={`Choose month, ${month}`}
      onPress={pick}
      style={{ minHeight: 48, maxWidth: compact ? "46%" : "54%", paddingHorizontal: compact ? 8 : 14, borderColor: colors.itemsBorder }}
      className="flex-row items-center justify-center gap-2 rounded-full border bg-surface"
    >
      <Text variant="label" className="shrink text-neem" numberOfLines={1} adjustsFontSizeToFit>
        {month}
      </Text>
      <ChevronDown size={16} className="text-neem" />
    </PressableSpring>
  );
}

export function GroupedList({ children, inset = 72 }: { children: ReactNode; inset?: number }) {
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
  open,
  fees,
  items,
  tag,
}: {
  summary: Summary;
  prior: string;
  open: Action;
  fees: number;
  items: number;
  tag: Action;
}) {
  const { hidden, toggle } = useHideAmounts();
  const { total, count, previous } = summary;
  const delta = previous ? Math.round((100 * (total - previous)) / previous) : null;
  const parts = inrParts(total);
  const Arrow = delta && delta < 0 ? ArrowDown : ArrowUp;
  const colors = useThemeColors();
  return (
    <Card className="border-transparent bg-hero" style={{ padding: 20 }}>
      <View className="flex-row items-center" style={{ marginTop: -10 }}>
        <PressableSpring
          accessibilityLabel={`View tagged spend, ${count} transactions`}
          onPress={open}
          className="flex-1 justify-center"
          style={{ minHeight: 48 }}
        >
          <Text
            variant="caption"
            className="text-on-hero opacity-70"
          >{`Tagged spend · ${count} ${count === 1 ? "txn" : "txns"}`}</Text>
        </PressableSpring>
        <PressableSpring
          accessibilityLabel={hidden ? "Show amounts" : "Hide amounts"}
          onPress={toggle}
          className="items-center justify-center"
          style={{ width: 48, height: 48, marginRight: -10 }}
        >
          {hidden ? <EyeOff size={20} className="text-on-hero" /> : <Eye size={20} className="text-on-hero" />}
        </PressableSpring>
      </View>
      <View
        accessible
        accessibilityLabel={hidden ? "Amount hidden" : formatSpokenRupees(total)}
        className="flex-row items-start"
      >
        <Text className="font-sans-heavy text-[26px] leading-[32px] text-on-hero">₹</Text>
        <Text variant="hero" className="shrink text-on-hero" adjustsFontSizeToFit numberOfLines={1}>
          {hidden ? "••••" : parts.rupees}
          {!hidden && parts.paise && (
            <Text className="font-sans-semibold text-[26px] text-on-hero">.{parts.paise}</Text>
          )}
        </Text>
      </View>
      {!hidden && delta !== null && (
        <View className="mt-3 flex-row items-center gap-1 self-start rounded-full bg-lime-soft px-3 py-1.5">
          {delta !== 0 && <Arrow size={14} className="text-neem" />}
          <Text
            variant="caption"
            className="font-sans-semibold text-neem"
          >{`${delta > 0 ? "+" : ""}${delta}% vs ${prior}`}</Text>
        </View>
      )}
      <View style={{ height: 1, backgroundColor: colors.onHero, opacity: 0.2, marginTop: 16 }} />
      <PressableSpring
        onPress={tag}
        accessibilityHint="Opens payments to tag"
        style={{ minHeight: 48, marginBottom: -12 }}
        className="justify-center"
      >
        <Text
          variant="caption"
          className="text-on-hero"
        >{`${count} tagged  ·  ${items} ${items === 1 ? "item" : "items"}  ·  ${hidden ? "••••" : formatINR(fees)}\u00a0fees`}</Text>
      </PressableSpring>
    </Card>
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
      <Text variant="body-strong" className="text-neem">
        {amount}
      </Text>
      <Text variant="caption">{sharePct}%</Text>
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
        <Icon size={20} className={tint} />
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
        {goal && (
          <View className="overflow-hidden rounded-full bg-surface-muted" style={{ height: 6 }}>
            <View
              style={{
                height: 6,
                width: `${Math.min(100, pct)}%`,
                backgroundColor: ratio >= 1 ? colors.sindoor : ratio >= 0.8 ? colors.haldi : colors.lime,
              }}
            />
          </View>
        )}
        {stacked && values}
      </View>
      {!stacked && values}
    </PressableSpring>
  );
}
