import { View } from "react-native";
import ReanimatedSwipeable from "react-native-gesture-handler/ReanimatedSwipeable";
import type { PaymentRow } from "@/db/repo";
import { itemEmoji } from "@/lib/starter";
import { Text } from "@/components/ui/primitives";
import { TransactionRow } from "./transaction-row";

export type QuickTag = { itemId: number; name: string; category: string | null } | null;

/**
 * Home's To-tag card (DESIGN.md §6, UX-PRINCIPLES §7): haldi-soft, "4 payments to tag", the next 3.
 * Swipe a row right to accept its top suggestion; tap it for "What was it?". When everything is
 * tagged the card says so calmly, then goes away.
 */
export function InboxCard({
  total,
  rows,
  topSuggestion,
  onOpen,
  onAccept,
}: {
  total: number;
  rows: PaymentRow[];
  topSuggestion: (paymentId: number) => QuickTag;
  onOpen: (p: PaymentRow) => void;
  onAccept: (p: PaymentRow, tag: NonNullable<QuickTag>) => void;
}) {
  if (!total) return null;
  return (
    <View className="gap-2 rounded-card bg-haldi-soft p-4">
      <Text variant="heading">
        {total} {total === 1 ? "payment" : "payments"} to tag
      </Text>
      <Text variant="caption">Swipe right to accept the suggestion, or tap to choose.</Text>
      {rows.map((p) => {
        const top = topSuggestion(p.id);
        return (
          <ReanimatedSwipeable
            key={p.id}
            enabled={!!top}
            friction={1.5}
            leftThreshold={72}
            overshootLeft={false}
            onSwipeableOpen={() => top && onAccept(p, top)}
            renderLeftActions={() => (
              <View className="my-1 justify-center rounded-input bg-lime px-4">
                <Text variant="label" className="text-on-lime">
                  {top ? `${itemEmoji(top.name, top.category)} ${top.name}` : ""}
                </Text>
              </View>
            )}
          >
            <View className="rounded-input bg-surface">
              <TransactionRow payment={p} onPress={onOpen} />
            </View>
          </ReanimatedSwipeable>
        );
      })}
    </View>
  );
}
