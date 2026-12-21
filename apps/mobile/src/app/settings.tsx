import { Alert, Linking, Pressable, ScrollView, useWindowDimensions, View } from "react-native";
import { lazy, Suspense, useState, type ReactNode } from "react";
import { router, type Href } from "expo-router";
import Constants from "expo-constants";
import { useDb, useQuery } from "@/db/provider";
import { deleteEverything, exportPaymentsCsv } from "@/db/backup";
import { countPayments, getSetting } from "@/db/repo";
import { istDayKey } from "@/lib/days";
import { formatBackupSettingsHint } from "@/lib/backup-record";
import { BETA_FEATURES } from "@/lib/features";
import { filesAvailable, saveDocumentFile } from "@/lib/files";
import { usePaymentsUi } from "@/components/payments/payments-ui";
import { TIMEOUT_CHOICES, useLock } from "@/lock/lock";
import { AI_RECEIPT_ENABLED_KEY, deleteGeminiApiKey } from "@/lib/ai-receipt";
import { clearNotificationQueue, setNotificationsEnabled } from "@/capture/notifications";
import { clearAllTransientCaptureState } from "@/capture/share";
import { stopBackgroundCapture, unregisterBackgroundCapture } from "@/capture/background";
import { hasSmsPermission, setSmsEnabled } from "@/capture/sms";
import { useCapture } from "@/capture/capture-provider";
import { usePurgeMessages } from "@/hooks/use-purge-messages";
import { useNow } from "@/hooks/use-now";
import { checkForKharchaUpdate, isVersionNewer } from "@/lib/updates";
import { KharchaMark } from "@/components/kharcha/brand-mark";
import {
  Bell,
  Download,
  House,
  Info,
  LayoutGrid,
  Lock,
  Palette,
  RefreshCw,
  Share2,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Store,
  Trash2,
} from "@/components/ui/icons";
import { AppSwitch, Button, Card, Chip, Divider, ListGroup, Text } from "@/components/ui/primitives";
import { RowLink } from "@/components/ui/RowLink";
import { Screen } from "@/components/ui/screen";
import { COMMON_COPY, SCREEN_COPY } from "@/i18n/strings";
import { useThemePreference } from "@/components/ui/theme";

function Row({
  label,
  hint,
  icon,
  onPress,
  right,
  destructive = false,
}: {
  label: string;
  hint?: string;
  icon?: ReactNode;
  onPress?: () => void;
  right?: ReactNode;
  destructive?: boolean;
}) {
  if (onPress && !right) {
    return <RowLink label={label} subtitle={hint} icon={icon} danger={destructive} onPress={onPress} />;
  }
  return (
    <Pressable
      accessibilityRole={onPress ? "button" : undefined}
      disabled={!onPress}
      onPress={onPress}
      className="min-h-[64px] flex-row items-center gap-3 px-4 py-3 active:bg-surface-muted/60"
    >
      {icon ? <View className="shrink-0">{icon}</View> : null}
      <View className="flex-1 gap-0.5">
        <Text className={destructive ? "font-sans-medium text-sindoor" : "font-sans-medium"}>{label}</Text>
        {hint && <Text variant="caption">{hint}</Text>}
      </View>
      {right}
    </Pressable>
  );
}

function SettingsGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View className="gap-1.5">
      <Text variant="label" className="px-1 text-text-muted">
        {title}
      </Text>
      <ListGroup>{children}</ListGroup>
    </View>
  );
}

