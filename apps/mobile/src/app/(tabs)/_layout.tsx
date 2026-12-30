import { useState, useEffect } from "react";
import { AppState, Keyboard } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { Tabs, Redirect, router } from "expo-router";
import { Dock, DockFade, FilterVisibility } from "@/components/navigation/dock";
import { dimensions } from "@/components/ui/theme";
import { duration, easing, useMotion } from "@/theme/motion";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useQuery } from "@/db/provider";
import { getSetting } from "@/db/repo";
import { usePaymentsUi } from "@/components/payments/payments-ui";

const routes = ["index", "payments", "items"] as const;
const paths = ["/", "/payments", "/items"] as const;
const DOCK_HIDE_OFFSET = 120;

export default function TabsLayout() {
  const [filter, setFilter] = useState(false);
  const onboarded = useQuery((db) => getSetting(db, "onboarded", "0") === "1", [], ["settings"]);
  const insets = useSafeAreaInsets();
  const { reduced } = useMotion();

  const { openAdd, sheetOpen } = usePaymentsUi();
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  useEffect(() => {
    const showSub = Keyboard.addListener("keyboardDidShow", () => setKeyboardOpen(true));
    const hideSub = Keyboard.addListener("keyboardDidHide", () => setKeyboardOpen(false));
    const appSub = AppState.addEventListener("change", (next) => {
      if (next === "active" && !Keyboard.isVisible()) setKeyboardOpen(false);
    });
    return () => {
      showSub.remove();
      hideSub.remove();
      appSub.remove();
    };
  }, []);

  const dockHidden = keyboardOpen || sheetOpen || filter;
  const dockProgress = useSharedValue(dockHidden ? 0 : 1);

  useEffect(() => {
    if (reduced) {
      dockProgress.value = dockHidden ? 0 : 1;
      return;
    }
    dockProgress.value = withTiming(dockHidden ? 0 : 1, {
      duration: dockHidden ? duration.exit : duration.enter,
      easing: dockHidden ? easing.emphasizedAccel : easing.emphasizedDecel,
    });
  }, [dockHidden, dockProgress, reduced]);

  const dockAnimatedStyle = useAnimatedStyle(() => ({
    opacity: dockProgress.value,
    transform: [{ translateY: (1 - dockProgress.value) * DOCK_HIDE_OFFSET }],
  }));

  if (!onboarded) return <Redirect href="/welcome" />;

  return (
    <FilterVisibility.Provider value={setFilter}>
      <Tabs
        backBehavior="initialRoute"
        detachInactiveScreens={false}
        screenOptions={{ headerShown: false, animation: "none", freezeOnBlur: true }}
        tabBar={({ state }) => (
          <Animated.View
            pointerEvents={dockHidden ? "none" : "box-none"}
            accessibilityElementsHidden={dockHidden}
            importantForAccessibility={dockHidden ? "no-hide-descendants" : "auto"}
            style={[
              { position: "absolute", left: 0, right: 0, bottom: 0 },
              dockAnimatedStyle,
            ]}
          >
            <DockFade />
            <ViewSpacer bottom={insets.bottom + dimensions.clearance}>
              <Dock
                active={routes.indexOf(state.routes[state.index].name as (typeof routes)[number])}
                select={(i) => {
                  router.navigate(paths[i]);
                }}
                add={() => openAdd()}
              />
            </ViewSpacer>
          </Animated.View>
        )}
      >
        <Tabs.Screen name="index" />
        <Tabs.Screen name="payments" />
        <Tabs.Screen name="items" />
      </Tabs>
    </FilterVisibility.Provider>
  );
}

function ViewSpacer({ bottom, children }: { bottom: number; children: React.ReactNode }) {
  return (
    <Animated.View pointerEvents="box-none" style={{ paddingBottom: bottom }}>
      {children}
    </Animated.View>
  );
}
