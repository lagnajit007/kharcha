import type { ReactNode } from "react";
import { Pressable, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { Settings } from "@/components/ui/icons";
import { Text } from "@/components/ui/primitives";

/** Page frame: title, top-right Settings action (PRD §7), consistent px-5 chrome, and safe-area edge handling. */
export function Screen({
  title,
  children,
  showSettings = true,
  bottomInset = true,
}: {
  title: string;
  children: ReactNode;
  showSettings?: boolean;
  /** Keep true on Stack routes to clear Android 3-button / gesture navigation bars; false on tab screens & sticky-footer routes. */
  bottomInset?: boolean;
}) {
  return (
    <SafeAreaView edges={bottomInset ? ["top", "bottom"] : ["top"]} className="flex-1 bg-canvas">
      <View className="h-14 flex-row items-center justify-between px-5">
        <Text variant="title" className="flex-1" numberOfLines={1}>
          {title}
        </Text>
        {showSettings && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Settings"
            hitSlop={6}
            onPress={() => router.navigate("/settings")}
            className="h-12 w-12 items-center justify-center rounded-full active:bg-surface-muted"
          >
            <Settings size={22} className="text-text" />
          </Pressable>
        )}
      </View>
      {children}
    </SafeAreaView>
  );
}
