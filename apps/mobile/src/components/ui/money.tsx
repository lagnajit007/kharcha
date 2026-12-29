import { Text as RNText, View } from "react-native";
import { formatINR, inrParts } from "@/lib/money";
import { useHideAmounts } from "./hide-amounts";
import { cn } from "./primitives";

/** Tabular numbers for every amount (DESIGN.md §3). */
const TABULAR = { fontVariant: ["tabular-nums" as const] };

type Size = "overview" | "hero" | "title" | "row";

const big = {
  hero: {
    number: "font-sans-heavy text-hero",
    symbol: "text-[26px] leading-[30px]",
    paise: "text-[22px] leading-[26px]",
  },
  title: {
    number: "font-sans-heavy text-title",
    symbol: "text-[17px] leading-[20px]",
    paise: "text-[14px] leading-[18px]",
  },
} as const;

/**
 * An amount. Money out is plain text colour with no sign; money in is `credit` with "+" (§2.5).
 * Hero and title sizes draw ₹ at 60% and top-aligned, and paise at 50% only when non-zero.
 * Masks digits as `••••` when persisted hide-amounts privacy mode is active (unless `allowHide={false}`).
 */
export function Money({
  paise,
  size = "row",
  credit,
  className,
  colorClass,
  allowHide = true,
  masked: maskedOverride,
}: {
  paise: number;
  size?: Size;
  credit?: boolean;
  className?: string;
  /** Overrides the colour, e.g. "text-on-hero" on the money card. */
  colorClass?: string;
  allowHide?: boolean;
  masked?: boolean;
}) {
  const { hidden } = useHideAmounts();
  const masked = allowHide && (maskedOverride ?? hidden);
  const color = colorClass ?? (credit ? "text-credit" : "text-text");
  const spoken = masked ? (credit ? "received amount hidden" : "amount hidden") : `${credit ? "received " : ""}${formatINR(paise)}`;
  // Keep the whole overview figure on one baseline, scaling it as a unit.
  if (size === "overview") {
    return (
      <RNText
        style={TABULAR}
        accessibilityLabel={spoken}
        numberOfLines={1}
        adjustsFontSizeToFit
        className={cn("max-w-full text-center font-sans-bold text-hero", color, className)}
      >
        {masked ? "••••" : `${credit ? "+" : ""}${formatINR(paise)}`}
      </RNText>
    );
  }
  if (size === "row") {
    return (
      <RNText
        style={TABULAR}
        accessibilityLabel={spoken}
        className={cn("font-sans-semibold text-body", color, className)}
      >
        {masked ? "₹••••" : `${credit ? "+" : ""}${formatINR(paise)}`}
      </RNText>
    );
  }
  const s = big[size];
  if (masked) {
    return (
      <View accessible accessibilityLabel={spoken} className={cn("flex-row items-start", className)}>
        <RNText style={TABULAR} className={cn("font-sans-heavy", s.symbol, color)}>
          ₹
        </RNText>
        <RNText style={TABULAR} className={cn(s.number, color)}>
          ••••
        </RNText>
      </View>
    );
  }
  const p = inrParts(paise);
  return (
    <View accessible accessibilityLabel={spoken} className={cn("flex-row items-start", className)}>
      <RNText style={TABULAR} className={cn("font-sans-heavy", s.symbol, color)}>
        {credit ? "+" : ""}₹
      </RNText>
      <RNText style={TABULAR} className={cn("shrink", s.number, color)} numberOfLines={1} adjustsFontSizeToFit>
        {p.rupees}
      </RNText>
      {p.paise && (
        <RNText style={TABULAR} className={cn("font-sans-heavy", s.paise, color)}>
          .{p.paise}
        </RNText>
      )}
    </View>
  );
}
