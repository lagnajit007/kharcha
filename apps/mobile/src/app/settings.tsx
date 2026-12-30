import { savePaymentsCsv } from "@/lib/save-payments-csv";
import { DeleteDataSheet } from "@/components/kharcha/delete-data-sheet";
import { Alert, Pressable, ScrollView, View } from "react-native";
import { lazy, Suspense, useState, type ReactNode } from "react";
import { router, type Href } from "expo-router";
import { useDb, useQuery } from "@/db/provider";
import { deleteEverything } from "@/db/backup";
import { getSetting } from "@/db/repo";
import { formatBackupSettingsHint } from "@/lib/backup-record";
import { BETA_FEATURES } from "@/lib/features";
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
import {
  Bell,
  Download,
  House,
  Info,
  LayoutGrid,
  Lock,
  Palette,
  Share2,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Store,
  Trash2,
} from "@/components/ui/icons";
import { AppSwitch, Chip, Divider, ListGroup, SegmentedControl, Text } from "@/components/ui/primitives";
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
      {icon ? <View className="size-10 shrink-0 items-center justify-center rounded-full bg-surface-muted">{icon}</View> : null}
      <View className="flex-1 gap-1">
        <Text className={destructive ? "font-sans-medium text-sindoor" : "font-sans-medium"}>{label}</Text>
        {hint && <Text variant="caption">{hint}</Text>}
      </View>
      {right}
    </Pressable>
  );
}

function SettingsGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View className="gap-2">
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
  const { db, mutate } = useDb();
  const purge = usePurgeMessages();
  const { notify } = usePaymentsUi();
  const { preference, setPreference } = useThemePreference();
  const lock = useLock();
  const capture = useCapture();
  const aiEnabled = useQuery((db) => getSetting(db, AI_RECEIPT_ENABLED_KEY, "0") === "1");
  const lastBackupAt = useQuery((db) => Number(getSetting(db, "backup.lastAt", "0")));
  const lastBackupDest = useQuery((db) => getSetting(db, "backup.lastDestination", ""));
  const now = useNow();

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

  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const toggleLock = (on: boolean) => {
    if (on) return router.push("/lock-setup");
    Alert.alert("Turn off app lock?", "Anyone holding your unlocked phone will be able to open Kharcha.", [
      { text: "Keep it on", style: "cancel" },
      { text: "Turn off", style: "destructive", onPress: () => lock.disable() },
    ]);
  };

  return (
    <Screen title={SCREEN_COPY.settings.title} subtitle={SCREEN_COPY.settings.subtitle} showSettings={false}>
      <ScrollView contentContainerClassName="gap-5 px-5 pt-2 pb-10">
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
          <Divider />
          <Row
            icon={<Bell size={20} className="text-neem" />}
            label="Prompts & auto-tag rules"
            hint="Tag notifications, quiet hours, and repeat rules"
            onPress={() => router.push("/prompts")}
          />
          {BETA_FEATURES.aiReceiptLookup && (
            <>
              <Divider />
              <Row
                icon={<Sparkles size={20} className="text-neem" />}
                label="AI receipt fallback"
                hint={aiEnabled ? "On: opt-in only when tapped, own key" : "Off: screenshots read only on this phone"}
                onPress={() => router.push("/ai-settings")}
              />
            </>
          )}
        </SettingsGroup>

        <SettingsGroup title="Privacy & security">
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
              <Divider />
              <Row
                label="Change PIN"
                hint="Replace your current app lock PIN"
                onPress={() => router.push({ pathname: "/lock-setup", params: { mode: "change" } })}
              />
              <Divider />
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
              <Divider />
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
          <Divider />
          <Row
            icon={<ShieldCheck size={20} className="text-neem" />}
            label="Backup and restore"
            hint={formatBackupSettingsHint(lastBackupAt, lastBackupDest, now)}
            onPress={() => router.push("/backup")}
          />
        </SettingsGroup>

        <SettingsGroup title="Appearance">
          <View className="gap-3 px-4 py-3.5">
            <View className="flex-row items-center gap-3">
              <Palette size={20} className="text-neem" />
              <Text variant="body-strong">Theme</Text>
            </View>
            <SegmentedControl
              options={[
                { value: "system", label: "System" },
                { value: "light", label: "Light" },
                { value: "dark", label: "Dark" },
              ]}
              value={preference}
              onChange={setPreference}
            />
          </View>
        </SettingsGroup>

        <SettingsGroup title="Your data">
          <Row
            icon={<Store size={20} className="text-neem" />}
            label="Shop names"
            hint="Rename shops or merge duplicates"
            onPress={() => router.push("/shops")}
          />
          <Divider />
          <Row
            icon={<LayoutGrid size={20} className="text-neem" />}
            label="Categories and items"
            hint="Add, rename, merge or archive"
            onPress={() => router.push("/manage-items")}
          />
          {BETA_FEATURES.csvExport && (
            <>
              <Divider />
              <Row
                icon={<Download size={20} className="text-neem" />}
                label="Export to CSV"
                hint="Spreadsheet copy of every payment"
                onPress={() => void savePaymentsCsv(db, notify)}
              />
            </>
          )}
        </SettingsGroup>

        <SettingsGroup title="About & feedback">
          <Row
            icon={<Info size={20} className="text-neem" />}
            label="About Kharcha"
            hint="App scope, data storage and backup limits"
            onPress={() => router.push("/about" as Href)}
          />
          <Divider />
          <Row
            icon={<Share2 size={20} className="text-neem" />}
            label="Send feedback"
            hint="Report an issue or share an idea"
            onPress={() => router.push("/feedback" as Href)}
          />
          <Divider />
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
          <View className="gap-1.5 px-4 py-4">
            <Text variant="body-strong">Stored on this phone</Text>
            <Text variant="caption">
              {BETA_FEATURES.smsCapture
                ? "With permission, Kharcha reads bank SMS and payment alerts on this phone and keeps all records in an encrypted local database."
                : "Kharcha keeps all payment records in an encrypted database on this phone, and exported files stay where you save them."}
            </Text>
          </View>
          <Divider />
          <Row icon={<ShieldCheck size={20} className="text-neem" />} label="Delete stored messages" hint="Remove saved message text and keep payments" onPress={purge} />
          <Divider />
          <Row
            icon={<Trash2 size={20} className="text-sindoor" />}
            label="Delete everything"
            hint="Erase all payments and reset this phone's copy"
            destructive
            onPress={() => setConfirmingDelete(true)}
          />
        </SettingsGroup>
      </ScrollView>
      {confirmingDelete && (
        <DeleteDataSheet
          onCancel={() => setConfirmingDelete(false)}
          onConfirm={() => {
            setConfirmingDelete(false);
            void deleteAllKharchaData();
          }}
        />
      )}
    </Screen>
  );
}

const Playground = __DEV__
  ? lazy(() => import("@/components/ui/playground").then((m) => ({ default: m.Playground })))
  : null;
