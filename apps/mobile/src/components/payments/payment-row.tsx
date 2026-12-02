import { Pressable, View } from "react-native";
import type { PaymentRow as Row } from "@/db/repo";
import { formatINR } from "@/lib/money";
import { formatTime } from "@/lib/days";
import { appLabel } from "@/lib/starter";
import { Text, cn } from "@/components/ui/primitives";

function itemSummary(p: Row) {
  const names = p.lines.map((l) => (l.qty > 1 ? `${l.itemName} × ${l.qty}` : l.itemName)).filter(Boolean) as string[];
  if (!names.length) return null;
  return names.length <= 2 ? names.join(", ") : `${names.slice(0, 2).join(", ")} +${names.length - 2}`;
}

/** One payment in a list; tapping opens its detail sheet. */
function detail(p: Row) {
  if (p.kind === "self_transfer") return "Transfer between your accounts";
  if (p.kind === "refund") return "Refund";
  return itemSummary(p) ?? (p.source === "manual" ? "No items yet" : "To tag");
}

export function PaymentRow({ payment: p, onPress }: { payment: Row; onPress: (p: Row) => void }) {
  const credit = p.direction === "credit";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${p.shopName ?? "Payment"}, ${credit ? "received " : ""}${formatINR(p.amountPaise)}`}
      onPress={() => onPress(p)}
      className="min-h-14 flex-row items-center gap-3 rounded-control px-2 py-3 active:bg-muted"
    >
      <View className="flex-1 gap-1">
        <Text className="font-semibold" numberOfLines={1}>
          {p.shopName ?? "Unknown payee"}
        </Text>
        <Text variant="small" numberOfLines={1}>
          {detail(p)} · {formatTime(p.occurredAt)} ·{" "}
          {p.upiApp ? appLabel(p.upiApp) : (p.accountLabel ?? appLabel(null))}
        </Text>
      </View>
      <Text className={cn("font-semibold", credit && "text-success")}>
        {credit ? "+" : ""}
        {formatINR(p.amountPaise)}
      </Text>
    </Pressable>
  );
}
