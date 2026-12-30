import { BrandLockup } from "@/components/kharcha/brand-lockup";
import { KharchaRupeeMark } from "@/components/kharcha/brand-mark";
import { BrandSplashOverlay, SPLASH_MARK_SIZE } from "@/components/kharcha/brand-splash";
import "../global.css";
import { useCallback, useEffect, useState } from "react";
import { Appearance, ScrollView, useColorScheme, View } from "react-native";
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
import { useMotionEnabled } from "@/components/ui/motion";
import { SpringControls } from "@/components/ui/PressableSpring";
import { Button, Text } from "@/components/ui/primitives";
import { THEME_COLORS, ThemeProvider } from "@/components/ui/theme";
import { HIDE_AMOUNTS_KEY, HideAmountsProvider } from "@/components/ui/hide-amounts";
import { MonthPeriodProvider } from "@/components/period/month-period";

SplashScreen.preventAutoHideAsync().catch(() => {});
try {
  SplashScreen.setOptions?.({ duration: 0, fade: false });
} catch {
  // Ignore when native splash module is unavailable.
}

function StartupSignal({ onSettled }: { onSettled: () => void }) {
  useEffect(() => {
    onSettled();
  }, [onSettled]);
  return null;
}

const ERRORS = {
  encryption: {
    title: "Encryption isn't available",
    body: "This build can't encrypt your data, so Kharcha won't open it. Install the official build of Kharcha.",
  },
  key: {
    title: "Your data can't be unlocked",
    body: "The key that protects Kharcha's data on this phone is missing, so the data can't be read. Check whether you have an encrypted backup.",
  },
  other: {
    title: "Kharcha couldn't start",
    body: "Something went wrong opening your data. Try again. Your data has not been reset.",
  },
} as const;

function ErrorScreen({ reason, retry }: { reason: keyof typeof ERRORS; retry: () => void }) {
  return (
    <SafeAreaView className="flex-1 bg-canvas">
      <ScrollView contentContainerClassName="grow items-center justify-center gap-3 px-5 py-6">
        <BrandLockup showBadge={false} />
        <Illustration name="genericError" size={120} />
        <Text variant="title" className="text-center">
          {ERRORS[reason].title}
        </Text>
        <Text variant="caption" className="text-center">
          {ERRORS[reason].body}
        </Text>
        <View className="w-full gap-3 pt-3">
          <Button onPress={retry}>Try again</Button>
          <Text variant="caption" className="text-center">
            Keep Kharcha installed and avoid clearing app storage while troubleshooting.
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function LoadingScreen() {
  return (
    <SafeAreaView
      edges={["top", "bottom"]}
      className="flex-1 bg-canvas"
      accessibilityRole="progressbar"
      accessibilityLabel="Opening Kharcha"
    >
      <Skeleton.Home />
    </SafeAreaView>
  );
}

function FontLoadingScreen({ dark }: { dark: boolean }) {
  const palette = THEME_COLORS[dark ? "dark" : "light"];
  return (
    <View
      className="flex-1 items-center justify-center"
      style={{ backgroundColor: dark ? palette.canvas : palette.lime }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <KharchaRupeeMark size={SPLASH_MARK_SIZE} color={dark ? palette.lime : palette.onLime} />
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

function ThemedApplication({
  initialDark,
  splashDismissed,
  onSettled,
}: {
  initialDark: boolean;
  splashDismissed: boolean;
  onSettled: () => void;
}) {
  const { db } = useDb();
  const motion = useMotionEnabled();
  const dark = useColorScheme() === "dark";
  const statusBarStyle = splashDismissed ? (dark ? "light" : "dark") : initialDark ? "light" : "dark";
  const activeCanvas = THEME_COLORS[splashDismissed ? (dark ? "dark" : "light") : initialDark ? "dark" : "light"].canvas;
  return (
    <ThemeProvider db={db}>
      <DbHideAmounts>
        <StartupSignal onSettled={onSettled} />
        <LockProvider splashSettled={splashDismissed}>
          <CaptureProvider>
            <SpringControls.Provider value>
              <BottomSheetModalProvider>
                <MonthPeriodProvider>
                  <PaymentsUiProvider>
                    <Stack
                      screenOptions={{
                        headerShown: false,
                        statusBarStyle,
                        contentStyle: { backgroundColor: activeCanvas },
                        animation: motion ? "slide_from_right" : "none",
                      }}
                    >
                      <Stack.Screen name="(tabs)" options={{ animation: "none" }} />
                      <Stack.Screen name="welcome" options={{ animation: motion ? "fade" : "none" }} />
                      <Stack.Screen name="recap" options={{ animation: motion ? "fade_from_bottom" : "none" }} />
                      <Stack.Screen name="owed" options={{ animation: motion ? "slide_from_right" : "none" }} />
                      <Stack.Screen name="share" options={{ animation: motion ? "fade_from_bottom" : "none" }} />
                      <Stack.Screen name="lock-setup" options={{ animation: motion ? "fade_from_bottom" : "none" }} />
                      <Stack.Screen name="backup" options={{ animation: motion ? "fade_from_bottom" : "none" }} />
                    </Stack>
                    <PortalHost />
                  </PaymentsUiProvider>
                </MonthPeriodProvider>
              </BottomSheetModalProvider>
            </SpringControls.Provider>
          </CaptureProvider>
        </LockProvider>
      </DbHideAmounts>
    </ThemeProvider>
  );
}

export default function RootLayout() {
  // DESIGN.md §3: Inter 500–800, bundled with the app (no network). The splash stays until they load.
  const [fontsLoaded, fontError] = useFonts({ Inter_500Medium, Inter_600SemiBold, Inter_700Bold, Inter_800ExtraBold });
  const [initialDark] = useState(() => Appearance.getColorScheme() === "dark");
  const [startupReady, setStartupReady] = useState(false);
  const [splashDismissed, setSplashDismissed] = useState(false);

  const markStartupReady = useCallback(() => setStartupReady(true), []);
  const handleSplashDismissed = useCallback(() => setSplashDismissed(true), []);

  if (!fontsLoaded && !fontError) {
    return (
      <GestureHandlerRootView className="flex-1">
        <StatusBar style={initialDark ? "light" : "dark"} />
        <FontLoadingScreen dark={initialDark} />
      </GestureHandlerRootView>
    );
  }
  return (
    <GestureHandlerRootView className="flex-1">
      <StatusBar style={splashDismissed ? "auto" : initialDark ? "light" : "dark"} />
      <DatabaseProvider
        renderLoading={() => (splashDismissed ? <LoadingScreen /> : null)}
        renderError={(reason, retry) => (
          <>
            <StartupSignal onSettled={markStartupReady} />
            <ErrorScreen reason={reason} retry={retry} />
          </>
        )}
      >
        <ThemedApplication
          initialDark={initialDark}
          splashDismissed={splashDismissed}
          onSettled={markStartupReady}
        />
      </DatabaseProvider>
      {!splashDismissed ? (
        <BrandSplashOverlay
          dark={initialDark}
          startupReady={startupReady}
          onDismissed={handleSplashDismissed}
        />
      ) : null}
    </GestureHandlerRootView>
  );
}
