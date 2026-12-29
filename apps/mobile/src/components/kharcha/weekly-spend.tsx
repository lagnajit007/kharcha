import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { Card, Text, cn } from "@/components/ui/primitives";
import { useHideAmounts } from "@/components/ui/hide-amounts";
import { formatINR } from "@/lib/money";
import { monthName, recapWeek } from "@/lib/days";

export function WeeklySpend({ now, offset, totals }: { now: number; offset: number; totals: Record<string, number> }) {
  const { dates } = recapWeek(now, offset);
  const { hidden } = useHideAmounts();
  const [selection, select] = useState("");
  const current = dates.find((d) => d.key === selection) ?? dates[dates.length - 1];
  const peak = Math.max(1, ...dates.map((d) => totals[d.key] ?? 0));
  const month = monthName(now, offset);
  return (
    <Card className="gap-3">
      <Text variant="heading">Weekly spending</Text>
      <Text variant="caption">
        {month} {dates[0].day}
        {dates.length > 1 ? `–${dates[dates.length - 1].day}` : ""} · Before refunds
      </Text>
      {hidden ? (
        <Text variant="label">Amounts hidden</Text>
      ) : (
        <>
          <Text variant="label" accessibilityLiveRegion="polite">
            {current.weekday} {current.day} · {formatINR(totals[current.key] ?? 0)}
          </Text>
          <ScrollView
            horizontal
            contentContainerClassName="grow items-end justify-around"
            showsHorizontalScrollIndicator={false}
          >
            {dates.map((d) => {
              const value = totals[d.key] ?? 0;
              const active = d.key === current.key;
              return (
                <Pressable
                  key={d.key}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={`${d.weekday} ${month} ${d.day}, ${formatINR(value)}`}
                  onPress={() => select(d.key)}
                  className="min-h-12 min-w-12 flex-1 items-center gap-2 active:opacity-70"
                >
                  <View className="h-24 w-5 justify-end rounded-md bg-surface-muted">
                    <View
                      className={cn("rounded-md", active ? "bg-neem" : "bg-lime-soft")}
                      style={{ height: `${(100 * value) / peak}%` }}
                    />
                  </View>
                  <Text variant="caption" className={active ? "font-sans-bold text-neem" : undefined}>
                    {d.day}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </>
      )}
    </Card>
  );
}
