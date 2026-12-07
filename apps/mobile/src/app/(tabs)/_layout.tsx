import { useCallback, useRef } from "react";
import { Pressable, Text as RNText, View } from "react-native";
import { Redirect, Tabs, router, usePathname } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import { useQuery } from "@/db/provider";
import { getSetting } from "@/db/repo";
import { usePaymentsUi } from "@/components/payments/payments-ui";
import { ChartColumn, House, Plus, ReceiptText } from "@/components/ui/icons";
import { cn } from "@/components/ui/primitives";
import { QuickAddScrollProvider } from "@/components/navigation/quick-add-scroll-context";
import { useMotion } from "@/theme/motion";

const TABS = {
  index: { label: "Home", Icon: House },
  payments: { label: "Payments", Icon: ReceiptText },
  items: { label: "Items", Icon: ChartColumn },
} as const;

type BottomTabBarProps = Parameters<NonNullable<React.ComponentProps<typeof Tabs>["tabBar"]>>[0];

/**
 * Bottom navigation (§1.8): Home · Payments · [+] · Items.
 * Center + is a 56 dp lime circle docked inside the bar and visible on all three tabs.
 */
function TabBar({ state, onAdd }: BottomTabBarProps & { onAdd: () => void }) {
  const insets = useSafeAreaInsets();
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
            "h-7 w-12 items-center justify-center overflow-hidden rounded-full",
            focused ? "bg-lime-soft" : "bg-transparent",
          )}
        >
          <Icon size={20} strokeWidth={focused ? 2.1 : 1.75} className={focused ? "text-neem" : "text-text-muted"} />
        </View>
        <RNText
          numberOfLines={1}
          maxFontSizeMultiplier={1.25}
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
    <View className="border-t border-border bg-surface-raised" style={{ paddingBottom: Math.max(insets.bottom, 6) }}>
      <View className="min-h-[68px] flex-row items-center px-2">
        {tab("index")}
        {tab("payments")}
        <View className="items-center justify-center px-2">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Add payment"
            hitSlop={4}
            onPress={() => {
              Haptics.selectionAsync().catch(() => {});
              onAdd();
            }}
            className="h-14 w-14 items-center justify-center rounded-full bg-lime active:scale-[0.96] active:bg-lime-strong"
          >
            <Plus size={24} strokeWidth={2.5} className="text-on-lime" />
          </Pressable>
        </View>
        {tab("items")}
      </View>
    </View>
  );
}

export default function TabsLayout() {
  const onboarded = useQuery((db) => getSetting(db, "onboarded", "0") === "1");
  const pathname = usePathname();
  const { openAdd } = usePaymentsUi();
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
          tabBar={(props) => <TabBar {...props} onAdd={() => openAdd()} />}
        >
          <Tabs.Screen name="index" />
          <Tabs.Screen name="payments" />
          <Tabs.Screen name="items" />
        </Tabs>
      </QuickAddScrollProvider>
    </View>
  );
}
