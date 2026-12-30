import { useState } from "react";
import { useWindowDimensions, View } from "react-native";
import { Money } from "@/components/ui/money";
import { Calendar, ChartColumn, ReceiptText, Wallet } from "@/components/ui/icons";
import { useHideAmounts } from "@/components/ui/hide-amounts";
import { Button, Text, cn } from "@/components/ui/primitives";
import { formatINR } from "@/lib/money";
import { formatSpokenRupees } from "@/lib/split-math";
import { monthName, monthRange, recapDays } from "@/lib/days";
import type { ItemDetailData, MonthlyRecap } from "@/db/repo";

type Summary = Pick<MonthlyRecap, "totalPaise" | "prevTotalPaise" | "paymentCount" | "taggedCount" | "monthOffset">;

export function RecapStats({
  data,
  now,
  spending,
}: {
  data: Summary & Partial<Pick<MonthlyRecap, "topItems" | "owedUnsettledPaise">>;
  now: number;
  spending: { thisMonthPaise: number; refundPaise: number; refundsExceedSpend: boolean; lastMonthPaise?: number };
}) {
  const { hidden } = useHideAmounts();
  const { thisMonthPaise, refundPaise, refundsExceedSpend } = spending;

  const previous = spending.lastMonthPaise ?? 0;
  const difference = thisMonthPaise - previous;
  const { totalPaise, paymentCount, taggedCount, monthOffset } = data;
  const days = recapDays(now, monthOffset);
  const daysInMonth = monthOffset === 0 ? recapDays(monthRange(now).to - 1, 0) : days;
  const [expanded, setExpanded] = useState(false);
  const tiles: Tile[] = [
    { label: "Before refunds", Icon: Wallet, amount: totalPaise },
    { label: "Payments", Icon: ReceiptText, count: paymentCount, note: `${taggedCount} tagged` },
    {
      label: "Per payment before refunds",
      Icon: ChartColumn,
      amount: paymentCount ? Math.round(totalPaise / paymentCount) : null,
    },
    {
      label: "Daily average",
      Icon: Calendar,
      amount: Math.round(thisMonthPaise / days),
      note: `${days} of ${daysInMonth} days`,
    },
  ];
  const top = data.topItems?.[0];
  const highlights: Tile[] = [
    tiles[1],
    tiles[3],
    ...(top ? [{ label: "Top item", Icon: ChartColumn, value: top.name }] : []),
    ...((data.owedUnsettledPaise ?? 0) > 0
      ? [{ label: "Owed to me", Icon: Wallet, amount: data.owedUnsettledPaise, note: "All months" }]
      : []),
  ];
  return (
    <View className="gap-4">
      <View className="items-center gap-2 py-5">
        <Text variant="label" className="text-center text-text-muted">
          Spent in {monthName(now, monthOffset)}
        </Text>
        <Money paise={thisMonthPaise} size="overview" />
        {!hidden && paymentCount > 0 && previous > 0 && (
          <Text
            variant="label"
            className={cn(
              "text-center",
              difference === 0 ? "text-text-muted" : difference < 0 ? "text-credit" : "text-sindoor",
            )}
          >
            {difference === 0
              ? "Same as "
              : `${difference < 0 ? "▼" : "▲"} ${formatINR(Math.abs(difference))} ${difference < 0 ? "less" : "more"} than `}
            {monthName(now, monthOffset - 1)}
          </Text>
        )}
      </View>
      {!hidden && refundPaise > 0 && (
        <Text variant="label" className="text-center text-text-muted">
          {refundsExceedSpend
            ? `Refunds of ${formatINR(refundPaise)} exceeded spending`
            : `After ${formatINR(refundPaise)} in refunds`}
        </Text>
      )}
      <StatsGrid
        data={data}
        now={now}
        tiles={data.topItems ? highlights : tiles}
        beforeRefunds={previous === 0}
        suppressComparison={previous > 0}
      />
      {data.topItems && paymentCount > 0 && (
        <>
          <Button variant="tertiary" accessibilityState={{ expanded }} onPress={() => setExpanded(!expanded)}>
            {expanded ? "Hide payment averages" : "See totals before refunds"}
          </Button>
          {expanded && <StatsGrid data={data} now={now} tiles={[tiles[0], tiles[2]]} suppressComparison />}
        </>
      )}
    </View>
  );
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
  const tiles: Tile[] = [
    { label: "Payments", Icon: ReceiptText, count, note: qty ? `${qty} bought` : undefined },
    { label: "Per unit", Icon: ChartColumn, amount: qty ? avgPaise : null },
    ...(prevTotalPaise > 0 ? [{ label: monthName(now, monthOffset - 1), Icon: Calendar, amount: prevTotalPaise }] : []),
  ];
  return (
    <View className="gap-4">
      <View className="items-center gap-2 py-4">
        <Text variant="label" className="text-text-muted">
          Spent in {monthName(now, monthOffset)}
        </Text>
        <Money paise={totalPaise} size="overview" />
      </View>
      <StatsGrid data={{ totalPaise, prevTotalPaise, paymentCount: count, monthOffset }} now={now} tiles={tiles} />
    </View>
  );
}

