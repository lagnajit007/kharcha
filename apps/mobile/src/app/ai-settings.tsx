import { useEffect, useState } from "react";
import { Alert, ScrollView, Switch, View } from "react-native";
import { useDb, useQuery } from "@/db/provider";
import { getSetting, setSetting } from "@/db/repo";
import {
  AI_RECEIPT_ENABLED_KEY,
  deleteGeminiApiKey,
  readGeminiApiKey,
  saveGeminiApiKey,
  testGeminiApiKey,
} from "@/lib/ai-receipt";
import { usePaymentsUi } from "@/components/payments/payments-ui";
import { Button, Input, Section, Text } from "@/components/ui/primitives";
import { Screen } from "@/components/ui/screen";

export default function AiSettingsScreen() {
  return __DEV__ ? <AiSettingsDevelopmentScreen /> : <AiSettingsUnavailableScreen />;
}

function AiSettingsUnavailableScreen() {
  function confirmRemove() {
    Alert.alert("Remove saved Gemini key?", "Kharcha won't use this key in the V1 release.", [
      { text: "Keep", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: async () => {
          try {
            await deleteGeminiApiKey();
            Alert.alert("Key removed", "The saved Gemini key was removed from this phone.");
          } catch {
            Alert.alert("Could not remove key", "The saved Gemini key is still on this phone.");
          }
        },
      },
    ]);
  }

  return (
    <Screen title="AI receipt fallback" showSettings={false}>
      <View className="gap-3 px-5">
        <Text>
          AI receipt reading isn&apos;t included in this Kharcha release. Receipt content won&apos;t be sent to Google.
          Any key saved earlier stays on this phone and is not used.
        </Text>
        <Button variant="destructive" onPress={confirmRemove}>
          Remove saved Gemini key
        </Button>
      </View>
    </Screen>
  );
}

function AiSettingsDevelopmentScreen() {
  const { mutate } = useDb();
  const { notify } = usePaymentsUi();
  const enabled = useQuery((db) => getSetting(db, AI_RECEIPT_ENABLED_KEY, "0") === "1");

  const [hasKey, setHasKey] = useState(false);
  const [draft, setDraft] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [statusNote, setStatusNote] = useState<string>();

  useEffect(() => {
    let active = true;
    readGeminiApiKey()
      .then((k) => {
        if (active) setHasKey(Boolean(k));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  async function saveAndTest() {
    setError(undefined);
    setStatusNote(undefined);
    const trimmed = draft.trim();
    if (!trimmed) {
      setError("Paste your Gemini API key first.");
      return;
    }
    setBusy(true);
    try {
      const check = await testGeminiApiKey(trimmed);
      if (check.ok) {
        await saveGeminiApiKey(trimmed);
        setHasKey(true);
        setDraft("");
        setStatusNote("Key verified and saved in Android Keystore.");
        mutate((db) => setSetting(db, AI_RECEIPT_ENABLED_KEY, "1"));
        notify("Gemini key saved");
      } else if (check.offline) {
        await saveGeminiApiKey(trimmed);
        setHasKey(true);
        setDraft("");
        setStatusNote("Saved in Android Keystore. Offline right now — verification will wait until online.");
      } else {
        setError(check.error);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not verify or store key securely.");
    } finally {
      setBusy(false);
    }
  }

  function confirmRemove() {
    Alert.alert("Remove Gemini key?", "Kharcha will erase the stored key and turn off AI receipt fallback.", [
      { text: "Keep", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: async () => {
          await deleteGeminiApiKey();
          setHasKey(false);
          setDraft("");
          setStatusNote(undefined);
          setError(undefined);
          mutate((db) => setSetting(db, AI_RECEIPT_ENABLED_KEY, "0"));
          notify("Gemini key removed");
        },
      },
    ]);
  }

  return (
    <Screen title="AI receipt fallback" showSettings={false}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerClassName="gap-3 px-5 pb-10">
        <Section title="On-device first">
          <Text variant="caption">
            Kharcha always reads screenshots offline on your phone first. Gemini fallback is off by default and stays
            inactive unless you turn it on and add your own API key.
          </Text>
          <Text variant="caption">
            Your key is stored only in Android Keystore (never in the SQLite database or backups). It is retrieved into
            memory and sent to Google only when you explicitly tap &ldquo;Improve with Gemini&rdquo; on a receipt.
          </Text>
        </Section>

        <Section title="Optional Gemini setup">
          <View className="flex-row items-center justify-between gap-3 py-1">
            <View className="flex-1 gap-0.5">
              <Text>Allow Gemini receipt fallback</Text>
              <Text variant="caption">{hasKey ? "Key saved in Android Keystore" : "No API key saved yet"}</Text>
            </View>
            <Switch
              accessibilityLabel="Allow Gemini receipt fallback"
              value={enabled}
              onValueChange={(on) => {
                if (on && !hasKey) {
                  setError("Save and verify a Gemini API key below before turning on AI fallback.");
                  return;
                }
                setError(undefined);
                mutate((db) => setSetting(db, AI_RECEIPT_ENABLED_KEY, on ? "1" : "0"));
              }}
            />
          </View>

          <Input
            label={hasKey ? "Replace Gemini API key" : "Gemini API key"}
            placeholder="Paste key from Google AI Studio"
            value={draft}
            onChangeText={setDraft}
            secureTextEntry={!showKey}
            autoCapitalize="none"
            autoCorrect={false}
            error={error}
          />

          <View className="flex-row items-center justify-between">
            <Button variant="tertiary" size="md" onPress={() => setShowKey((s) => !s)}>
              {showKey ? "Hide key" : "Show key"}
            </Button>
            {hasKey && (
              <Button variant="destructive" size="md" onPress={confirmRemove}>
                Remove key
              </Button>
            )}
          </View>

          {statusNote && <Text accessibilityLiveRegion="polite" className="text-label text-credit">{statusNote}</Text>}

          <Button variant="secondary" size="md" loading={busy} onPress={saveAndTest}>
            {busy ? "Checking key…" : "Save & test key"}
          </Button>
        </Section>
      </ScrollView>
    </Screen>
  );
}
