import { Pressable, View } from "react-native";
import type { PaymentRow as Row } from "@/db/repo";
import { formatINR } from "@/lib/money";
import { formatTime } from "@/lib/days";
import { appLabel } from "@/lib/starter";
import { Text } from "@/components/ui/primitives";

function itemSummary(p: Row) {
  const names = p.lines.map((l) => (l.qty > 1 ? `${l.itemName} × ${l.qty}` : l.itemName)).filter(Boolean) as string[];
  if (!names.length) return null;
  return names.length <= 2 ? names.join(", ") : `${names.slice(0, 2).join(", ")} +${names.length - 2}`;
}

/** One payment in a list; tapping opens its detail sheet. */
export function PaymentRow({ payment: p, onPress }: { payment: Row; onPress: (p: Row) => void }) {
  const items = itemSummary(p);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${p.shopName ?? "Payment"}, ${formatINR(p.amountPaise)}`}
      onPress={() => onPress(p)}
      className="min-h-14 flex-row items-center gap-3 rounded-control px-2 py-2.5 active:bg-muted"
    >
      <View className="flex-1 gap-0.5">
        <Text className="font-medium" numberOfLines={1}>
          {p.shopName ?? "Unknown payee"}
        </Text>
        <Text variant="small" numberOfLines={1}>
          {items ?? "No items yet"} · {formatTime(p.occurredAt)} · {appLabel(p.upiApp)}
        </Text>
      </View>
      <Text className="font-semibold">{formatINR(p.amountPaise)}</Text>
    </Pressable>
  );
}
