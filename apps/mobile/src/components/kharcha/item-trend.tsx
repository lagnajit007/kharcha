import { useLayoutEffect, useRef, useState } from "react";
import { View, useWindowDimensions } from "react-native";
import Svg, { Circle, Defs, LinearGradient, Line, Polygon, Polyline, Stop } from "react-native-svg";
import * as Haptics from "expo-haptics";
import { useHideAmounts } from "@/components/ui/hide-amounts";
import { Text } from "@/components/ui/primitives";
import { useThemeColors } from "@/components/ui/theme";
import { monthAtOffset, monthName } from "@/lib/days";
import { formatINR } from "@/lib/money";
import { formatSpokenRupees } from "@/lib/split-math";

type Point = { offset: number; totalPaise: number };
const INSET = 12;
const HEIGHT = 96;

export function ItemTrend({ points, anchor }: { points: Point[]; anchor: number }) {
  const colors = useThemeColors();
  const { hidden } = useHideAmounts();
  const { fontScale } = useWindowDimensions();
  const [width, setWidth] = useState(0);
  const last = points.length - 1;
  const [selected, setSelected] = useState<number | null>(null);
  const index = Math.max(0, Math.min(selected ?? last, last));
  const active = useRef(index);
  useLayoutEffect(() => { active.current = index; }, [index]);
  const start = useRef<{ x: number; y: number } | null>(null);
  if (!points.some((p) => p.totalPaise > 0)) {
    return <Text variant="caption">No spending on this item in these six months.</Text>;
  }
  const peak = Math.max(...points.map((p) => p.totalPaise));
  const span = Math.max(1, width - INSET * 2);
  const coords = points.map((p, i) => ({
    x: INSET + (span * i) / Math.max(last, 1),
    y: HEIGHT - INSET - ((HEIGHT - 2 * INSET) * p.totalPaise) / peak,
  }));
  const path = coords.map(({ x, y }) => `${x},${y}`).join(" ");
  const current = points[index];
  const month = `${monthName(anchor, current.offset)} ${monthAtOffset(anchor, current.offset).year}`;
  const spoken = hidden ? "amount hidden" : formatSpokenRupees(current.totalPaise);
  function select(next: number) {
    const valid = Math.max(0, Math.min(next, last));
    if (active.current === valid) return;
    active.current = valid;
    setSelected(valid);
    Haptics.selectionAsync().catch(() => {});
  }
  function selectPosition(x: number) {
    if (width) select(Math.round(((x - INSET) / span) * last));
  }
  return (
    <View className="gap-2">
      <View className="self-start rounded-full bg-lime-soft px-4 py-2" importantForAccessibility="no-hide-descendants">
        <Text variant="label" className="text-neem" style={{ fontVariant: ["tabular-nums"] }}>
          {month} · {hidden ? "••••" : formatINR(current.totalPaise)}
        </Text>
      </View>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Monthly spending on this item"
        accessibilityValue={{ min: 0, max: last, now: index, text: `${month}, ${spoken}` }}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={({ nativeEvent }) => {
          if (nativeEvent.actionName === "increment") select(index + 1);
          if (nativeEvent.actionName === "decrement") select(index - 1);
        }}
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        onTouchStart={({ nativeEvent }) => {
          start.current = { x: nativeEvent.locationX, y: nativeEvent.locationY };
        }}
        onTouchMove={({ nativeEvent }) => {
          if (!start.current) return;
          const dx = Math.abs(nativeEvent.locationX - start.current.x);
          const dy = Math.abs(nativeEvent.locationY - start.current.y);
          if (dy > dx && dy > 8) start.current = null;
          else if (dx > 8) selectPosition(nativeEvent.locationX);
        }}
        onTouchEnd={({ nativeEvent }) => {
          if (start.current) selectPosition(nativeEvent.locationX);
          start.current = null;
        }}
        onTouchCancel={() => {
          start.current = null;
        }}
      >
        <View pointerEvents="none" className="h-24">
          {width > 0 && (
            <Svg width={width} height={HEIGHT}>
              <Defs>
                <LinearGradient id="spendFade" x1="0%" y1="0%" x2="0%" y2="100%">
                  <Stop offset="0%" stopColor={colors.neem} stopOpacity={0.14} />
                  <Stop offset="100%" stopColor={colors.neem} stopOpacity={0} />
                </LinearGradient>
              </Defs>
              <Polygon points={`${INSET},${HEIGHT} ${path} ${width - INSET},${HEIGHT}`} fill="url(#spendFade)" />
              <Polyline points={path} stroke={colors.neem} strokeWidth={2} strokeLinejoin="round" fill="none" />
              <Line
                x1={coords[index].x}
                x2={coords[index].x}
                y1={0}
                y2={HEIGHT}
                stroke={colors.border}
                strokeWidth={1}
              />
              <Circle
                cx={coords[index].x}
                cy={coords[index].y}
                r={5}
                fill={colors.lime}
                stroke={colors.neem}
                strokeWidth={2}
              />
            </Svg>
          )}
        </View>
        <View pointerEvents="none" className="flex-row justify-between">
          {points.map((p, i) =>
            fontScale > 1.3 && i !== 0 && i !== last ? null : (
              <Text
                key={p.offset}
                variant="caption"
                className={i !== 0 && i !== last && i % 2 !== 0 ? "opacity-0" : undefined}
              >
                {monthName(anchor, p.offset).slice(0, 3)}
              </Text>
            ),
          )}
        </View>
      </View>
    </View>
  );
}
