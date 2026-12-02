import { Alert, Pressable, ScrollView, Switch, View } from "react-native";
import { router } from "expo-router";
import { useDb, useQuery } from "@/db/provider";
import { deleteEverything, exportPaymentsCsv } from "@/db/backup";
import { getSetting, setSetting } from "@/db/repo";
import { istDayKey } from "@/lib/days";
import { filesAvailable, saveDocumentFile } from "@/lib/files";
import { usePaymentsUi } from "@/components/payments/payments-ui";
import { TIMEOUT_CHOICES, useLock } from "@/lock/lock";
import { useCapture } from "@/capture/capture-provider";
import { LOGO_DISCOVERY_SETTING } from "@/merchants/discovery/queue";
import { Chip, Section, Text } from "@/components/ui/primitives";
import { Screen } from "@/components/ui/screen";
import { ChevronRight } from "@/components/ui/icons";

function Row({
  label,
  hint,
  onPress,
  right,
}: {
  label: string;
  hint?: string;
  onPress?: () => void;
  right?: React.ReactNode;
}) {
  return (
    <Pressable
      accessibilityRole={onPress ? "button" : undefined}
      disabled={!onPress}
      onPress={onPress}
      className="min-h-12 flex-row items-center gap-3 py-2 active:opacity-70"
    >
      <View className="flex-1">
        <Text>{label}</Text>
        {hint && <Text variant="caption">{hint}</Text>}
      </View>
      {right ?? (onPress && <ChevronRight size={18} className="text-text-muted" />)}
    </Pressable>
  );
}

/** Settings (PRD §7): app lock, capture, prompts & rules, shops, items, backup, CSV export & wipe. */
export default function Settings() {
  const { db, mutate } = useDb();
  const { notify } = usePaymentsUi();
  const lock = useLock();
  const capture = useCapture();
  const logosEnabled = useQuery((db) => getSetting(db, LOGO_DISCOVERY_SETTING, "0") === "1");

  async function handleExportCsv() {
    if (!filesAvailable()) {
      notify("CSV export requires the Android native build");
      return;
    }
    try {
      const csv = exportPaymentsCsv(db);
      const saved = await saveDocumentFile(`kharcha-payments-${istDayKey(Date.now())}.csv`, "text/csv", csv);
      if (saved) notify("Saved CSV export");
    } catch {
      notify("Couldn't save CSV file");
    }
  }

  function confirmDeleteAll() {
    Alert.alert(
      "Delete everything?",
      "All payments, shops, rules, goals, and captured messages on this phone will be erased. Save an encrypted backup first if you want a copy.",
      [
        { text: "Keep my data", style: "cancel" },
        {
          text: "Delete everything",
          style: "destructive",
          onPress: async () => {
            mutate((d) => deleteEverything(d));
            if (lock.settings.enabled) await lock.disable();
            notify("All data erased");
            router.replace("/");
          },
        },
      ],
    );
  }

  const toggleLock = (on: boolean) => {
    if (on) return router.push("/lock-setup");
    Alert.alert("Turn off app lock?", "Anyone holding your unlocked phone will be able to open Kharcha.", [
      { text: "Keep it on", style: "cancel" },
      { text: "Turn off", style: "destructive", onPress: () => lock.disable() },
    ]);
  };

  return (
    <Screen title="Settings" showSettings={false}>
      <ScrollView contentContainerClassName="gap-3 px-4 pb-10">
        <Section title="App lock">
          <Row
            label="Lock Kharcha"
            hint="PIN or fingerprint; hides amounts in recent apps"
            right={
              <Switch accessibilityLabel="Lock Kharcha" value={lock.settings.enabled} onValueChange={toggleLock} />
            }
          />
          {lock.settings.enabled && (
            <>
              <Row
                label="Fingerprint or face"
                right={
                  <Switch
                    accessibilityLabel="Fingerprint or face"
                    value={lock.settings.biometric}
                    onValueChange={lock.setBiometric}
                  />
                }
              />
              <Text variant="label">Lock after leaving the app</Text>
              <View className="flex-row flex-wrap gap-2">
                {TIMEOUT_CHOICES.map((c) => (
                  <Chip
                    key={c.ms}
                    label={c.label}
                    selected={lock.settings.timeoutMs === c.ms}
                    onPress={() => lock.setTimeoutMs(c.ms)}
                  />
                ))}
              </View>
            </>
          )}
        </Section>

        <Section title="Capture">
          <Row
            label="Automatic capture"
            hint={
              capture.enabled && capture.notificationsEnabled
                ? "On: bank SMS and UPI alerts"
                : capture.enabled
                  ? "On: reading bank SMS"
                  : capture.notificationsEnabled
                    ? "On: reading UPI alerts"
                    : "Off: read payments from bank SMS or UPI alerts"
            }
            onPress={() => router.push("/capture")}
          />
          <Row
            label="Prompts & auto-tag rules"
            hint="Tag notifications, quiet hours, and repeat rules"
            onPress={() => router.push("/prompts")}
          />
        </Section>

        <Section title="Your data">
          <Row
            label="Shop names"
            hint="Rename shops or merge duplicates from bank SMS"
            onPress={() => router.push("/shops")}
          />
          <Row
            label="Merchant logos"
            hint="Fetch verified brand icons when online; payment details never leave this phone"
            right={
              <Switch
                accessibilityLabel="Merchant logos"
                value={logosEnabled}
                onValueChange={(on) => mutate((db) => setSetting(db, LOGO_DISCOVERY_SETTING, on ? "1" : "0"))}
              />
            }
          />
          <Row
            label="Categories and items"
            hint="Add, rename, merge or archive"
            onPress={() => router.push("/manage-items")}
          />
          <Row
            label="Backup and restore"
            hint="Save or restore a password-locked .kharcha file"
            onPress={() => router.push("/backup")}
          />
          <Row label="Export to CSV" hint="Spreadsheet copy of every payment" onPress={handleExportCsv} />
        </Section>

        <Section title="Danger zone">
          <Row
            label="Delete everything"
            hint="Erase all payments and reset this phone's copy"
            onPress={confirmDeleteAll}
          />
        </Section>

        <Text variant="caption" className="text-center">
          Kharcha keeps everything on this phone, encrypted. Nothing is sent anywhere.
        </Text>
      </ScrollView>
    </Screen>
  );
}
