import { useMotionEnabled } from "@/components/ui/motion";
import "../global.css";
import { useEffect } from "react";
import { ActivityIndicator, View } from "react-native";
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
import { DatabaseProvider, useDb } from "@/db/provider";
import { LockProvider } from "@/lock/lock";
import { PaymentsUiProvider } from "@/components/payments/payments-ui";
import { CaptureProvider } from "@/capture/capture-provider";
import { Text } from "@/components/ui/primitives";
import { ShieldCheck, Wallet } from "@/components/ui/icons";
import { ThemeProvider, useThemeColors } from "@/components/ui/theme";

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
      <ShieldCheck size={32} className="text-sindoor" />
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
  const colors = useThemeColors();
  return (
    <View
      className="flex-1 items-center justify-center gap-4 bg-canvas px-8"
      accessibilityRole="progressbar"
      accessibilityLabel="Opening Kharcha"
    >
      <HideSplash />
      <View className="h-14 w-14 items-center justify-center rounded-card bg-lime-soft">
        <Wallet size={26} className="text-neem" />
      </View>
      <Text variant="heading" className="text-center">
        Opening Kharcha
      </Text>
      <Text variant="caption" className="text-center">
        Getting your encrypted data ready on this phone.
      </Text>
      <ActivityIndicator color={colors.neem} />
    </View>
  );
}

function FontLoadingScreen() {
  const colors = useThemeColors();
  return (
    <View className="flex-1 items-center justify-center gap-4 bg-canvas px-8">
      <HideSplash />
      <Text variant="heading" className="text-center">
        Opening Kharcha
      </Text>
      <Text variant="caption" className="text-center">
        Preparing the app on this phone.
      </Text>
      <ActivityIndicator color={colors.neem} />
    </View>
  );
}

function AppStack() {
  const colors = useThemeColors();
  const motion = useMotionEnabled();
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: motion ? "slide_from_right" : "none",
        contentStyle: { backgroundColor: colors.canvas },
      }}
    >
      <Stack.Screen name="welcome" options={{ animation: motion ? "fade" : "none" }} />
      <Stack.Screen name="tag/[id]" options={{ animation: "none" }} />
    </Stack>
  );
}
function ThemedApplication() {
  const { db } = useDb();
  return (
    <ThemeProvider db={db}>
      <HideSplash />
      <LockProvider>
        <CaptureProvider>
          <BottomSheetModalProvider>
            <PaymentsUiProvider>
              <AppStack />
              <PortalHost />
            </PaymentsUiProvider>
          </BottomSheetModalProvider>
        </CaptureProvider>
      </LockProvider>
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
      <DatabaseProvider
        renderLoading={() => <LoadingScreen />}
        renderError={(reason) => <ErrorScreen reason={reason} />}
      >
        <ThemedApplication />
      </DatabaseProvider>
    </GestureHandlerRootView>
  );
}
