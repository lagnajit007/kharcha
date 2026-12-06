import type { ReactNode } from "react";
import { Pressable, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { Settings } from "@/components/ui/icons";
import { Text, cn } from "@/components/ui/primitives";

/** Page frame: title, optional center accessory, top-right Settings action (PRD §7), consistent px-5 chrome, and safe-area edge handling. */
export function Screen({
  title,
  children,
  showSettings = true,
  settingsAlertDot = false,
  headerCenter,
  headerBrand,
  lowercaseTitle = false,
  bottomInset = true,
}: {
  title: string;
  children: ReactNode;
  showSettings?: boolean;
  settingsAlertDot?: boolean;
  headerCenter?: ReactNode;
  headerBrand?: ReactNode;
  lowercaseTitle?: boolean;
  /** Keep true on Stack routes to clear Android 3-button / gesture navigation bars; false on tab screens & sticky-footer routes. */
  bottomInset?: boolean;
}) {
  return (
    <SafeAreaView edges={bottomInset ? ["top", "bottom"] : ["top"]} className="flex-1 bg-canvas">
      <View className="h-14 flex-row items-center justify-between gap-2 px-5">
        {headerBrand ? (
          <View className="shrink-0">{headerBrand}</View>
        ) : (
          <Text
            variant="title"
            className={cn(headerCenter ? "shrink" : "flex-1", lowercaseTitle && "tracking-tight")}
            numberOfLines={1}
          >
            {title}
          </Text>
        )}
        {headerCenter}
        {showSettings && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={settingsAlertDot ? "Settings, SMS capture off" : "Settings"}
            hitSlop={6}
            onPress={() => router.navigate("/settings")}
            className="h-12 w-12 items-center justify-center rounded-full active:bg-surface-muted"
          >
            <View>
              <Settings size={22} className="text-text" />
              {settingsAlertDot && (
                <View className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-[1.5px] border-canvas bg-haldi" />
              )}
            </View>
          </Pressable>
        )}
      </View>
      {children}
    </SafeAreaView>
  );
}
