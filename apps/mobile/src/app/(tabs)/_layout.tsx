import { useState, useEffect } from "react";
import { AppState, Keyboard, View } from "react-native";
import { Tabs, Redirect, router } from "expo-router";
import { Dock, DockFade, FilterVisibility } from "@/components/navigation/dock";
import { dimensions } from "@/components/ui/theme";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useQuery } from "@/db/provider";
import { getSetting } from "@/db/repo";
import { usePaymentsUi } from "@/components/payments/payments-ui";
const routes = ["index", "payments", "items"] as const;
const paths = ["/", "/payments", "/items"] as const;
export default function TabsLayout() {
  const [filter, setFilter] = useState(false);
  const onboarded = useQuery((db) => getSetting(db, "onboarded", "0") === "1");
  const insets = useSafeAreaInsets();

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

  if (!onboarded) return <Redirect href="/welcome" />;

  return (
    <FilterVisibility.Provider value={setFilter}>
      <Tabs
        backBehavior="initialRoute"
        detachInactiveScreens={false}
        screenOptions={{ headerShown: false, animation: "none", freezeOnBlur: true }}
        tabBar={({ state }) =>
          keyboardOpen || sheetOpen || filter ? null : (
            <View
              pointerEvents="box-none"
              style={{ position: "absolute", left: 0, right: 0, bottom: 0 }}
            >
              <DockFade />
              <View pointerEvents="box-none" style={{ paddingBottom: insets.bottom + dimensions.clearance }}>
                <Dock
                  active={routes.indexOf(state.routes[state.index].name as (typeof routes)[number])}
                  select={(i) => {
                    router.navigate(paths[i]);
                  }}
                  add={() => openAdd()}
                />
              </View>
            </View>
          )
        }
      >
        <Tabs.Screen name="index" />
        <Tabs.Screen name="payments" />
        <Tabs.Screen name="items" />
      </Tabs>
    </FilterVisibility.Provider>
  );
}
