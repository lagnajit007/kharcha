import { View } from "react-native";
import { formatINR } from "@/lib/money";
import { Money } from "@/components/ui/money";
import { Text } from "@/components/ui/primitives";

/**
 * The Home money card (DESIGN.md §5.1): the only dark block on the screen. Month total in hero
 * type, a lime "vs last month" pill, and a thin lime line showing this month against last month.
 */
export function MoneyCard({
  monthLabel,
  thisMonthPaise,
  lastMonthPaise,
  lastMonthLabel,
}: {
  monthLabel: string;
  thisMonthPaise: number;
  lastMonthPaise: number;
  lastMonthLabel: string;
}) {
  const diff = thisMonthPaise - lastMonthPaise;
  const vs =
    lastMonthPaise === 0
      ? `Nothing in ${lastMonthLabel}`
      : diff === 0
        ? `Same as ${lastMonthLabel}`
        : `${formatINR(Math.abs(diff))} ${diff > 0 ? "more" : "less"} than ${lastMonthLabel}`;
  const progress = lastMonthPaise > 0 ? Math.min(thisMonthPaise / lastMonthPaise, 1) : thisMonthPaise > 0 ? 1 : 0;
  return (
    <View
      accessible
      accessibilityLabel={`Spent in ${monthLabel}: ${formatINR(thisMonthPaise)}. ${vs}`}
      className="gap-3.5 rounded-card bg-hero p-5"
    >
      <Text variant="label" className="text-on-hero/75">
        Spent in {monthLabel}
      </Text>
      <Money paise={thisMonthPaise} size="hero" colorClass="text-on-hero" />
      <View className="self-start rounded-full bg-lime px-3 py-1">
        <Text variant="label" className="text-on-lime">
          {vs}
        </Text>
      </View>
      <View className="h-1.5 overflow-hidden rounded-full bg-on-hero/15">
        <View className="h-full rounded-full bg-lime" style={{ width: `${Math.round(progress * 100)}%` }} />
      </View>
    </View>
  );
}
