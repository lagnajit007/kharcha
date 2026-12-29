import { useWindowDimensions, View } from "react-native";
import { Calendar, ChartColumn, ReceiptText, Wallet } from "@/components/ui/icons";
import { useHideAmounts } from "@/components/ui/hide-amounts";
import { Text, cn } from "@/components/ui/primitives";
import { formatINR } from "@/lib/money";
import { formatSpokenRupees } from "@/lib/split-math";
import { monthName, recapDays } from "@/lib/days";
import type { ItemDetailData, MonthlyRecap } from "@/db/repo";

type Summary = Pick<MonthlyRecap, "totalPaise" | "prevTotalPaise" | "paymentCount" | "taggedCount" | "monthOffset">;

export function RecapStats({ data, now }: { data: Summary; now: number }) {
  const { totalPaise, paymentCount, taggedCount, monthOffset } = data;
  const days = recapDays(now, monthOffset);
  const tiles = [
    { label: "Before refunds", Icon: Wallet, amount: totalPaise },
    { label: "Payments", Icon: ReceiptText, count: paymentCount, note: `${taggedCount} tagged` },
    { label: "Per payment", Icon: ChartColumn, amount: paymentCount ? Math.round(totalPaise / paymentCount) : null },
    {
      label: "Daily average",
      Icon: Calendar,
      amount: Math.round(totalPaise / days),
      note: `${days} ${days === 1 ? "day" : "days"}`,
    },
  ];
  return <StatsGrid data={data} now={now} tiles={tiles} />;
}

export function ItemStats({
  detail,
  now,
  monthOffset,
}: {
  detail: Pick<ItemDetailData, "thisMonth" | "sixMonths">;
  now: number;
  monthOffset: number;
}) {
  const { totalPaise, count, qty, avgPaise } = detail.thisMonth;
  const prevTotalPaise = detail.sixMonths.at(-2)?.totalPaise ?? 0;
  const tiles = [
    { label: "Spent", Icon: Wallet, amount: totalPaise },
    { label: "Payments", Icon: ReceiptText, count, note: qty ? `${qty} bought` : undefined },
    { label: "Per unit", Icon: ChartColumn, amount: qty ? avgPaise : null },
    { label: monthName(now, monthOffset - 1), Icon: Calendar, amount: prevTotalPaise },
  ];
  return <StatsGrid data={{ totalPaise, prevTotalPaise, paymentCount: count, monthOffset }} now={now} tiles={tiles} />;
}

type Tile = { label: string; Icon: typeof Wallet; amount?: number | null; count?: number; note?: string };

function StatsGrid({ data, now, tiles }: { data: Omit<Summary, "taggedCount">; now: number; tiles: Tile[] }) {
  const { hidden } = useHideAmounts();
  const { width, fontScale } = useWindowDimensions();
  const { totalPaise, prevTotalPaise, paymentCount, monthOffset } = data;
  const delta = totalPaise - prevTotalPaise;
  const previous = monthName(now, monthOffset - 1);
  const single = width < 350 || fontScale > 1.15 || (!hidden && tiles.some((t) => formatINR(t.amount ?? 0).length > 8));
  return (
    <View className="gap-3">
      {[tiles.slice(0, 2), tiles.slice(2)].map((row) => (
        <View key={row[0].label} className={cn("gap-3", !single && "flex-row")}>
          {row.map(({ Icon, label, amount, count, note }) => (
            <View key={label} className={cn("gap-2 rounded-card border border-border bg-surface p-4", !single && "flex-1")}>
              <View className="flex-row items-center gap-2">
                <View className="size-10 items-center justify-center rounded-full bg-surface-muted">
                  <Icon size={20} className="text-neem" />
                </View>
                <Text className="flex-1" variant="caption">
                  {label}
                </Text>
              </View>
              <Text
                variant="title"
                accessibilityLabel={amount == null ? undefined : hidden ? "Amount hidden" : formatSpokenRupees(amount)}
              >
                {count ?? (amount == null ? "—" : hidden ? "••••" : formatINR(amount))}
              </Text>
              {note && <Text variant="caption">{note}</Text>}
            </View>
          ))}
        </View>
      ))}
      {!hidden && prevTotalPaise > 0 && paymentCount > 0 && (
        <View className={cn("self-start rounded-full px-3 py-2", delta > 0 ? "bg-haldi-soft" : "bg-lime-soft")}>
          <Text variant="label" className="text-neem">
            {delta === 0
              ? `Same as ${previous}`
              : `${delta > 0 ? "↑" : "↓"} ${formatINR(Math.abs(delta))} ${delta > 0 ? "more" : "less"} than ${previous}`}
          </Text>
        </View>
      )}
    </View>
  );
}
