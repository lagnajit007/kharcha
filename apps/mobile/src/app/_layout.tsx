import "../global.css";
import { useEffect } from "react";
import { View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as SplashScreen from "expo-splash-screen";
import {
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  Inter_800ExtraBold,
  useFonts,
} from "@expo-google-fonts/inter";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { BottomSheetModalProvider } from "@gorhom/bottom-sheet";
import { PortalHost } from "@rn-primitives/portal";
import * as Haptics from "expo-haptics";
import { DatabaseProvider, useDb, useQuery } from "@/db/provider";
import { getSetting, setSetting } from "@/db/repo";
import { LockProvider } from "@/lock/lock";
import { PaymentsUiProvider } from "@/components/payments/payments-ui";
import { CaptureProvider } from "@/capture/capture-provider";
import { Skeleton } from "@/components/ui/Skeleton";
import { Illustration } from "@/components/kharcha/illustrations";
import { Spinner, Text } from "@/components/ui/primitives";
import { useDelayedLoading } from "@/hooks/use-delayed-loading";
import { ThemeProvider } from "@/components/ui/theme";
import { HIDE_AMOUNTS_KEY, HideAmountsProvider } from "@/components/ui/hide-amounts";
import { MonthPeriodProvider } from "@/components/period/month-period";

SplashScreen.preventAutoHideAsync().catch(() => {});

function HideSplash() {
  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {});
  }, []);
  return null;
}

const ERRORS = {
  encryption: {
    title: "Encryption isn't available",
    body: "This build can't encrypt your data, so Kharcha won't open it. Install the official build of Kharcha.",
  },
  key: {
    title: "Your data can't be unlocked",
    body: "The key that protects Kharcha's data on this phone is missing, so the data can't be read. Reinstall Kharcha and restore an encrypted backup.",
  },
  other: {
    title: "Kharcha couldn't start",
    body: "Something went wrong opening your data. Close Kharcha and open it again.",
  },
} as const;

function ErrorScreen({ reason }: { reason: keyof typeof ERRORS }) {
  return (
    <View className="flex-1 items-center justify-center gap-3 bg-canvas px-8">
      <HideSplash />
      <Illustration name="genericError" size={120} />
      <Text variant="title" className="text-center">
        {ERRORS[reason].title}
      </Text>
      <Text variant="caption" className="text-center">
        {ERRORS[reason].body}
      </Text>
    </View>
  );
}

function LoadingScreen() {
  const showSkeleton = useDelayedLoading(true);
  return (
    <SafeAreaView
      edges={["top", "bottom"]}
      className="flex-1 bg-canvas"
      accessibilityRole="progressbar"
      accessibilityLabel="Opening Kharcha"
    >
      <HideSplash />
      {showSkeleton ? <Skeleton.Home /> : null}
    </SafeAreaView>
  );
}

function FontLoadingScreen() {
  return (
    <View className="flex-1 items-center justify-center bg-canvas">
      <HideSplash />
      <Spinner size={20} />
    </View>
  );
}

function DbHideAmounts({ children }: { children: React.ReactNode }) {
  const { mutate } = useDb();
  const hidden = useQuery((db) => getSetting(db, HIDE_AMOUNTS_KEY, "0") === "1");
  const toggle = () => {
    Haptics.selectionAsync()?.catch?.(() => {});
    mutate((db) => setSetting(db, HIDE_AMOUNTS_KEY, hidden ? "0" : "1"));
  };
  return <HideAmountsProvider value={{ hidden, toggle }}>{children}</HideAmountsProvider>;
}

function ThemedApplication() {
  const { db } = useDb();
  return (
    <ThemeProvider db={db}>
      <DbHideAmounts>
        <HideSplash />
        <LockProvider>
          <CaptureProvider>
            <BottomSheetModalProvider>
              <MonthPeriodProvider>
                <PaymentsUiProvider>
                  <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: "transparent" } }} />
                  <PortalHost />
                </PaymentsUiProvider>
              </MonthPeriodProvider>
            </BottomSheetModalProvider>
          </CaptureProvider>
        </LockProvider>
      </DbHideAmounts>
    </ThemeProvider>
  );
}

export default function RootLayout() {
  // DESIGN.md §3: Inter 500–800, bundled with the app (no network). The splash stays until they load.
  const [fontsLoaded, fontError] = useFonts({ Inter_500Medium, Inter_600SemiBold, Inter_700Bold, Inter_800ExtraBold });
  if (!fontsLoaded && !fontError) {
    return (
      <GestureHandlerRootView className="flex-1">
        <StatusBar style="auto" />
        <FontLoadingScreen />
      </GestureHandlerRootView>
    );
  }
  return (
    <GestureHandlerRootView className="flex-1">
      <StatusBar style="auto" />
      <DatabaseProvider renderLoading={() => <LoadingScreen />} renderError={(reason) => <ErrorScreen reason={reason} />}>
        <ThemedApplication />
      </DatabaseProvider>
    </GestureHandlerRootView>
  );
}
