import { OverviewWash } from "./overview-wash";
import type { ReactNode } from "react";
import { View, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useCanGoBack } from "expo-router";
import { ChevronLeft, Settings } from "@/components/ui/icons";
import { IconButton, Text, cn } from "@/components/ui/primitives";

/** Page frame: title, optional center accessory, top-right Settings action (PRD §7), consistent px-5 chrome, and safe-area edge handling. */
export function Screen({
  overview = false,
  title,
  children,
  showSettings = true,
  showBack = !showSettings,
  headerInset,
  headerVertical,
  settingsAlertDot = false,
  headerCenter,
  headerRight,
  subtitle,
  headerBrand,
  lowercaseTitle = false,
  bottomInset = true,
}: {
  overview?: boolean;
  title: string;
  children: ReactNode;
  showSettings?: boolean;
  showBack?: boolean;
  headerInset?: number;
  headerVertical?: number;
  settingsAlertDot?: boolean;
  headerCenter?: ReactNode;
  headerRight?: ReactNode;
  subtitle?: string;
  headerBrand?: ReactNode;
  lowercaseTitle?: boolean;
  /** Keep true on Stack routes to clear Android 3-button / gesture navigation bars; false on tab screens & sticky-footer routes. */
  bottomInset?: boolean;
}) {
  const canGoBack = useCanGoBack();
  const { width, fontScale } = useWindowDimensions();
  const separate = !!headerCenter && width < 380 + 100 * fontScale;
  return (
    <SafeAreaView edges={bottomInset ? ["top", "bottom"] : ["top"]} className="flex-1 bg-canvas">
      {overview && <OverviewWash />}
      <View
        className="min-h-16 flex-row items-center justify-between gap-2 px-5"
        style={
          headerInset === undefined ? undefined : { paddingHorizontal: headerInset, paddingVertical: headerVertical }
        }
      >
        {showBack && (
          <IconButton
            outlined
            label={canGoBack ? "Go back" : "Go to Home"}
            onPress={() => (canGoBack ? router.back() : router.replace("/"))}
          >
            <ChevronLeft size={24} className="text-text" />
          </IconButton>
        )}
        {headerBrand ? (
          <View className="shrink-0">{headerBrand}</View>
        ) : (
          <Text
            accessibilityRole="header"
            variant="screen-title"
            className={cn(headerCenter ? "shrink" : "flex-1", lowercaseTitle && "tracking-tight")}
            numberOfLines={fontScale > 1.2 ? undefined : showSettings ? 1 : 2}
          >
            {title}
          </Text>
        )}
        {!separate && headerCenter}
        {headerRight}
        {showSettings && (
          <IconButton
            outlined
            label={settingsAlertDot ? "Settings, SMS capture off" : "Settings"}
            onPress={() => router.navigate("/settings")}
          >
            <View>
              <Settings size={22} className="text-text" />
              {settingsAlertDot && (
                <View className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-[1.5px] border-canvas bg-haldi" />
              )}
            </View>
          </IconButton>
        )}
      </View>
      {separate && <View className="min-h-16 flex-row px-5">{headerCenter}</View>}
      {subtitle && (
        <Text variant="caption" className="px-5 pb-3 pt-1 text-text-muted">
          {subtitle}
        </Text>
      )}
      {children}
    </SafeAreaView>
  );
}
