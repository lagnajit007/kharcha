import type { ReactNode } from "react";
import { Pressable, View } from "react-native";
import type { PaymentRow } from "@/db/repo";
import { formatTime } from "@/lib/days";
import { formatINR } from "@/lib/money";
import { formatSpokenRupees } from "@/lib/split-math";
import { appLabel, itemEmoji } from "@/lib/starter";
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
  const names = p.lines
    .filter((l) => l.itemName)
    .map((l) => `${itemEmoji(l.itemName!)} ${l.itemName}${l.qty > 1 ? ` ×${l.qty}` : ""}`);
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
  const credit = p.direction === "credit";
  const untagged = p.status === "untagged" && !credit && p.kind === "spend";
  const where = p.upiApp ? appLabel(p.upiApp) : p.accountLabel;
  return (
    <View>
      <View className={cn("flex-row items-center gap-1", className)}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${p.shopName ?? "Payment"}, ${credit ? "received " : ""}${formatSpokenRupees(p.amountPaise)}${untagged ? ", not tagged yet" : ""}`}
          accessibilityHint={untagged ? "Opens What was it" : "Opens payment details"}
          onPress={() => onPress(p)}
          className="min-h-16 flex-1 flex-row items-center gap-3 rounded-tile px-2 py-2 active:bg-surface-muted"
        >
          <MerchantAvatar
            merchant={p.merchant}
            shopId={p.shopId}
            displayName={p.shopName}
            size={44}
            untagged={untagged}
          />
          <View className="flex-1 gap-1">
            <Text variant="body-strong" numberOfLines={1}>
              {p.shopName ?? "Unknown payee"}
            </Text>
            {(p.kind === "paid_for_other" || p.kind === "reimbursable") && !p.settledAt ? (
              <View className="flex-row items-center gap-1.5">
                <View className="rounded-full bg-haldi-soft px-2 py-0.5">
                  <Text variant="caption" className="font-sans-semibold text-text" numberOfLines={1}>
                    {`Owed ${formatINR(p.amountPaise)}${p.paidForName ? ` · ${p.paidForName}` : ""}`}
                  </Text>
                </View>
                <Text variant="caption" numberOfLines={1}>
                  {formatTime(p.occurredAt)}
                </Text>
              </View>
            ) : (
              <Text variant="caption" numberOfLines={1}>
                {detail(p)} · {formatTime(p.occurredAt)}
                {where ? ` · ${where}` : ""}
              </Text>
            )}
          </View>
          <Money paise={p.amountPaise} credit={credit} />
        </Pressable>
        {actions}
      </View>
      {showDivider && <Divider className="mx-2" />}
    </View>
  );
}
