import { MOTION, useMotionEnabled } from "./motion";
import type { ReactNode } from "react";
import { Pressable, View } from "react-native";
import { cn, Text } from "./primitives";

export function IconButton({
  label,
  children,
  onPress,
  disabled = false,
  outlined = false,
}: {
  label: string;
  children: ReactNode;
  onPress: () => void;
  disabled?: boolean;
  outlined?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      accessibilityState={{ disabled }}
      onPress={onPress}
      className={cn(
        "h-12 w-12 items-center justify-center rounded-full active:bg-surface-muted",
        outlined && "border border-border bg-surface",
        disabled && "opacity-35",
      )}
    >
      {children}
    </Pressable>
  );
}

export function Segments<T extends string | undefined>({
  options,
  value,
  onChange,
}: {
  options: readonly { id: T; label: string; weight?: number }[];
  value: T;
  onChange: (id: T) => void;
}) {
  const motion = useMotionEnabled();
  return (
    <View accessibilityRole="tablist" className="flex-row rounded-full bg-surface-muted p-1">
      {options.map(({ id, label, weight }) => {
        const active = value === id;
        return (
          <Pressable
            key={label}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            hitSlop={{ top: 2, bottom: 2 }}
            style={{
              flex: weight ?? 1,
              transitionProperty: "backgroundColor",
              transitionDuration: motion ? MOTION.chipSelectMs : 0,
            }}
            onPress={() => {
              if (!active) onChange(id);
            }}
            className={cn(
              "my-0.5 min-h-11 items-center justify-center rounded-full border border-transparent px-1 py-1 active:opacity-70",
              active && "border-border/60 bg-surface",
            )}
          >
            <Text variant="label" className={cn("text-center", active ? "text-neem" : "text-text-muted")}>
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function QuantityStepper({
  label,
  value,
  max,
  onChange,
}: {
  label: string;
  value: number;
  max?: number;
  onChange: (delta: -1 | 1) => void;
}) {
  return (
    <View className="flex-row items-center rounded-full bg-surface-muted">
      <IconButton label={`Decrease quantity for ${label}`} disabled={value <= 1} onPress={() => onChange(-1)}>
        <Text variant="heading">−</Text>
      </IconButton>
      <Text
        accessibilityLiveRegion="polite"
        accessibilityLabel={`${label}, quantity ${value}`}
        variant="label"
        className="min-w-6 text-center"
        style={{ fontVariant: ["tabular-nums"] }}
      >
        {value}
      </Text>
      <IconButton
        label={`Increase quantity for ${label}`}
        disabled={max !== undefined && value >= max}
        onPress={() => onChange(1)}
      >
        <Text variant="heading">+</Text>
      </IconButton>
    </View>
  );
}