/** Settings (PRD §7): app lock, capture, prompts & rules, shops, items, backup, CSV export & wipe. */
export default function Settings() {
  const [preview, setPreview] = useState(false);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const { db, mutate } = useDb();
  const purge = usePurgeMessages();
  const { notify } = usePaymentsUi();
  const { fontScale, width } = useWindowDimensions();
  const stackBackup = width / fontScale < 340;
  const { preference, setPreference } = useThemePreference();
  const lock = useLock();
  const capture = useCapture();
  const totalPayments = useQuery((d) => countPayments(d, {}));
  const aiEnabled = useQuery((db) => getSetting(db, AI_RECEIPT_ENABLED_KEY, "0") === "1");
  const lastBackupAt = useQuery((db) => Number(getSetting(db, "backup.lastAt", "0")));
  const lastBackupDest = useQuery((db) => getSetting(db, "backup.lastDestination", ""));
  const now = useNow();
  const appVersion = Constants.expoConfig?.version ?? "1.0.0";

  async function handleCheckForUpdates() {
    if (checkingUpdate) return;
    setCheckingUpdate(true);
    try {
      const update = await checkForKharchaUpdate();
      const currentVersion = Constants.expoConfig?.version ?? "0.1.0";
      if (!isVersionNewer(update.version, currentVersion)) {
        Alert.alert("You’re up to date", `Kharcha ${currentVersion} is the latest available version.`);
      } else {
        Alert.alert(
          `Kharcha ${update.version} is available`,
          update.apkUrl
            ? "Open the GitHub release page to review and download the signed APK."
            : "Open the GitHub release page for release details.",
          [
            { text: "Later", style: "cancel" },
            { text: "View release", onPress: () => void Linking.openURL(update.releaseUrl) },
          ],
        );
      }
    } catch (error) {
      Alert.alert("Could not check for updates", error instanceof Error ? error.message : "Try again later.");
    } finally {
      setCheckingUpdate(false);
    }
  }

  async function handleExportCsv() {
    if (!filesAvailable()) {
      Alert.alert("Unavailable here", "CSV export requires the Android native build.");
      return;
    }
    try {
      const csv = exportPaymentsCsv(db);
      const saved = await saveDocumentFile(`kharcha-payments-${istDayKey(Date.now())}.csv`, "text/csv", csv);
      if (saved) notify("Saved CSV export");
      else Alert.alert("CSV not saved", "No CSV file was saved. The save may have been cancelled; choose a location and try again.");
    } catch {
      Alert.alert("Could not save CSV", "Check storage permissions or free space and try again.");
    }
  }

  async function deleteAllKharchaData() {
    capture.stopCapture();
    stopBackgroundCapture();
    try {
      mutate((db) => {
        setSmsEnabled(db, false);
        setNotificationsEnabled(db, false);
      });
      await unregisterBackgroundCapture();
      clearNotificationQueue();
    } catch {
      Alert.alert(
        "Could not stop automatic capture",
        "Automatic capture has been switched off where possible, but Kharcha did not erase your records. Try again before deleting.",
      );
      return;
    }

    try {
      mutate((d) => deleteEverything(d));
    } catch {
      Alert.alert("Could not delete Kharcha data", "Your data may still be present. Nothing was reported as deleted.");
      return;
    }

    const cleanupFailures: string[] = [];
    try {
      await lock.disable();
    } catch {
      cleanupFailures.push("app-lock credential");
    }
    try {
      await deleteGeminiApiKey();
    } catch {
      cleanupFailures.push("saved AI key");
    }
    if (!clearAllTransientCaptureState()) {
      cleanupFailures.push("temporary files and notifications");
    }

    router.replace("/");
    if (cleanupFailures.length) {
      Alert.alert(
        "Kharcha data deleted with a cleanup issue",
        `Your records were erased, but Kharcha could not remove the ${cleanupFailures.join(" and ")}. You can try deleting Kharcha data again from Settings.`,
      );
      return;
    }
    notify("All Kharcha data erased");
  }

  function confirmDeleteAll() {
    Alert.alert(
      "Delete everything?",
      "All Kharcha payments, shops, rules, goals, and captured messages on this phone will be erased. Save an encrypted backup first if you want a copy. Files you exported separately will not be deleted.",
      [
        { text: "Keep my data", style: "cancel" },
        {
          text: "Delete everything",
          style: "destructive",
          onPress: () => void deleteAllKharchaData(),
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
    <Screen title={SCREEN_COPY.settings.title} subtitle={SCREEN_COPY.settings.subtitle} showSettings={false}>
      <ScrollView contentContainerClassName="gap-4 px-5 pb-10">
        <Card className={stackBackup ? "gap-3" : "flex-row items-center justify-between gap-3"}>
          <View className={stackBackup ? "gap-1" : "flex-1 gap-1"}>
            <Text variant="body-strong">Stored only on this phone</Text>
            <Text variant="caption">
              {totalPayments} {totalPayments === 1 ? "payment" : "payments"} · {lastBackupAt > 0 && Number.isFinite(lastBackupAt)
                ? formatBackupSettingsHint(lastBackupAt, lastBackupDest, now)
                : "No backup yet"}
            </Text>
          </View>
          <Button variant="secondary" size="md" onPress={() => router.push("/backup")}>
            Backup
          </Button>
        </Card>

        <SettingsGroup title="Appearance">
          <View className="flex-row items-center gap-3 px-4 pb-3 pt-4">
            <Palette size={20} className="text-neem" />
            <View className="flex-1 gap-0.5">
              <Text variant="body-strong">Theme</Text>
              <Text variant="caption">Choose how Kharcha looks on your device.</Text>
            </View>
          </View>
          <Divider className="ml-12 mr-4" />
          {([
            ["system", "System default", "Follows your device settings."],
            ["light", "Light", "Always use the light appearance."],
            ["dark", "Dark", "Always use the dark appearance."],
          ] as const).map(([value, label, hint]) => {
            const selected = preference === value;
            return (
              <Pressable
                key={value}
                accessibilityRole="radio"
                accessibilityLabel={`${label}. ${hint}`}
                accessibilityState={{ selected }}
                onPress={() => setPreference(value)}
                className="min-h-[64px] flex-row items-center gap-3 px-4 py-2 active:bg-surface-muted/60"
              >
                <View className={`h-5 w-5 items-center justify-center rounded-full border-2 ${selected ? "border-neem" : "border-text-faint"}`}>
                  {selected && <View className="h-2.5 w-2.5 rounded-full bg-lime" />}
                </View>
                <View className="flex-1 gap-0.5">
                  <Text className="font-sans-medium">{label}</Text>
                  <Text variant="caption">{hint}</Text>
                </View>
              </Pressable>
            );
          })}
        </SettingsGroup>

        <SettingsGroup title="App lock">
          <Row
            icon={<Lock size={20} className="text-neem" />}
            label="Lock Kharcha"
            hint="PIN or fingerprint; hides amounts in recent apps"
            right={
              <AppSwitch accessibilityLabel="Lock Kharcha" value={lock.settings.enabled} onValueChange={toggleLock} />
            }
          />
          {lock.settings.enabled && (
            <>
              <Divider className="ml-12 mr-4" />
              <Row
                label="Fingerprint or face"
                right={
                  <AppSwitch
                    accessibilityLabel="Fingerprint or face"
                    value={lock.settings.biometric}
                    onValueChange={lock.setBiometric}
                  />
                }
              />
              <Divider className="mx-4" />
              <View className="gap-2 px-4 py-3">
                <Text variant="label" className="text-text-muted">
                  Lock after leaving the app
                </Text>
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
              </View>
            </>
          )}
        </SettingsGroup>

        <SettingsGroup title="Capture">
          {BETA_FEATURES.smsCapture ? (
            <Row
              icon={<Smartphone size={20} className="text-neem" />}
              label="Bank SMS capture"
              hint={
                !capture.enabled
                  ? "Off · tap to read supported bank SMS on this phone"
                  : hasSmsPermission()
                    ? "On · reading supported bank SMS locally"
                    : "Permission missing · tap to fix or add manually"
              }
              onPress={() => router.push("/capture")}
            />
          ) : (
            <Row
              icon={<Smartphone size={20} className="text-neem" />}
              label="Bank SMS capture"
              hint="Not in this build. Add payments manually."
            />
          )}
          <Divider className="ml-12 mr-4" />
          <Row
            icon={<Bell size={20} className="text-neem" />}
            label="Prompts & auto-tag rules"
            hint="Tag notifications, quiet hours, and repeat rules"
            onPress={() => router.push("/prompts")}
          />
          {BETA_FEATURES.aiReceiptLookup && (
            <>
              <Divider className="ml-12 mr-4" />
              <Row
                icon={<Sparkles size={20} className="text-neem" />}
                label="AI receipt fallback"
                hint={aiEnabled ? "On: opt-in only when tapped, own key" : "Off: screenshots read only on this phone"}
                onPress={() => router.push("/ai-settings")}
              />
            </>
          )}
        </SettingsGroup>

        <SettingsGroup title="Your data">
          <Row
            icon={<Store size={20} className="text-neem" />}
            label="Shop names"
            hint="Rename shops or merge duplicates"
            onPress={() => router.push("/shops")}
          />
          <Divider className="ml-12 mr-4" />
          <Row
            icon={<LayoutGrid size={20} className="text-neem" />}
            label="Categories and items"
            hint="Add, rename, merge or archive"
            onPress={() => router.push("/manage-items")}
          />
          <Divider className="ml-12 mr-4" />
          <Row
            icon={<ShieldCheck size={20} className="text-neem" />}
            label="Backup and restore"
            hint={formatBackupSettingsHint(lastBackupAt, lastBackupDest, now)}
            onPress={() => router.push("/backup")}
          />
          {BETA_FEATURES.csvExport && (
            <>
              <Divider className="ml-12 mr-4" />
              <Row
                icon={<Download size={20} className="text-neem" />}
                label="Export to CSV"
                hint="Spreadsheet copy of every payment"
                onPress={handleExportCsv}
              />
            </>
          )}
        </SettingsGroup>

        <SettingsGroup title="Feedback & About">
          <View className="flex-row items-center gap-3 px-4 py-3.5">
            <KharchaMark size={40} />
            <View className="flex-1 gap-0.5">
              <Text variant="body-strong">Kharcha</Text>
              <Text variant="caption">Version {appVersion} · Offline &amp; encrypted</Text>
            </View>
          </View>
          <Divider className="ml-12 mr-4" />
          <Row
            icon={<Info size={20} className="text-neem" />}
            label="About Kharcha"
            hint="App scope, data storage and backup limits"
            onPress={() => router.push("/about" as Href)}
          />
          <Divider className="ml-12 mr-4" />
          <Row
            icon={<Share2 size={20} className="text-neem" />}
            label="Send feedback"
            hint="Report an issue or share an idea"
            onPress={() => router.push("/feedback" as Href)}
          />
          <Divider className="ml-12 mr-4" />
          <Row
            icon={<RefreshCw size={20} className="text-neem" />}
            label={checkingUpdate ? "Checking for updates…" : "Check for updates"}
            hint="Checks GitHub Releases only when you tap"
            onPress={checkingUpdate ? undefined : handleCheckForUpdates}
          />
          <Divider className="ml-12 mr-4" />
          <Row
            icon={<House size={20} className="text-neem" />}
            label={COMMON_COPY.replayIntro}
            hint="Show the 3-screen welcome walkthrough again"
            onPress={() => router.push("/welcome?replay=1" as Href)}
          />
        </SettingsGroup>

        {__DEV__ && Playground ? (
          <SettingsGroup title="Development">
            <Row label="Kharcha UI Studio" onPress={() => setPreview(true)} />
            {preview ? (
              <Suspense fallback={null}>
                <Playground onClose={() => setPreview(false)} />
              </Suspense>
            ) : null}
          </SettingsGroup>
        ) : null}
        <SettingsGroup title="Privacy centre">
          <View className="gap-2 px-4 py-4">
            <Text variant="body-strong">Stored on this phone</Text>
            <Text variant="caption">
              {BETA_FEATURES.smsCapture
                ? "With permission, Kharcha reads bank SMS and supported payment alerts on this phone. It keeps payment records and saved message text in an encrypted database."
                : "Kharcha keeps payment records in an encrypted database on this phone."}
            </Text>
            <Text variant="caption">Update checks contact GitHub without sending your payments. Files you export stay wherever you save them.</Text>
          </View>
          <Divider className="ml-12 mr-4" />
          <Row icon={<ShieldCheck size={20} className="text-neem" />} label="Delete stored messages" hint="Remove saved message text and keep payments" onPress={purge} />
          <Divider className="ml-12 mr-4" />
          <Row
            icon={<Trash2 size={20} className="text-sindoor" />}
            label="Delete everything"
            hint="Erase all payments and reset this phone's copy"
            destructive
            onPress={confirmDeleteAll}
          />
        </SettingsGroup>
      </ScrollView>
    </Screen>
  );
}

const Playground = __DEV__
  ? lazy(() => import("@/components/ui/playground").then((m) => ({ default: m.Playground })))
  : null;
