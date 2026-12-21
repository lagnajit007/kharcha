import { View } from "react-native";
import { Text, cn } from "@/components/ui/primitives";
import { formatINR } from "@/lib/money";
import { useHideAmounts } from "@/components/ui/hide-amounts";
import type { SplitState } from "@/lib/split";

// The target includes receipt discounts, just like formStatus. Never round individual lines.
export function SplitProgress({ target, status }: { target: number; status: SplitState }) {
  const assigned = target + (status.state === "left" ? -status.diff : status.diff);
  const complete = status.state === "ok";
  const over = status.state === "over";
  const { hidden } = useHideAmounts();
  const label = complete
    ? hidden
      ? "Adds up to the total"
      : "Left to assign ₹0"
    : hidden
      ? over
        ? "Over the total"
        : "Amount left to assign"
      : over
        ? `Over by ${formatINR(status.diff)}`
        : `Left to assign ${formatINR(status.diff)}`;
  const summary = hidden ? "Amounts hidden" : `${formatINR(assigned)} of ${formatINR(target)}`;
  const filled = target > 0 ? Math.min(100, Math.max(0, (assigned / target) * 100)) : 0;
  return (
    <View className="gap-2 py-1">
      <View className="flex-row flex-wrap items-center justify-between gap-1">
        <Text
          accessibilityLiveRegion="polite"
          variant="label"
          className={cn(complete ? "text-credit" : over ? "text-sindoor" : "text-text-muted")}
        >
          {label}
        </Text>
        {!hidden && <Text variant="label">{summary}</Text>}
      </View>
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel="Split allocation"
        accessibilityValue={
          hidden
            ? { text: label }
            : {
                min: 0,
                max: target,
                now: Math.min(target, assigned),
                text: `${label}, ${summary}`,
              }
        }
        className="h-1.5 overflow-hidden rounded-full bg-surface-muted"
      >
        <View
          className={cn("h-full rounded-full", over ? "bg-sindoor" : complete ? "bg-credit" : "bg-neem")}
          style={{ width: `${filled}%` }}
        />
      </View>
    </View>
  );
}
