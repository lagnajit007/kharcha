import { View } from "react-native";
import Animated, { FadeIn, FadeOut, LinearTransition } from "react-native-reanimated";
import ReanimatedSwipeable from "react-native-gesture-handler/ReanimatedSwipeable";
import * as Haptics from "expo-haptics";
import type { PaymentRow } from "@/db/repo";
import { itemEmoji } from "@/lib/starter";
import { MOTION, useMotionEnabled } from "@/components/ui/motion";
import { CircleCheck } from "@/components/ui/icons";
import { Divider, Text, TextButton, Chip } from "@/components/ui/primitives";
import { TransactionRow } from "./transaction-row";

export type QuickTag = { itemId: number; name: string; category: string | null } | null;

/**
 * Home's To-tag card (DESIGN.md §6, UX-PRINCIPLES §7): haldi-soft, "4 payments to tag", the next 3.
 * Swipe right to accept its top suggestion, swipe left to skip, or tap for "What was it?".
 * Collapses to a single calm "Nothing to tag" row when caught up.
 */
export function InboxCard({
  total,
  rows,
  topSuggestion,
  onOpen,
  onAccept,
  onSkip,
  onReviewAll,
  showWhenEmpty = false,
  showHint = true,
}: {
  total: number;
  rows: PaymentRow[];
  topSuggestion: (paymentId: number) => QuickTag;
  onOpen: (p: PaymentRow) => void;
  onAccept: (p: PaymentRow, tag: NonNullable<QuickTag>) => void;
  onSkip?: (p: PaymentRow) => void;
  onReviewAll?: () => void;
  showWhenEmpty?: boolean;
  showHint?: boolean;
}) {
  const motion = useMotionEnabled();
  if (!total) {
    if (!showWhenEmpty) return null;
    return (
      <Animated.View
        entering={motion ? FadeIn.duration(180) : undefined}
        accessible
        accessibilityLabel="Nothing to tag"
        className="flex-row items-center justify-between gap-2.5 rounded-card border border-border bg-surface px-4 py-3.5"
      >
        <View className="flex-row items-center gap-2.5">
          <View className="h-8 w-8 shrink-0 items-center justify-center rounded-full bg-lime-soft">
            <CircleCheck size={18} className="text-neem" />
          </View>
          <Text variant="body-strong">Nothing to tag</Text>
        </View>
        <Text variant="caption" className="text-text-muted">
          All caught up
        </Text>
      </Animated.View>
    );
  }
  return (
    <View className="gap-2">
      <View className="flex-row flex-wrap items-center justify-between gap-2 px-1">
        <View className="flex-row items-center gap-2">
          <Text variant="heading" className="shrink">
            {total} to tag
          </Text>
          <View className="rounded-full bg-haldi-soft px-2 py-0.5">
            <Text variant="caption" className="text-neem">
              Needs review
            </Text>
          </View>
        </View>
        {onReviewAll && (
          <TextButton chevron onPress={onReviewAll}>
            All
          </TextButton>
        )}
      </View>
      <View className="overflow-hidden rounded-card border border-border bg-surface">
        {showHint && (
          <Text variant="caption" className="px-4 pb-1 pt-3 text-text-muted">
            {onSkip
              ? "Swipe right to tag, left to skip, or tap to choose."
              : "Swipe right to accept the suggestion, or tap to choose."}
          </Text>
        )}
        {rows.map((p, idx) => {
          const top = topSuggestion(p.id);
          return (
            <Animated.View
              key={p.id}
              layout={motion ? LinearTransition.duration(MOTION.dismissMs) : undefined}
              exiting={motion ? FadeOut.duration(MOTION.dismissMs) : undefined}
            >
              {idx > 0 && <Divider className="ml-16 mr-4" />}
              <ReanimatedSwipeable
                enabled={!!top || !!onSkip}
                friction={1.5}
                leftThreshold={72}
                rightThreshold={72}
                overshootLeft={false}
                overshootRight={false}
                onSwipeableOpen={(direction) => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
                  if (direction === "right" && top) onAccept(p, top);
                  else if (direction === "left" && onSkip) onSkip(p);
                }}
                renderLeftActions={
                  top
                    ? () => (
                        <View className="my-0.5 justify-center rounded-tile bg-lime px-4">
                          <Text variant="label" className="text-on-lime">
                            {`${itemEmoji(top.name, top.category)} ${top.name}`}
                          </Text>
                        </View>
                      )
                    : undefined
                }
                renderRightActions={
                  onSkip
                    ? () => (
                        <View className="my-0.5 justify-center rounded-tile bg-surface-muted px-4">
                          <Text variant="label" className="text-text-muted">
                            Skip
                          </Text>
                        </View>
                      )
                    : undefined
                }
              >
                <View className="flex-row items-center gap-2 bg-surface pr-3">
                  <View className="min-w-0 flex-1">
                    <TransactionRow payment={p} onPress={onOpen} />
                  </View>
                  {top ? (
                    <Chip
                      label={top.name}
                      emoji={itemEmoji(top.name, top.category)}
                      suggested
                      accessibilityHint={`Tags payment as ${top.name} in one tap`}
                      onPress={() => {
                        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)?.catch?.(() => {});
                        onAccept(p, top);
                      }}
                    />
                  ) : null}
                </View>
              </ReanimatedSwipeable>
            </Animated.View>
          );
        })}
      </View>
    </View>
  );
}
