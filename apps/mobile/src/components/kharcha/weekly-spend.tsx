import { type ComponentRef, useRef, useState } from "react";
import { Pressable, ScrollView, useWindowDimensions, View } from "react-native";
import { Card, Text, cn } from "@/components/ui/primitives";
import { useHideAmounts } from "@/components/ui/hide-amounts";
import { formatINR, formatINRCompact } from "@/lib/money";
import { activeRecapWeek, monthName } from "@/lib/days";

export function WeeklySpend({ now, offset, totals }: { now: number; offset: number; totals: Record<string, number> }) {
  const { dates, isFallback } = activeRecapWeek(now, offset, totals);
  const { hidden } = useHideAmounts();
  const bars = useRef<ComponentRef<typeof ScrollView>>(null);
  const { fontScale } = useWindowDimensions();
  const [selection, select] = useState("");
  const current = dates.find((d) => d.key === selection) ?? dates[dates.length - 1];
  const values = dates.map((d) => totals[d.key] ?? 0);
  const peak = Math.max(1, ...values);
  const weekTotal = values.reduce((sum, v) => sum + v, 0);
  const midTick = Math.round(peak / 2);
  const month = monthName(now, offset);
  const rangeLabel = `${month.slice(0, 3)} ${dates[0].day}${dates.length > 1 ? `–${dates[dates.length - 1].day}` : ""}`;

  return (
    <Card className="gap-4 p-4">
      <View className={fontScale > 1.3 ? "gap-2" : "flex-row items-start justify-between gap-3"}>
        <View className={cn("gap-1", fontScale <= 1.3 && "flex-1")}>
          <Text variant="caption" className="text-text-muted">
            {isFallback ? `Weekly spending · ${rangeLabel} · Latest activity` : `Weekly spending · ${rangeLabel}`}
          </Text>
          {hidden ? (
            <Text variant="label">Amounts hidden</Text>
          ) : (
            <View className="flex-row flex-wrap items-center gap-2">
              <Text variant="heading" style={{ fontVariant: ["tabular-nums"] }}>
                {formatINR(weekTotal)}
              </Text>
              <View className="rounded-full bg-lime-soft px-2.5 py-0.5">
                <Text variant="caption" className="font-sans-semibold text-neem" accessibilityLiveRegion="polite">
                  {current.weekday} {current.day} · {formatINR(totals[current.key] ?? 0)}
                </Text>
              </View>
            </View>
          )}
        </View>
        <Text variant="caption" className="text-text-faint">
          Before refunds
        </Text>
      </View>

      {!hidden && weekTotal === 0 ? (
        <Text variant="caption" className="text-text-muted">
          No spending in {rangeLabel}.
        </Text>
      ) : null}

      {!hidden && (
        <View className="flex-row items-end gap-2">
          {weekTotal > 0 && (
            <View className="mb-[26px] h-32 justify-between pr-1">
              <Text variant="caption" className="text-text-faint" style={{ fontVariant: ["tabular-nums"] }}>
                {formatINRCompact(peak)}
              </Text>
              <Text variant="caption" className="text-text-faint" style={{ fontVariant: ["tabular-nums"] }}>
                {formatINRCompact(midTick)}
              </Text>
              <Text variant="caption" className="text-text-faint" style={{ fontVariant: ["tabular-nums"] }}>
                {formatINRCompact(0)}
              </Text>
            </View>
          )}

          <ScrollView
            ref={bars}
            horizontal
            onContentSizeChange={() => {
              // The initial selection is the newest day, which can be offscreen on a narrow phone.
              if (current.key === dates[dates.length - 1].key) bars.current?.scrollToEnd({ animated: false });
            }}
            className="flex-1"
            contentContainerClassName="grow items-end justify-around gap-1"
            showsHorizontalScrollIndicator
          >
            {dates.map((d) => {
              const value = totals[d.key] ?? 0;
              const active = d.key === current.key;
              const pct = value > 0 ? Math.max(8, Math.round((100 * value) / peak)) : 0;
              return (
                <Pressable
                  key={d.key}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={`${d.weekday} ${month} ${d.day}, ${formatINR(value)}`}
                  onPress={() => select(d.key)}
                  className="min-h-12 min-w-12 flex-1 items-center gap-2 active:opacity-70"
                >
                  <View className="h-32 w-6 justify-end overflow-hidden rounded-full bg-surface-muted">
                    {pct > 0 ? (
                      <View
                        className={cn("w-full rounded-full bg-lime", active ? "opacity-100" : "opacity-75")}
                        style={{ height: `${pct}%` }}
                      />
                    ) : null}
                  </View>
                  <Text
                    variant="caption"
                    className={active ? "font-sans-bold text-text" : "text-text-muted"}
                    style={{ fontVariant: ["tabular-nums"] }}
                  >
                    {d.day}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      )}
    </Card>
  );
}
