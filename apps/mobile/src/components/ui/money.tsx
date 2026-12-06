import { Text as RNText, View } from "react-native";
import { formatINR, inrParts } from "@/lib/money";
import { formatSpokenRupees } from "@/lib/split-math";
import { cn } from "./primitives";

/** Tabular numbers for every amount (DESIGN.md §3). */
const TABULAR = { fontVariant: ["tabular-nums" as const] };

type Size = "hero" | "title" | "row";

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
 */
export function Money({
  paise,
  size = "row",
  credit,
  className,
  colorClass,
}: {
  paise: number;
  size?: Size;
  credit?: boolean;
  className?: string;
  /** Overrides the colour, e.g. "text-on-hero" on the money card. */
  colorClass?: string;
}) {
  const color = colorClass ?? (credit ? "text-credit" : "text-text");
  const spoken = `${credit ? "received " : ""}${formatSpokenRupees(paise)}`;
  if (size === "row") {
    return (
      <RNText
        style={TABULAR}
        accessibilityLabel={spoken}
        className={cn("font-sans-semibold text-body", color, className)}
      >
        {credit ? "+" : ""}
        {formatINR(paise)}
      </RNText>
    );
  }
  const p = inrParts(paise);
  const s = big[size];
  return (
    <View accessible accessibilityLabel={spoken} className={cn("max-w-full flex-row items-start", className)} style={{ maxWidth: "100%" }}>
      <RNText
        style={[TABULAR, { flexShrink: 1 }]}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.65}
        className={cn("font-sans-heavy", s.symbol, color)}
      >
        {credit ? "+" : ""}₹
      </RNText>
      <RNText
        style={[TABULAR, { flexShrink: 1 }]}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.65}
        className={cn(s.number, color)}
      >
        {p.rupees}
      </RNText>
      {p.paise && (
        <RNText
          style={[TABULAR, { flexShrink: 1 }]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.65}
          className={cn("font-sans-heavy", s.paise, color)}
        >
          .{p.paise}
        </RNText>
      )}
    </View>
  );
}
