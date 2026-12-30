import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { AppState, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { PressableScale } from "@/components/ui/PressableScale";
import * as Crypto from "expo-crypto";
import * as LocalAuthentication from "expo-local-authentication";
import * as ScreenCapture from "expo-screen-capture";
import * as SecureStore from "expo-secure-store";
import { Delete, Fingerprint } from "@/components/ui/icons";
import { KharchaMark } from "@/components/kharcha/brand-mark";
import { useDb, useQuery } from "@/db/provider";
import { getSetting, setSetting } from "@/db/repo";
import { createPinRecord, readyToCheck, verifyPin, type PinRecord } from "@/lib/pin";
import {
  EMPTY_PIN_THROTTLE,
  monotonicNowMs,
  nextThrottleState,
  pinCooldownLabel,
  parseThrottleState,
  reconcileThrottleState,
  remainingDelayMs,
} from "@/lib/pin-throttle";
import { Button, Text, cn } from "@/components/ui/primitives";

const PIN_KEY = "kharcha.lock.pin";
const PIN_THROTTLE_KEY = "kharcha.lock.pin-throttle";
export const TIMEOUT_CHOICES = [
  { label: "Immediately", ms: 0 },
  { label: "After 1 minute", ms: 60_000 },
  { label: "After 5 minutes", ms: 300_000 },
];

export type LockSettings = { enabled: boolean; biometric: boolean; timeoutMs: number };

type Ctx = {
  settings: LockSettings;
  enable: (pin: string, biometric: boolean) => Promise<void>;
  disable: () => Promise<void>;
  setBiometric: (on: boolean) => void;
  setTimeoutMs: (ms: number) => void;
};
const LockContext = createContext<Ctx | null>(null);
export const useLock = () => {
  const ctx = useContext(LockContext);
  if (!ctx) throw new Error("useLock outside LockProvider");
  return ctx;
};

async function readPin(): Promise<PinRecord | null> {
  const raw = await SecureStore.getItemAsync(PIN_KEY);
  return raw ? (JSON.parse(raw) as PinRecord) : null;
}

/** Verifies the stored app-lock PIN (used before allowing PIN replacement in Settings). */
export async function verifyStoredPin(candidate: string): Promise<boolean> {
  const record = await readPin();
  if (!record) return false;
  return verifyPin(candidate, record);
}

/**
 * App lock (A3): off by default; PIN or fingerprint/face; locks after the chosen time in the
 * background. While on, FLAG_SECURE hides amounts from the recent-apps preview and screenshots.
 */
export function LockProvider({
  children,
  splashSettled = true,
}: {
  children: ReactNode;
  splashSettled?: boolean;
}) {
  const { mutate } = useDb();
  const settings = useQuery<LockSettings>((db) => ({
    enabled: getSetting(db, "lock.enabled", "0") === "1",
    biometric: getSetting(db, "lock.biometric", "0") === "1",
    timeoutMs: Number(getSetting(db, "lock.timeoutMs", "60000")),
  }));
  const [locked, setLocked] = useState(settings.enabled);
  const [covered, setCovered] = useState(false);
  const backgroundedAt = useRef<number | null>(null);
  const unlock = useCallback(() => setLocked(false), []);

  useEffect(() => {
    if (settings.enabled) ScreenCapture.preventScreenCaptureAsync("lock").catch(() => {});
    else ScreenCapture.allowScreenCaptureAsync("lock").catch(() => {});
  }, [settings.enabled]);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (!settings.enabled) return;
      if (state === "active") {
        ScreenCapture.preventScreenCaptureAsync("lock").catch(() => {});
        setCovered(false);
        const away = backgroundedAt.current;
        backgroundedAt.current = null;
        if (away !== null && Date.now() - away >= settings.timeoutMs) setLocked(true);
      } else {
        setCovered(true);
        if (state === "background" && backgroundedAt.current === null) backgroundedAt.current = Date.now();
      }
    });
    return () => sub.remove();
  }, [settings.enabled, settings.timeoutMs]);

  const enable = useCallback(
    async (pin: string, biometric: boolean) => {
      const record = createPinRecord(pin, await Crypto.getRandomBytesAsync(16));
      await SecureStore.deleteItemAsync(PIN_THROTTLE_KEY);
      await SecureStore.setItemAsync(PIN_KEY, JSON.stringify(record), {
        keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
      });
      mutate((db) => {
        setSetting(db, "lock.enabled", "1");
        setSetting(db, "lock.biometric", biometric ? "1" : "0");
      });
    },
    [mutate],
  );

  const disable = useCallback(async () => {
    await SecureStore.deleteItemAsync(PIN_KEY);
    await SecureStore.deleteItemAsync(PIN_THROTTLE_KEY);
    mutate((db) => {
      setSetting(db, "lock.enabled", "0");
      setSetting(db, "lock.biometric", "0");
    });
    setLocked(false);
  }, [mutate]);

  const value: Ctx = {
    settings,
    enable,
    disable,
    setBiometric: (on) => mutate((db) => setSetting(db, "lock.biometric", on ? "1" : "0")),
    setTimeoutMs: (ms) => mutate((db) => setSetting(db, "lock.timeoutMs", String(ms))),
  };

  const hidden = settings.enabled && (locked || covered);

  return (
    <LockContext.Provider value={value}>
      {/* While locked or covered, screen readers must not reach the amounts underneath. display:none hides react-native-screens fragments on Android without unmounting React state. */}
      <View
        className="flex-1"
        collapsable={false}
        style={hidden ? { display: "none" } : undefined}
        importantForAccessibility={hidden ? "no-hide-descendants" : "auto"}
        accessibilityElementsHidden={hidden}
      >
        {children}
      </View>
      {settings.enabled && locked && (
        <LockScreen biometric={settings.biometric} splashSettled={splashSettled} onUnlock={unlock} />
      )}
      {settings.enabled && covered && !locked && <View className="absolute inset-0 bg-canvas" style={ON_TOP} />}
    </LockContext.Provider>
  );
}

