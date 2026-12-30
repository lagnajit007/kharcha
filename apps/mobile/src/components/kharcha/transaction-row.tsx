import type { ReactNode } from "react";
import { formatSpokenRupees } from "@/lib/split-math";
import { formatINR } from "@/lib/money";
import { Pressable, View, useWindowDimensions } from "react-native";
import type { PaymentRow } from "@/db/repo";
import { formatTime } from "@/lib/days";
import { appLabel } from "@/lib/starter";
import { MerchantAvatar } from "./merchant-avatar";
import { useHideAmounts } from "@/components/ui/hide-amounts";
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
  dateLabel,
  showDivider = false,
  className,
  compact = false,
}: {
  payment: PaymentRow;
  onPress: (p: PaymentRow) => void;
  actions?: ReactNode;
  dateLabel?: string;
  showDivider?: boolean;
  className?: string;
  compact?: boolean;
}) {
  const { width, fontScale } = useWindowDimensions();
  const { hidden } = useHideAmounts();
  const credit = p.direction === "credit";
  const untagged = p.status === "untagged" && !credit && p.kind === "spend";
  const where = credit ? "Received" : p.upiApp ? appLabel(p.upiApp) : p.accountLabel;
  const amount = hidden ? "amount hidden" : formatSpokenRupees(p.amountPaise);
  const amountTextLen = hidden ? 5 : formatINR(p.amountPaise).length;
  const stacked = (width - (actions ? 48 : 0) - 112) / fontScale < 108 + (amountTextLen + Number(credit)) * 10;
  const summary = detail(p);
  const time = formatTime(p.occurredAt);
  const when = dateLabel ? `${dateLabel} · ${time}` : time;
  return (
    <View>
      <View className={cn("flex-row items-center", className)}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${p.shopName ?? "Payment"}, ${credit ? "received" : "paid"} ${amount}, ${summary}, ${when}${where ? ", " + where : ""}`}
          accessibilityHint={untagged ? "Opens What was it" : "Opens payment details"}
          onPress={() => onPress(p)}
          className={cn(
            "min-h-[72px] flex-1 flex-row items-center gap-3 py-3 active:bg-surface-muted",
            compact ? "px-3" : "px-4",
          )}
        >
          <MerchantAvatar merchant={p.merchant} shopId={p.shopId} displayName={p.shopName} untagged={untagged} />
          <View className="flex-1 gap-1.5">
            <View className="flex-row items-baseline justify-between gap-2">
              <View className="flex-1 flex-row items-center gap-1.5">
                <Text variant="body-strong" className="shrink" numberOfLines={stacked ? 2 : 1}>
                  {p.shopName ?? "Unknown payee"}
                </Text>
                {p.kind === "self_transfer" && (
                  <View className="rounded-full bg-surface-muted px-2 py-0.5">
                    <Text variant="caption" className="text-text-muted">
                      Transfer
                    </Text>
                  </View>
                )}
              </View>
              {!stacked && <Money paise={p.amountPaise} credit={credit} className="font-sans-semibold" />}
            </View>
            {stacked && <Money paise={p.amountPaise} credit={credit} className="font-sans-semibold" />}
            <View className="flex-row items-baseline gap-2">
              <Text
                variant="caption"
                className={cn("flex-1", untagged && "text-text-muted")}
                numberOfLines={stacked ? 2 : 1}
              >
                {summary}
                {!dateLabel && ` · ${time}`}
              </Text>
              {!!where && <Text variant="caption" className="max-w-[40%] text-right" numberOfLines={2}>{where}</Text>}
            </View>
            {dateLabel && <Text variant="caption">{when}</Text>}
          </View>
        </Pressable>
        {actions}
      </View>
      {showDivider && <Divider className={compact ? "mx-3" : "mx-4"} />}
    </View>
  );
}
