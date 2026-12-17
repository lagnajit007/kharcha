import type { ReactNode } from "react";
import type { GestureResponderEvent } from "react-native";
import { ChevronDown } from "@/components/ui/icons";
import { PressableScale } from "@/components/ui/PressableScale";
import { Text, cn } from "@/components/ui/primitives";

export type MonthPillTone = "hero" | "neutral" | "selected";

export function MonthPill({
  label,
  accessibilityLabel,
  onPress,
  tone = "neutral",
  leadingIcon,
  className,
}: {
  label: string;
  accessibilityLabel: string;
  onPress: (event: GestureResponderEvent) => void;
  tone?: MonthPillTone;
  leadingIcon?: ReactNode;
  className?: string;
}) {
  const surface = tone === "hero" ? "bg-white/15" : tone === "selected" ? "bg-lime-soft" : "bg-surface-muted";
  const text = tone === "hero" ? "text-on-hero" : tone === "selected" ? "text-neem" : "text-text";
  const muted = tone === "hero" ? "text-on-hero" : tone === "selected" ? "text-neem" : "text-text-muted";

  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint="Opens the month picker"
      onPress={onPress}
      haptic
      className={cn("min-h-12 flex-row items-center gap-1.5 rounded-full px-3 active:opacity-80", surface, className)}
    >
      {leadingIcon}
      <Text
        variant="label"
        className={cn("shrink", text)}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.75}
      >
        {label}
      </Text>
      <ChevronDown size={16} className={muted} />
    </PressableScale>
  );
}
