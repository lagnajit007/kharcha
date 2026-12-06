import { Pressable, View } from "react-native";
import * as Haptics from "expo-haptics";
import { formatINR } from "@/lib/money";
import { homeComparison } from "@/lib/home-comparison";
import { Money } from "@/components/ui/money";
import { Text } from "@/components/ui/primitives";

/**
 * The Home money card (DESIGN.md §5.1): the only dark block on the screen. Month total in hero
 * type, a plain comparison sentence, and a small refund caption where relevant.
 */
export function MoneyCard({
  monthLabel,
  thisMonthPaise,
  lastMonthPaise,
  lastMonthLabel,
  refundPaise = 0,
  hasHistoryBeforePrevious = false,
  refundsExceedSpend = false,
  onPress,
  currentMonth = false,
}: {
  monthLabel: string;
  thisMonthPaise: number;
  lastMonthPaise: number;
  lastMonthLabel: string;
  refundPaise?: number;
  hasHistoryBeforePrevious?: boolean;
  refundsExceedSpend?: boolean;
  onPress?: () => void;
  currentMonth?: boolean;
}) {
  const vs = homeComparison(thisMonthPaise, lastMonthPaise, hasHistoryBeforePrevious, currentMonth, lastMonthLabel);
  const periodLabel = `Spent in ${monthLabel}${currentMonth ? " so far" : ""}`;

  const cardBody = (
    <View className="gap-3.5 rounded-card bg-hero p-5">
      <Text variant="label" className="text-on-hero/75">
        {periodLabel}
      </Text>
      <Money paise={thisMonthPaise} size="hero" colorClass="text-on-hero" />
      {vs && <Text variant="body" className="text-on-hero">{vs}</Text>}
      {refundPaise > 0 && <Text variant="caption" className="text-on-hero">Includes {formatINR(refundPaise)} in refunds</Text>}
      {refundsExceedSpend && <Text variant="caption" className="text-on-hero">Refunds exceed spending</Text>}
    </View>
  );

  if (!onPress) {
    return (
      <View
        accessible
      accessibilityLabel={`${periodLabel}: ${formatINR(thisMonthPaise)}.${vs ? ` ${vs}.` : ""}${refundPaise > 0 ? ` Includes ${formatINR(refundPaise)} in refunds.` : ""}${refundsExceedSpend ? " Refunds exceed spending." : ""}`}
      >
        {cardBody}
      </View>
    );
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${periodLabel}: ${formatINR(thisMonthPaise)}.${vs ? ` ${vs}.` : ""} Open payments for this period`}
      onPress={() => {
        Haptics.selectionAsync().catch(() => {});
        onPress();
      }}
      className="active:opacity-95"
    >
      {cardBody}
    </Pressable>
  );
}
