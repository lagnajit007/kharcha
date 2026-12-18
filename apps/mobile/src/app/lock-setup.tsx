import { useEffect, useState } from "react";
import { ScrollView, Switch, View } from "react-native";
import * as LocalAuthentication from "expo-local-authentication";
import { router } from "expo-router";
import { isValidPin } from "@/lib/pin";
import { useLock } from "@/lock/lock";
import { FieldMessage, Button, Input, Text } from "@/components/ui/primitives";
import { Screen } from "@/components/ui/screen";

/** Choose a PIN (and optionally fingerprint/face) to turn on the app lock (A3). */
export default function LockSetup() {
  const { enable } = useLock();
  const [pin, setPin] = useState("");
  const [confirm, setConfirm] = useState("");
  const [canBio, setCanBio] = useState(false);
  const [bio, setBio] = useState(false);
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      const ok = (await LocalAuthentication.hasHardwareAsync()) && (await LocalAuthentication.isEnrolledAsync());
      setCanBio(ok);
      setBio(ok);
    })().catch(() => {});
  }, []);

  async function save() {
    if (!isValidPin(pin)) return setError("Use 4 to 6 digits");
    if (pin !== confirm) return setError("The PINs don't match");
    setSaving(true);
    try {
      await enable(pin, bio);
      router.back();
    } catch {
      setError("Couldn't turn on the lock. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Screen title="App lock" showSettings={false}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerClassName="gap-4 px-5 pb-10">
        <Text variant="caption">
          Kharcha will ask for this PIN when you open it. There’s no way to reset it without losing the data, so pick
          one you won’t forget.
        </Text>
        <Input
          label="PIN (4–6 digits)"
          value={pin}
          onChangeText={setPin}
          keyboardType="number-pad"
          secureTextEntry
          maxLength={6}
        />
        <Input
          label="Repeat PIN"
          value={confirm}
          onChangeText={setConfirm}
          keyboardType="number-pad"
          secureTextEntry
          maxLength={6}
        />
        {canBio && (
          <View className="flex-row items-center justify-between">
            <Text className="flex-1 pr-3">Unlock with fingerprint or face</Text>
            <Switch accessibilityLabel="Unlock with fingerprint or face" value={bio} onValueChange={setBio} />
          </View>
        )}
        {error && <FieldMessage error>{error}</FieldMessage>}
        <Button size="lg" onPress={save} loading={saving}>
          Turn on app lock
        </Button>
        <Button variant="tertiary" onPress={() => router.back()}>
          Not now
        </Button>
      </ScrollView>
    </Screen>
  );
}
