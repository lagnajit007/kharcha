import type { ReactNode } from "react";
import { View } from "react-native";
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
        {icon ? <View className="shrink-0">{icon}</View> : null}
        <View className="flex-1 gap-0.5">
          <Text variant="card-title" className={danger ? "text-sindoor" : undefined} numberOfLines={1}>
            {label}
          </Text>
          {subtitle ? (
            <Text variant="caption" numberOfLines={2}>
              {subtitle}
            </Text>
          ) : null}
        </View>
      </View>
      <View className="flex-row items-center gap-2">
        {value ? (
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
