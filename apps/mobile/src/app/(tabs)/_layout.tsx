import { useCallback, useRef } from "react";
import { View } from "react-native";
import { Redirect, Tabs, router, usePathname } from "expo-router";
import { useQuery } from "@/db/provider";
import { getSetting } from "@/db/repo";
import { usePaymentsUi } from "@/components/payments/payments-ui";
import { BottomNavigation, type KharchaTab } from "@/components/navigation/BottomNavigation";
import { QuickAddScrollProvider } from "@/components/navigation/quick-add-scroll-context";
import { useMonthPeriod } from "@/components/period/month-period";
import { useMotion } from "@/theme/motion";

type BottomTabBarProps = Parameters<NonNullable<React.ComponentProps<typeof Tabs>["tabBar"]>>[0];

function TabBar({ state, onAdd, hidden }: BottomTabBarProps & { onAdd: () => void; hidden: boolean }) {
  const route = state.routes[state.index]?.name;
  const activeRoute: KharchaTab = route === "payments" || route === "items" ? route : "index";

  return (
    <BottomNavigation
      activeRoute={activeRoute}
      onNavigate={(name) => router.navigate(name === "index" ? "/" : (`/${name}` as "/payments" | "/items"))}
      onAdd={onAdd}
      hidden={hidden}
    />
  );
}

export default function TabsLayout() {
  const onboarded = useQuery((db) => getSetting(db, "onboarded", "0") === "1");
  const pathname = usePathname();
  const { openAdd, sheetOpen } = usePaymentsUi();
  const { sheetOpen: monthPickerOpen } = useMonthPeriod();
  const { reduced } = useMotion();
  const previousRoute = useRef(pathname);
  const noopScroll = useCallback(
    (_offsetY: number) => {
      previousRoute.current = pathname;
    },
    [pathname],
  );

  if (!onboarded) return <Redirect href="/welcome" />;

  return (
    <View className="flex-1 bg-canvas">
      <QuickAddScrollProvider value={noopScroll}>
        <Tabs
          screenOptions={{
            headerShown: false,
            lazy: false,
            animation: reduced ? "none" : "fade",
          }}
          tabBar={(props) => <TabBar {...props} onAdd={openAdd} hidden={sheetOpen || monthPickerOpen} />}
        >
          <Tabs.Screen name="index" />
          <Tabs.Screen name="payments" />
          <Tabs.Screen name="items" />
        </Tabs>
      </QuickAddScrollProvider>
    </View>
  );
}
