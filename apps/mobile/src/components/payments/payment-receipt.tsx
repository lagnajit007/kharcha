import { View } from "react-native";
import { MerchantAvatar } from "@/components/kharcha/merchant-avatar";
import { ReceiptEdge } from "@/components/kharcha/receipt-edge";
import { Text } from "@/components/ui/primitives";
import { formatINR } from "@/lib/money";
import { dayLabel, formatTime, istDayKey } from "@/lib/days";
import { appLabel } from "@/lib/starter";
import type { PaymentRow } from "@/db/repo";

export function PaymentReceipt({ payment: p, now }: { payment: PaymentRow; now: number }) {
  const credit = p.direction === "credit";
  const source = { manual: "Manual entry", sms: "Bank SMS", notification: "UPI alert", share: "Receipt" }[p.source];
  return (
    <View>
      <View className="gap-4 rounded-t-card bg-surface px-5 pb-4 pt-5">
        <View className="flex-row items-center gap-3">
          <View className="rounded-full bg-surface p-0.5">
            <MerchantAvatar merchant={p.merchant} shopId={p.shopId} displayName={p.shopName} size={44} />
          </View>
          <View className="flex-1 gap-0.5">
            <Text variant="caption" className="text-text-muted">
              {credit ? "Received from" : "Paid to"}
            </Text>
            <Text variant="card-title" className="text-text" selectable>
              {p.shopName ?? "Unknown payee"}
            </Text>
          </View>
        </View>
        <Text
          variant="hero"
          className={credit ? "text-center text-credit" : "text-center text-text"}
          style={{ fontVariant: ["tabular-nums"] }}
          adjustsFontSizeToFit
          numberOfLines={1}
          accessibilityLabel={`${credit ? "Received" : "Paid"} ${formatINR(p.amountPaise)}`}
        >
          {credit ? "+" : ""}
          {formatINR(p.amountPaise)}
        </Text>
        <View className="gap-1 border-t border-dashed border-border pt-3">
          <Text variant="label" className="text-text">
            {dayLabel(istDayKey(p.occurredAt), now)} · {formatTime(p.occurredAt)}
          </Text>
          <Text variant="caption" className="text-text-muted">
            {p.upiApp ? appLabel(p.upiApp) : (p.accountLabel ?? appLabel(null))} · {source}
          </Text>
        </View>
      </View>
      <ReceiptEdge className="fill-surface" />
    </View>
  );
}
