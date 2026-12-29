import type { ReactNode } from "react";
import { useWindowDimensions, View } from "react-native";
import { ChevronRight } from "@/components/ui/icons";
import { PressableScale } from "@/components/ui/PressableScale";
import { Text, cn } from "@/components/ui/primitives";

/**
 * Standard 64dp navigable row (Spec 01 §C) with optional current value, muted subtitle,
 * and right chevron. Never used for passive read-only status rows.
 */
export function RowLink({
  label,
  value,
  subtitle,
  icon,
  right,
  danger = false,
  disabled = false,
  accessibilityLabel,
  onPress,
  className,
}: {
  label: string;
  value?: string;
  subtitle?: string;
  icon?: ReactNode;
  right?: ReactNode;
  danger?: boolean;
  disabled?: boolean;
  accessibilityLabel?: string;
  onPress: () => void;
  className?: string;
}) {
  const { width, fontScale } = useWindowDimensions();
  const stackValue = !!value && (width / fontScale < 340 || label.length + value.length > 30);
  const spoken =
    accessibilityLabel ??
    [label, value, subtitle, "double-tap to change"].filter(Boolean).join(", ");

  return (
    <PressableScale
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={spoken}
      className={cn(
        "min-h-[64px] flex-row items-center justify-between gap-3 px-4 py-3 active:bg-surface-muted",
        className,
      )}
    >
      <View className="flex-1 flex-row items-center gap-3">
        {icon ? <View className="size-10 shrink-0 items-center justify-center rounded-full bg-surface-muted">{icon}</View> : null}
        <View className="flex-1 gap-1">
          <Text variant="card-title" className={danger ? "text-sindoor" : undefined}>
            {label}
          </Text>
          {stackValue && <Text variant="label" className="text-text-muted">{value}</Text>}
          {subtitle ? (
            <Text variant="caption" numberOfLines={fontScale > 1.2 ? undefined : 2}>
              {subtitle}
            </Text>
          ) : null}
        </View>
      </View>
      <View className="flex-row items-center gap-2">
        {value && !stackValue ? (
          <Text variant="label" className="text-text-muted" numberOfLines={1}>
            {value}
          </Text>
        ) : null}
        {right}
        <ChevronRight size={18} className="text-text-faint" />
      </View>
    </PressableScale>
  );
}
