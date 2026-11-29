import type { ReactNode } from "react";
import { Pressable, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { Settings } from "@/components/ui/icons";
import { Text } from "@/components/ui/primitives";

/** Page frame: title, the settings (profile) button top-right (PRD §7), and a themed background. */
export function Screen({
  title,
  children,
  showSettings = true,
}: {
  title: string;
  children: ReactNode;
  showSettings?: boolean;
}) {
  return (
    <SafeAreaView edges={["top"]} className="flex-1 bg-background">
      <View className="h-14 flex-row items-center justify-between px-5">
        <Text variant="title">{title}</Text>
        {showSettings && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Settings"
            onPress={() => router.push("/settings")}
            className="h-11 w-11 items-center justify-center rounded-full active:bg-muted"
          >
            <Settings size={22} className="text-foreground" />
          </Pressable>
        )}
      </View>
      {children}
    </SafeAreaView>
  );
}
