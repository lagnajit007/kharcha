import { View } from "react-native";
import { formatINR } from "@/lib/money";
import { Money } from "@/components/ui/money";
import { Card, Text, cn } from "@/components/ui/primitives";

/**
 * Habit / goal card (DESIGN.md §6, UX-PRINCIPLES §7). Neutral copy, and the state is in the words
 * as well as the colour: lime below 80%, haldi from 80%, sindoor at 100% or more.
 * Goals arrive in Phase E; the card is ready for them.
 */
export function GoalCard({
  name,
  emoji,
  spentPaise,
  limitPaise,
  countLabel,
}: {
  name: string;
  emoji: string;
  spentPaise: number;
  limitPaise: number;
  countLabel?: string;
}) {
  const ratio = limitPaise > 0 ? spentPaise / limitPaise : 0;
  const fill = ratio >= 1 ? "bg-sindoor" : ratio >= 0.8 ? "bg-haldi" : "bg-lime";
  const state = ratio >= 1 ? "Over the limit" : ratio >= 0.8 ? "Close to the limit" : "Within the limit";
  return (
    <Card className="gap-3">
      <Text variant="body-strong">
        {emoji} {name}
      </Text>
      <Money paise={spentPaise} size="title" />
      <Text variant="caption">
        {countLabel ? `${countLabel} · ` : ""}
        {formatINR(spentPaise)} of {formatINR(limitPaise)} · {state}
      </Text>
      <View className="h-1.5 overflow-hidden rounded-full bg-surface-muted">
        <View className={cn("h-full rounded-full", fill)} style={{ width: `${Math.min(ratio, 1) * 100}%` }} />
      </View>
    </Card>
  );
}