// Native screens (react-native-screens) are elevated on Android; without this the overlay draws beneath them.
const ON_TOP = { zIndex: 1000, elevation: 1000 } as const;

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "bio", "0", "del"] as const;

function LockScreen({
  biometric,
  splashSettled = true,
  onUnlock,
}: {
  biometric: boolean;
  splashSettled?: boolean;
  onUnlock: () => void;
}) {
  const [pin, setPin] = useState("");
  const [pinLength, setPinLength] = useState(6);
  const [error, setError] = useState<string>();
  const [showHelp, setShowHelp] = useState(false);
  const [remainingMs, setRemainingMs] = useState(0);

  useEffect(() => {
    readPin()
      .then((record) => {
        if (record?.length && record.length >= 4 && record.length <= 6) {
          setPinLength(record.length);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const update = async () => {
      const now = monotonicNowMs();
      const parsed = parseThrottleState(await SecureStore.getItemAsync(PIN_THROTTLE_KEY));
      const { state, changed } = reconcileThrottleState(parsed, now);
      if (changed) {
        await SecureStore.setItemAsync(PIN_THROTTLE_KEY, JSON.stringify(state));
      }
      setRemainingMs(remainingDelayMs(state, now));
    };
    const refresh = () => update().catch(() => setError("Couldn't check the retry time. Try again."));
    void refresh();
    const timer = setInterval(refresh, 1000);
    return () => clearInterval(timer);
  }, []);

  const tryBiometric = useCallback(async () => {
    try {
      const ok = (await LocalAuthentication.hasHardwareAsync()) && (await LocalAuthentication.isEnrolledAsync());
      if (!ok) return setError("Fingerprint or face unlock isn't available. Enter your PIN instead.");
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: "Unlock Kharcha",
        cancelLabel: "Use PIN",
        disableDeviceFallback: true,
      });
      if (result.success) onUnlock();
      else if (result.error === "lockout") setError("Too many biometric attempts. Use your PIN.");
      else if (result.error === "not_enrolled" || result.error === "not_available")
        setError("Biometrics aren't available. Use your PIN.");
    } catch {
      setError("Fingerprint or face unlock couldn't start. Enter your PIN instead.");
    }
  }, [onUnlock]);

  useEffect(() => {
    if (!biometric || !splashSettled) return;
    const timer = setTimeout(() => void tryBiometric(), 0);
    return () => clearTimeout(timer);
  }, [biometric, splashSettled, tryBiometric]);

  // The digits live in a ref so fast taps never build on a stale render, and taps made while a
  // (blocking) check runs are ignored instead of being queued onto the old PIN.
  const entered = useRef("");
  const checking = useRef(false);
  const show = (value: string) => {
    entered.current = value;
    setPin(value);
  };

  async function press(key: (typeof KEYS)[number]) {
    if (checking.current) return;
    if (key === "bio") return tryBiometric();
    if (remainingMs > 0) return;
    if (key === "del") return show(entered.current.slice(0, -1));
    const next = (entered.current + key).slice(0, 6);
    show(next);
    setError(undefined);
    if (next.length < 4) return;
    checking.current = true;
    try {
      const record = await readPin();
      if (!record) {
        setError("Kharcha couldn't read the saved PIN. Reopen the app and try again.");
        show("");
        return;
      }
      if (!readyToCheck(next, record)) return;
      await new Promise((r) => setTimeout(r, 16)); // let the last dot paint before the check
      const now = monotonicNowMs();
      const parsed = parseThrottleState(await SecureStore.getItemAsync(PIN_THROTTLE_KEY));
      const { state: throttle, changed } = reconcileThrottleState(parsed, now);
      if (changed) {
        await SecureStore.setItemAsync(PIN_THROTTLE_KEY, JSON.stringify(throttle));
      }
      if (remainingDelayMs(throttle, now) > 0) {
        show("");
        return;
      }
      if (verifyPin(next, record)) {
        await SecureStore.setItemAsync(PIN_THROTTLE_KEY, JSON.stringify(EMPTY_PIN_THROTTLE));
        setRemainingMs(0);
        return onUnlock();
      }
      // A wrong PIN of the stored length, or 6 digits for older records, starts over.
      if (record.length || next.length === 6) {
        show("");
        const updated = nextThrottleState(throttle, monotonicNowMs());
        await SecureStore.setItemAsync(PIN_THROTTLE_KEY, JSON.stringify(updated));
        const delay = remainingDelayMs(updated, monotonicNowMs());
        setRemainingMs(delay);
        setError(delay > 0 ? undefined : "Wrong PIN. Try again.");
      }
    } catch {
      show("");
      setError("Kharcha couldn't check that PIN. Reopen the app and try again.");
    } finally {
      checking.current = false;
    }
  }

  return (
    <SafeAreaView className="absolute inset-0 bg-canvas" style={ON_TOP}>
      <ScrollView contentContainerClassName="grow items-center justify-center gap-4 px-5 py-6">
        <View className="items-center gap-3">
          <KharchaMark size={56} />
          <Text variant="title">Unlock Kharcha</Text>
          <Text variant="caption" className="text-center">Your spending data stays encrypted on this phone.</Text>
          <View accessible className="flex-row gap-3" accessibilityLabel={`${pin.length} of ${pinLength} digits entered`}>
            {Array.from({ length: pinLength }, (_, i) => (
              <View key={i} className={cn("h-3 w-3 rounded-full", i < pin.length ? "bg-lime" : "bg-surface-muted")} />
            ))}
          </View>
          {/* Space is kept for the message so the keypad doesn't jump. */}
          <Text
            accessibilityLiveRegion={remainingMs > 0 ? "none" : "polite"}
            className="min-h-6 text-center text-sindoor"
          >
            {pinCooldownLabel(remainingMs) || error || ""}
          </Text>
        </View>
        <View className="w-full max-w-72 gap-2">
          {[0, 3, 6, 9].map((start) => (
            <View key={start} className="flex-row gap-2">
              {KEYS.slice(start, start + 3).map((k) => (
                <PressableScale
                  haptic
                  key={k}
                  accessibilityRole="button"
                  accessibilityLabel={k === "del" ? "Delete digit" : k}
                  accessibilityElementsHidden={k === "bio"}
                  importantForAccessibility={k === "bio" ? "no" : "auto"}
                  disabled={k === "bio" || remainingMs > 0}
                  onPress={() => press(k)}
                  className={cn(
                    "min-h-14 flex-1 items-center justify-center rounded-full bg-surface-muted active:bg-border",
                    k === "bio" && "opacity-0",
                  )}
                >
                  {k === "bio" ? null : k === "del" ? (
                    <Delete size={26} className="text-text" />
                  ) : (
                    <Text variant="title">{k}</Text>
                  )}
                </PressableScale>
              ))}
            </View>
          ))}
        </View>
        {biometric && (
          <Button
            variant="secondary"
            className="w-full max-w-72"
            onPress={() => press("bio")}
            icon={<Fingerprint size={22} strokeWidth={1.75} className="text-neem" />}
          >
            Use biometrics
          </Button>
        )}
        <Button variant="tertiary" size="md" onPress={() => setShowHelp((s) => !s)}>
          Forgot PIN?
        </Button>
        {showHelp && (
          <Text variant="caption" className="text-center">
            {biometric ? "Try your fingerprint or face first. " : ""}Kharcha cannot reset this PIN while locked. Without the PIN
            {biometric ? " or biometrics" : ""}, your only recovery is to reinstall Kharcha and restore an encrypted
            backup. Any changes made since that backup will be lost.
          </Text>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
