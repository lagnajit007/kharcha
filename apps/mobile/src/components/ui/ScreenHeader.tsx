import { useEffect, type ReactNode } from "react";
import { BackHandler, View } from "react-native";
import { router } from "expo-router";
import { ChevronLeft } from "@/components/ui/icons";
import { IconButton, Text, cn } from "@/components/ui/primitives";
import { COMMON_COPY } from "@/i18n/strings";

/**
 * Standard non-tab screen header (Spec 01 §C & Spec 02): 48dp top-left back chevron,
 * title, optional 1-line screen purpose subtitle, and optional right accessory.
 * Hardware/gesture back mirrors `onBack`.
 */
export function ScreenHeader({
  title,
  subtitle,
  onBack,
  right,
  className,
}: {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  right?: ReactNode;
  className?: string;
}) {
  useEffect(() => {
    if (!onBack) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      onBack();
      return true;
    });
    return () => sub.remove();
  }, [onBack]);

  const handleBack = () => {
    if (onBack) {
      onBack();
      return;
    }
    if (router.canGoBack()) router.back();
  };

  return (
    <View className={cn("px-5 pb-2 pt-2", className)}>
      <View className="min-h-14 flex-row items-center justify-between gap-2">
        <IconButton label={COMMON_COPY.back} onPress={handleBack} className="-ml-2">
          <ChevronLeft size={24} className="text-text" />
        </IconButton>
        <View className="flex-1">
          <Text variant="title" numberOfLines={1}>
            {title}
          </Text>
          {subtitle ? (
            <Text variant="caption" className="text-text-muted" numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        {right ? <View className="shrink-0">{right}</View> : null}
      </View>
    </View>
  );
}
