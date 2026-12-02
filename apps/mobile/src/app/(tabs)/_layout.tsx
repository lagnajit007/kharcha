import { Pressable, View } from "react-native";
import { Redirect, Tabs, router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQuery } from "@/db/provider";
import { getSetting } from "@/db/repo";
import { usePaymentsUi } from "@/components/payments/payments-ui";
import { ChartColumn, House, Plus, ReceiptText } from "@/components/ui/icons";
import { Text, cn } from "@/components/ui/primitives";

const TABS = {
  index: { label: "Home", Icon: House },
  payments: { label: "Payments", Icon: ReceiptText },
  items: { label: "Items", Icon: ChartColumn },
} as const;

type BottomTabBarProps = Parameters<NonNullable<React.ComponentProps<typeof Tabs>["tabBar"]>>[0];

/** Three tabs plus a floating + button (PRD v2 §7). */
function TabBar({ state }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const { openAdd } = usePaymentsUi();
  return (
    <View className="border-t border-border bg-surface" style={{ paddingBottom: insets.bottom }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Add a payment"
        onPress={() => openAdd()}
        className="absolute -top-[72px] right-5 h-14 w-14 items-center justify-center rounded-full bg-accent shadow-lg active:opacity-80"
      >
        <Plus size={28} className="text-accent-foreground" />
      </Pressable>
      <View className="h-16 flex-row">
        {state.routes.map((route, i) => {
          const tab = TABS[route.name as keyof typeof TABS];
          if (!tab) return null;
          const focused = state.index === i;
          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={tab.label}
              onPress={() =>
                router.navigate(route.name === "index" ? "/" : (`/${route.name}` as "/payments" | "/items"))
              }
              className="flex-1 items-center justify-center gap-1"
            >
              <tab.Icon size={22} className={focused ? "text-accent" : "text-secondary"} />
              <Text className={cn("text-sm font-semibold", focused ? "text-accent" : "text-secondary")}>
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export default function TabsLayout() {
  const onboarded = useQuery((db) => getSetting(db, "onboarded", "0") === "1");
  if (!onboarded) return <Redirect href="/welcome" />;
  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={(props) => <TabBar {...props} />}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="payments" />
      <Tabs.Screen name="items" />
    </Tabs>
  );
}
