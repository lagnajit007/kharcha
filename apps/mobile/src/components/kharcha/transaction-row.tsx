import type { ReactNode } from "react";
import { formatINR } from "@/lib/money";
import { Pressable, View, useWindowDimensions } from "react-native";
import type { PaymentRow } from "@/db/repo";
import { formatTime } from "@/lib/days";
import { appLabel } from "@/lib/starter";
import { MerchantAvatar } from "./merchant-avatar";
import { Money } from "@/components/ui/money";
import { Divider, Text, cn } from "@/components/ui/primitives";

function detail(p: PaymentRow) {
  if (p.kind === "self_transfer") return "Transfer between your accounts";
  if (p.kind === "refund") return "Refund";
  if (p.kind === "paid_for_other" || p.kind === "reimbursable") {
    const who = p.paidForName ? ` · ${p.paidForName}` : "";
    const base = p.kind === "reimbursable" ? `Reimbursable${who}` : `Owed${who}`;
    return p.settledAt ? `${base} (settled)` : base;
  }
  const names = p.lines.filter((l) => l.itemName).map((l) => `${l.itemName}${l.qty > 1 ? ` ×${l.qty}` : ""}`);
  if (names.length)
    return names.length <= 2 ? names.join(", ") : `${names.slice(0, 2).join(", ")} +${names.length - 2}`;
  if (p.status === "ignored") return "Skipped";
  return p.status === "untagged" && p.direction === "debit" ? "Tap to tag" : "No items";
}

/**
 * Transaction row (DESIGN.md §6): the shared merchant avatar, shop name, items
 * or "Tap to tag" + time, amount on the right. Untagged payments get a 6 dp haldi dot on the tile.
 */
export function TransactionRow({
  payment: p,
  onPress,
  actions,
  showDivider = false,
  className,
}: {
  payment: PaymentRow;
  onPress: (p: PaymentRow) => void;
  actions?: ReactNode;
  showDivider?: boolean;
  className?: string;
}) {
  const { width, fontScale } = useWindowDimensions();
  const credit = p.direction === "credit";
  const untagged = p.status === "untagged" && !credit && p.kind === "spend";
  const where = p.upiApp ? appLabel(p.upiApp) : p.accountLabel;
  const amount = formatINR(p.amountPaise);
  const stacked = (width - (actions ? 48 : 0) - 112) / fontScale < 108 + (amount.length + Number(credit)) * 10;
  const summary = detail(p);
  return (
    <View>
      <View className={cn("flex-row items-center gap-1", className)}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${p.shopName ?? "Payment"}, ${credit ? "received" : "paid"} ${amount}, ${summary}, ${formatTime(p.occurredAt)}`}
          accessibilityHint={untagged ? "Opens What was it" : "Opens payment details"}
          onPress={() => onPress(p)}
          className="min-h-[72px] flex-1 flex-row items-center gap-3 rounded-tile px-1 py-3 active:bg-surface-muted"
        >
          <MerchantAvatar merchant={p.merchant} shopId={p.shopId} displayName={p.shopName} untagged={untagged} />
          <View className="flex-1 gap-1">
            <View className="flex-row items-baseline justify-between gap-2">
              <Text variant="body-strong" className="flex-1" numberOfLines={stacked ? 2 : 1}>
                {p.shopName ?? "Unknown payee"}
              </Text>
              {!stacked && <Money paise={p.amountPaise} credit={credit} className="font-sans-bold" />}
            </View>
            {stacked && <Money paise={p.amountPaise} credit={credit} className="font-sans-bold" />}
            <View className="flex-row items-baseline gap-2">
              <Text
                variant="caption"
                className={cn("flex-1", untagged && "font-sans-semibold text-neem")}
                numberOfLines={stacked ? 2 : 1}
              >
                {summary}
                {where ? ` \u00b7 ${where}` : ""}
              </Text>
              <Text variant="caption" style={{ fontVariant: ["tabular-nums"] }}>
                {formatTime(p.occurredAt)}
              </Text>
            </View>
          </View>
        </Pressable>
        {actions}
      </View>
      {showDivider && <Divider className="ml-14 mr-1" />}
    </View>
  );
}