type Tile = {
  value?: string;
  label: string;
  Icon: typeof Wallet;
  amount?: number | null;
  count?: number;
  note?: string;
};

function StatsGrid({
  data,
  now,
  tiles,
  beforeRefunds,
  suppressComparison,
}: {
  beforeRefunds?: boolean;
  suppressComparison?: boolean;
  data: Omit<Summary, "taggedCount">;
  now: number;
  tiles: Tile[];
}) {
  const { hidden } = useHideAmounts();
  const { width, fontScale } = useWindowDimensions();
  const { totalPaise, prevTotalPaise, paymentCount, monthOffset } = data;
  const delta = totalPaise - prevTotalPaise;
  const previous = monthName(now, monthOffset - 1);
  const single = width < 350 || fontScale > 1.15 || (!hidden && tiles.some((t) => formatINR(t.amount ?? 0).length > 8));
  return (
    <View className="gap-3">
      {[tiles.slice(0, 2), tiles.slice(2)]
        .filter((row) => row.length)
        .map((row) => (
          <View key={row[0].label} className={cn("gap-3", !single && "flex-row")}>
            {row.map(({ Icon, label, amount, count, note, value }) => (
              <View key={label} className={cn("gap-2 rounded-card bg-surface-muted p-4", !single && "flex-1")}>
                <View className="flex-row items-center gap-2">
                  <View className="size-8 items-center justify-center rounded-full bg-surface">
                    <Icon size={20} className="text-neem" />
                  </View>
                  <Text className="flex-1" variant="caption">
                    {label}
                  </Text>
                </View>
                <Text
                  variant="heading"
                  accessibilityLabel={
                    amount == null ? undefined : hidden ? "Amount hidden" : formatSpokenRupees(amount)
                  }
                >
                  {value ?? count ?? (amount == null ? "—" : hidden ? "••••" : formatINR(amount))}
                </Text>
                {note && <Text variant="caption">{note}</Text>}
              </View>
            ))}
          </View>
        ))}
      {!hidden && !suppressComparison && prevTotalPaise > 0 && paymentCount > 0 && (
        <Text
          variant="label"
          className={cn(
            "self-start",
            delta === 0 ? "text-text-muted" : delta > 0 ? "text-sindoor" : "text-credit",
          )}
        >
          {delta === 0
            ? `Same as ${previous}`
            : `${delta > 0 ? "▲" : "▼"} ${formatINR(Math.abs(delta))} ${delta > 0 ? "more" : "less"} than ${previous}`}
          {beforeRefunds && " before refunds"}
        </Text>
      )}
    </View>
  );
}
