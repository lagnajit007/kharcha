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

/**
 * Bottom navigation (DESIGN_RULES §5, DESIGN.md §6): 3 equal-width primary destinations
 * (Home, Payments, Items). Quick Add is a separate FAB positioned above the bar.
 */
function TabBar({ state }: BottomTabBarProps) {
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
        onPress={() => router.navigate(name === "index" ? "/" : (`/${name}` as "/payments" | "/items"))}
        className="min-h-14 flex-1 items-center justify-center gap-1"
      >
        <View className={cn("h-6 w-16 items-center justify-center rounded-full", focused && "bg-lime")}>
          <Icon size={20} strokeWidth={1.75} className={focused ? "text-on-lime" : "text-text-muted"} />
        </View>
        <Text variant="label" className={focused ? "text-neem" : "text-text-muted"}>
          {label}
        </Text>
      </Pressable>
    );
  };
  return (
    <View className="border-t border-border bg-surface" style={{ paddingBottom: insets.bottom }}>
      <View className="h-18 flex-row items-center">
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
  const { openAdd } = usePaymentsUi();
  if (!onboarded) return <Redirect href="/welcome" />;
  return (
    <View className="flex-1">
      <Tabs screenOptions={{ headerShown: false }} tabBar={(props) => <TabBar {...props} />}>
        <Tabs.Screen name="index" />
        <Tabs.Screen name="payments" />
        <Tabs.Screen name="items" />
      </Tabs>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Add a payment"
        onPress={() => openAdd()}
        style={{ bottom: insets.bottom + 84 }}
        className="absolute right-5 h-14 w-14 items-center justify-center rounded-full bg-lime shadow-md shadow-neem/20 active:scale-[0.98] active:bg-lime-strong"
      >
        <Plus size={26} strokeWidth={2} className="text-on-lime" />
      </Pressable>
    </View>
  );
}
