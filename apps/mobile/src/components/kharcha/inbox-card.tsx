import { View } from "react-native";
import ReanimatedSwipeable from "react-native-gesture-handler/ReanimatedSwipeable";
import type { PaymentRow } from "@/db/repo";
import { itemEmoji } from "@/lib/starter";
import { Button, Text } from "@/components/ui/primitives";
import { TransactionRow } from "./transaction-row";

export type QuickTag = { itemId: number; name: string; category: string | null } | null;

/**
 * Home's To-tag card (DESIGN.md §6, UX-PRINCIPLES §7): haldi-soft, "4 payments to tag", the next 3.
 * Swipe right to accept its top suggestion, swipe left to skip, or tap for "What was it?".
 */
export function InboxCard({
  total,
  rows,
  topSuggestion,
  onOpen,
  onAccept,
  onSkip,
  onReviewAll,
}: {
  total: number;
  rows: PaymentRow[];
  topSuggestion: (paymentId: number) => QuickTag;
  onOpen: (p: PaymentRow) => void;
  onAccept: (p: PaymentRow, tag: NonNullable<QuickTag>) => void;
  onSkip?: (p: PaymentRow) => void;
  onReviewAll?: () => void;
}) {
  if (!total) return null;
  return (
    <View className="gap-2.5 rounded-card bg-haldi-soft p-4">
      <View className="flex-row items-center justify-between gap-2">
        <Text variant="card-title" className="flex-1">
          {total} {total === 1 ? "payment" : "payments"} to tag
        </Text>
        {onReviewAll && (
          <Button variant="tertiary" size="md" onPress={onReviewAll}>
            Review all
          </Button>
        )}
      </View>
      <Text variant="caption">
        {onSkip
          ? "Swipe right to tag, left to skip, or tap to choose."
          : "Swipe right to accept the suggestion, or tap to choose."}
      </Text>
      {rows.map((p) => {
        const top = topSuggestion(p.id);
        return (
          <ReanimatedSwipeable
            key={p.id}
            enabled={!!top || !!onSkip}
            friction={1.5}
            leftThreshold={72}
            rightThreshold={72}
            overshootLeft={false}
            overshootRight={false}
            onSwipeableOpen={(direction) => {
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
            <View className="rounded-tile border border-border/50 bg-surface">
              <TransactionRow payment={p} onPress={onOpen} />
            </View>
          </ReanimatedSwipeable>
        );
      })}
    </View>
  );
}
