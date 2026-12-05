import { useCallback, useEffect, useRef, useState } from "react";
import { Keyboard, Pressable, Text as RNText, View } from "react-native";
import { Redirect, Tabs, router, usePathname } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import { useQuery } from "@/db/provider";
import { getSetting } from "@/db/repo";
import { usePaymentsUi } from "@/components/payments/payments-ui";
import { ChartColumn, House, Plus, ReceiptText } from "@/components/ui/icons";
import { cn } from "@/components/ui/primitives";
import { useThemeColors } from "@/components/ui/theme";
import { QuickAddScrollProvider } from "@/components/navigation/quick-add-scroll-context";

const TABS = {
  index: { label: "Home", Icon: House },
  payments: { label: "Payments", Icon: ReceiptText },
  items: { label: "Items", Icon: ChartColumn },
} as const;

type BottomTabBarProps = Parameters<NonNullable<React.ComponentProps<typeof Tabs>["tabBar"]>>[0];

/**
 * Bottom navigation (DESIGN_RULES §5, UX Redesign §4): 3 equal-width destinations
 * (Home, Payments, Items) using primary green for active state and neutral secondary text when inactive.
 */
function TabBar({ state }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const tab = (name: keyof typeof TABS) => {
    const i = state.routes.findIndex((r) => r.name === name);
    if (i < 0) return null;
    const { label, Icon } = TABS[name];
    const focused = state.index === i;
    return (
      <Pressable
        key={name}
        accessibilityRole="tab"
        accessibilityState={{ selected: focused }}
        accessibilityLabel={label}
        onPress={() => {
          if (focused) return;
          Haptics.selectionAsync().catch(() => {});
          router.navigate(name === "index" ? "/" : (`/${name}` as "/payments" | "/items"));
        }}
        className="min-h-14 flex-1 items-center justify-center gap-1 py-1 active:opacity-80"
      >
        <View
          className={cn(
            "h-7 w-14 items-center justify-center overflow-hidden rounded-full",
            focused ? "bg-lime" : "bg-transparent",
          )}
        >
          <Icon size={20} strokeWidth={focused ? 2.1 : 1.75} className={focused ? "text-on-lime" : "text-text-muted"} />
        </View>
        <RNText
          className={cn(
            "text-[12px] leading-[16px]",
            focused ? "font-sans-bold text-neem" : "font-sans-semibold text-text-muted",
          )}
        >
          {label}
        </RNText>
      </Pressable>
    );
  };
  return (
    <View className="border-t border-border bg-surface" style={{ paddingBottom: Math.max(insets.bottom, 6) }}>
      <View className="min-h-[64px] flex-row items-center px-2">
        {tab("index")}
        {tab("payments")}
        {tab("items")}
      </View>
    </View>
  );
}

export default function TabsLayout() {
  const onboarded = useQuery((db) => getSetting(db, "onboarded", "0") === "1");
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const { openAdd, sheetOpen } = usePaymentsUi();
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [compactFabState, setCompactFabState] = useState({ route: pathname, compact: false });
  const previousScrollY = useRef(0);
  const previousRoute = useRef(pathname);
  const showFab = pathname === "/" || pathname === "/payments";
  const compactFab = compactFabState.route === pathname && compactFabState.compact;

  const reportScrollY = useCallback((offsetY: number) => {
    if (previousRoute.current !== pathname) {
      previousRoute.current = pathname;
      previousScrollY.current = 0;
    }
    const delta = offsetY - previousScrollY.current;
    if (offsetY <= 16 || delta <= -4) setCompactFabState({ route: pathname, compact: false });
    else if (delta >= 4) setCompactFabState({ route: pathname, compact: true });
    previousScrollY.current = Math.max(0, offsetY);
  }, [pathname]);

  useEffect(() => {
    const showSub = Keyboard.addListener("keyboardDidShow", () => setKeyboardOpen(true));
    const hideSub = Keyboard.addListener("keyboardDidHide", () => setKeyboardOpen(false));
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  if (!onboarded) return <Redirect href="/welcome" />;
  const hideFab = !showFab || sheetOpen || keyboardOpen;

  return (
    <View className="flex-1 bg-canvas">
      <QuickAddScrollProvider value={reportScrollY}>
        <Tabs screenOptions={{ headerShown: false }} tabBar={(props) => <TabBar {...props} />}>
          <Tabs.Screen name="index" />
          <Tabs.Screen name="payments" />
          <Tabs.Screen name="items" />
        </Tabs>
      </QuickAddScrollProvider>
      {!hideFab && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add payment"
          onPress={() => {
            Haptics.selectionAsync().catch(() => {});
            openAdd();
          }}
          style={{ bottom: Math.max(insets.bottom, 6) + 80, elevation: 4 }}
          className={`absolute right-5 h-[52px] items-center justify-center rounded-full bg-lime active:scale-[0.96] active:bg-lime-strong ${compactFab ? "w-[52px]" : "flex-row gap-2.5 px-5"}`}
        >
          <Plus size={22} strokeWidth={2.1} className="text-neem" />
          {!compactFab && <RNText className="font-sans-bold text-label text-neem">Add payment</RNText>}
        </Pressable>
      )}
    </View>
  );
}
