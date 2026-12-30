import { useEffect, useState } from "react";
import { ScrollView, View } from "react-native";
import * as LocalAuthentication from "expo-local-authentication";
import { router, useLocalSearchParams } from "expo-router";
import { isValidPin } from "@/lib/pin";
import { useLock, verifyStoredPin } from "@/lock/lock";
import { AppSwitch, Button, Input, Text } from "@/components/ui/primitives";
import { Screen } from "@/components/ui/screen";
import { SCREEN_COPY } from "@/i18n/strings";

/** Choose a PIN (and optionally fingerprint/face) to turn on the app lock (A3). */
export default function LockSetup() {
  const { mode } = useLocalSearchParams<{ mode?: string }>();
  const isChange = mode === "change";
  const { enable, settings } = useLock();
  const [currentPin, setCurrentPin] = useState("");
  const [pin, setPin] = useState("");
  const [confirm, setConfirm] = useState("");
  const [canBio, setCanBio] = useState(false);
  const [bio, setBio] = useState(isChange ? settings.biometric : false);
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      const ok = (await LocalAuthentication.hasHardwareAsync()) && (await LocalAuthentication.isEnrolledAsync());
      setCanBio(ok);
    })().catch(() => {});
  }, []);

  async function save() {
    if (saving) return;
    if (isChange) {
      if (!isValidPin(currentPin)) return setError("Enter your current PIN first");
      const ok = await verifyStoredPin(currentPin).catch(() => false);
      if (!ok) return setError("Current PIN is incorrect");
    }
    if (!isValidPin(pin)) return setError("Use 4 to 6 digits");
    if (pin !== confirm) return setError("The PINs don't match");
    setError(undefined);
    setSaving(true);
    try {
      await enable(pin, canBio && bio);
      router.back();
    } catch {
      setError("Couldn't turn on the lock. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Screen
      title={isChange ? "Change PIN" : SCREEN_COPY.lockSetup.title}
      subtitle={isChange ? "Choose a new 4–6 digit PIN to unlock Kharcha" : SCREEN_COPY.lockSetup.subtitle}
      showSettings={false}
    >
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerClassName="gap-5 px-5 pt-2 pb-6">
        <Text variant="caption">
          Kharcha will ask for this PIN when you open it. If you forget it, use fingerprint or face unlock if enabled.
          Otherwise, reinstalling requires a backup to recover your payments. Changes since that backup will be lost.
        </Text>
        {isChange && (
          <Input
            label="Current PIN"
            value={currentPin}
            editable={!saving}
            onChangeText={(value) => {
              setError(undefined);
              setCurrentPin(value);
            }}
            keyboardType="number-pad"
            secureTextEntry
            maxLength={6}
          />
        )}
        <Input
          label="PIN (4–6 digits)"
          value={pin}
          editable={!saving}
          onChangeText={(value) => {
            setError(undefined);
            setPin(value);
          }}
          keyboardType="number-pad"
          secureTextEntry
          maxLength={6}
        />
        <Input
          label="Repeat PIN"
          value={confirm}
          editable={!saving}
          onChangeText={(value) => {
            setError(undefined);
            setConfirm(value);
          }}
          keyboardType="number-pad"
          secureTextEntry
          maxLength={6}
        />
        {canBio && (
          <View className="flex-row items-center justify-between gap-3">
            <Text className="flex-1">Unlock with fingerprint or face</Text>
            <AppSwitch
              disabled={saving}
              accessibilityLabel="Unlock with fingerprint or face"
              value={bio}
              onValueChange={setBio}
            />
          </View>
        )}
        {error && (
          <Text accessibilityRole="alert" accessibilityLiveRegion="polite" className="text-sindoor">
            {error}
          </Text>
        )}
        <Button size="lg" onPress={save} loading={saving}>
          {isChange ? "Save new PIN" : "Turn on app lock"}
        </Button>
        <Button disabled={saving} variant="tertiary" onPress={() => router.back()}>
          Not now
        </Button>
      </ScrollView>
    </Screen>
  );
}
