import { View } from "react-native";
import { Text, cn } from "@/components/ui/primitives";
import { formatINR } from "@/lib/money";
import type { SplitState } from "@/lib/split";

// The target includes receipt discounts, just like formStatus. Never round individual lines.
export function SplitProgress({ target, status }: { target: number; status: SplitState }) {
  const assigned = target + (status.state === "left" ? -status.diff : status.diff);
  const complete = status.state === "ok";
  const over = status.state === "over";
  const label = complete ? "Adds up to the total" : over ? "Over the total" : "Assigned";
  return (
    <View className="gap-2 py-1">
      <View className="flex-row flex-wrap items-center justify-between gap-1">
        <Text variant="label" className={cn(complete ? "text-credit" : over ? "text-sindoor" : "text-text-muted")}>
          {label}
        </Text>
        <Text variant="label" style={{ fontVariant: ["tabular-nums"] }}>
          {formatINR(assigned)} of {formatINR(target)}
        </Text>
      </View>
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel="Split allocation"
        accessibilityValue={{
          min: 0,
          max: target,
          now: Math.min(target, assigned),
          text: `${formatINR(assigned)} of ${formatINR(target)}`,
        }}
        className="h-1.5 overflow-hidden rounded-full bg-surface-muted"
      >
        <View
          className={cn("h-full rounded-full", over ? "bg-sindoor" : complete ? "bg-credit" : "bg-neem")}
          style={{ width: `${Math.min(100, (assigned / target) * 100)}%` }}
        />
      </View>
    </View>
  );
}
