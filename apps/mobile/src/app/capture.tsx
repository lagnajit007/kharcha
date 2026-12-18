import {needsRestrictedSettingsHelp} from "@/lib/notification-help";
import { useState } from "react";
import { Alert, Platform, Pressable, ScrollView, View } from "react-native";
import { router } from "expo-router";
import { useDb, useQuery } from "@/db/provider";
import { countUnrecognised, getSetting, purgeMessageText } from "@/db/repo";
import { LAST_PROCESSED_KEY } from "@/capture/ingest";
import { useCapture } from "@/capture/capture-provider";
import { unregisterBackgroundCapture } from "@/capture/background";
import {
  IMPORT_CHOICES,
  SMS_IMPORT_DAYS_KEY,
  batteryRestricted,
  hasSmsPermission,
  openBatterySettings,
  requestSmsPermission,
  setSmsEnabled,
  smsAvailable,
} from "@/capture/sms";
import {
  notificationCaptureAvailable,
  openAppInfoSettings,
  openNotificationSettings,
  requestNotificationRebind,
  setNotificationsEnabled,
} from "@/capture/notifications";
import { importBankStatementCsv } from "@/capture/statement";
import { filesAvailable, pickDocumentFile } from "@/lib/files";
import { usePaymentsUi } from "@/components/payments/payments-ui";
import { dayLabel, formatTime, istDayKey } from "@/lib/days";
import { BETA_FEATURES } from "@/lib/features";
import { useNow } from "@/hooks/use-now";
import { AppSwitch, Button, Card, Chip, Divider, Section, Spinner, Text, TextButton, cn } from "@/components/ui/primitives";
import { Screen } from "@/components/ui/screen";
import { SCREEN_COPY } from "@/i18n/strings";
import { ChevronDown, ChevronRight, ShieldCheck, Smartphone } from "@/components/ui/icons";

function StatusPill({ label, tone }: { label: string; tone: "good" | "warn" | "bad" | "muted" }) {
  const pillClass =
    tone === "good"
      ? "bg-lime-soft"
      : tone === "warn"
        ? "bg-haldi-soft"
        : tone === "bad"
          ? "bg-sindoor-soft"
          : "bg-surface-muted";
  const textClass =
    tone === "good"
      ? "text-neem"
      : tone === "warn"
        ? "text-text"
        : tone === "bad"
          ? "text-sindoor"
          : "text-text-muted";
  return (
    <View className={cn("rounded-full px-2.5 py-1", pillClass)}>
      <Text variant="label" className={textClass}>
        {label}
      </Text>
    </View>
  );
}

const SAMPLE = "Dear UPI user A/C X1234 debited by 20.00 on date 25Nov25 trf to TEA STALL Refno 512345678901 -SBI";
const READ = [
  ["Amount", "₹20"],
  ["Paid to", "Tea Stall"],
  ["Account", "SBI ••1234"],
  ["Reference", "512345678901"],
] as const;

/** Automatic capture (PRD B1, B2): what gets read, the import range, then on/off and status. */
export default function Capture() {
  const { mutate } = useDb();
  const { notify } = usePaymentsUi();
  const capture = useCapture();
  const now = useNow();
  const [importingCsv, setImportingCsv] = useState(false);
  const days = useQuery((db) => Number(getSetting(db, SMS_IMPORT_DAYS_KEY, "90")));
  const lastProcessed = useQuery((db) => Number(getSetting(db, LAST_PROCESSED_KEY, "0")));
  const unrecognised = useQuery(countUnrecognised);
  const [denied, setDenied] = useState(false);
  const [range, setRange] = useState<number>(days);
  const [showTroubleshooting, setShowTroubleshooting] = useState(false);
  const restricted = capture.enabled && batteryRestricted();

  if (!BETA_FEATURES.smsCapture) {
    return (
      <Screen title="Bank SMS capture" subtitle={SCREEN_COPY.capture.subtitle} showSettings={false}>
        <View className="px-5">
          <Text>Bank SMS capture is not in this beta. Add payments manually.</Text>
        </View>
      </Screen>
    );
  }

  async function turnOn() {
    const ok = await requestSmsPermission();
    if (!ok) return setDenied(true);
    setDenied(false);
    mutate((db) => setSmsEnabled(db, true, range));
    // The provider starts the first import once capture is on.
  }

  function turnOff() {
    Alert.alert("Turn off automatic capture?", "Payments already captured stay. New bank SMS won't be read.", [
      { text: "Keep it on", style: "cancel" },
      {
        text: "Turn off",
        style: "destructive",
        onPress: () => {
          mutate((db) => setSmsEnabled(db, false));
          unregisterBackgroundCapture().catch(() => {});
        },
      },
    ]);
  }

  function purge() {
    Alert.alert(
      "Delete stored messages?",
      "Payments stay. Kharcha keeps the text of bank SMS only so it can re-read them after an update; without it, unrecognised messages can't be fixed later.",
      [
        { text: "Keep them", style: "cancel" },
        { text: "Delete", style: "destructive", onPress: () => mutate(purgeMessageText) },
      ],
    );
  }

  if (!smsAvailable()) {
    return (
      <Screen title={SCREEN_COPY.capture.title} subtitle={SCREEN_COPY.capture.subtitle} showSettings={false}>
        <View className="px-5">
          <Text>Automatic capture needs the Android app. You can keep adding payments by hand.</Text>
        </View>
      </Screen>
    );
  }

  const smsGranted = hasSmsPermission();
  const smsStatus: { label: string; tone: "good" | "warn" | "bad" | "muted" } = !capture.enabled
    ? { label: "Off", tone: "muted" }
    : !smsGranted
      ? { label: "Permission missing", tone: "bad" }
      : { label: "Active", tone: "good" };

  const notifHealth = capture.notificationHealth;
  const upiStatus: { label: string; tone: "good" | "warn" | "bad" | "muted" } = !capture.notificationsEnabled
    ? { label: "Off", tone: "muted" }
    : !capture.notificationAccess
      ? { label: "Permission missing", tone: "bad" }
      : notifHealth && !notifHealth.listenerConnected
        ? { label: "Reconnecting", tone: "warn" }
        : notifHealth && notifHealth.sdkInt >= 35 && notifHealth.sensitiveNotificationsState !== "allowed"
          ? { label: "Limited by Android", tone: "warn" }
          : { label: "Active", tone: "good" };

  async function handleImportStatementCsv() {
    if (!filesAvailable()) {
      Alert.alert("Unavailable here", "Statement import requires the Android app.");
      return;
    }
    setImportingCsv(true);
    try {
      const raw = await pickDocumentFile();
      if (!raw) return;
      const stats = mutate((db) => importBankStatementCsv(db, raw));
      if (stats.seen === 0) {
        Alert.alert("No statement rows found", "Choose a CSV bank statement with Date, Narration, and Debit/Credit columns.");
        return;
      }
      notify(`Imported ${stats.imported} ${stats.imported === 1 ? "payment" : "payments"} (${stats.duplicates} skipped)`);
    } catch {
      Alert.alert("Could not read CSV file", "Make sure the file is a valid UTF-8 bank statement CSV.");
    } finally {
      setImportingCsv(false);
    }
  }

  return (
    <Screen title={SCREEN_COPY.capture.title} subtitle={SCREEN_COPY.capture.subtitle} showSettings={false}>
      <ScrollView contentContainerClassName="gap-4 px-5 pb-10">
        {(capture.enabled || capture.notificationsEnabled) && (
          <Section title="Capture status">
            <View className="flex-row items-center justify-between gap-3">
              <Text variant="body-strong">Bank SMS</Text>
              <StatusPill label={smsStatus.label} tone={smsStatus.tone} />
            </View>
            {BETA_FEATURES.notificationCapture && notificationCaptureAvailable() && (
              <>
                <Divider />
                <View className="flex-row items-center justify-between gap-3">
                  <Text variant="body-strong">UPI app alerts</Text>
                  <StatusPill label={upiStatus.label} tone={upiStatus.tone} />
                </View>
              </>
            )}
            {capture.running ? (
              <View className="flex-row items-center justify-between gap-2 rounded-input bg-surface-muted px-3 py-2">
                <View className="flex-1 flex-row items-center gap-2.5">
                  <Spinner size={20} />
                  <Text variant="caption" style={{ fontVariant: ["tabular-nums"] }}>
                    {`Reading messages · ${capture.progress} checked`}
                  </Text>
                </View>
                <TextButton onPress={() => capture.stopCapture()}>Cancel</TextButton>
              </View>
            ) : capture.last ? (
              <Text variant="caption">
                Last check: {capture.last.smsCreated} from SMS, {capture.last.notifCreated} from UPI alerts
                {capture.last.merged ? `, ${capture.last.merged} matched to existing payments` : ""}
              </Text>
            ) : null}
            {capture.lastError && !capture.running && (
              <Text className="text-sindoor" accessibilityRole="alert">
                {capture.lastError}
              </Text>
            )}
            <Button variant="secondary" onPress={() => capture.runNow()} loading={capture.running}>
              Check now
            </Button>
          </Section>
        )}

        {!capture.enabled ? (
          <>
            <Text>
              Kharcha reads only bank and UPI payment alerts on this phone so payments appear on their own.
            </Text>
            <Text variant="caption">
              Only messages from supported banks are recognised. Some banks don&apos;t send an SMS for every payment.
            </Text>

            <Section title="What gets read">
              <Text variant="caption">A bank SMS like this one:</Text>
              <Card className="bg-surface-muted">
                <Text variant="caption">{SAMPLE}</Text>
              </Card>
              {READ.map(([label, value]) => (
                <View key={label} className="flex-row justify-between">
                  <Text variant="caption">{label}</Text>
                  <Text className="font-sans-semibold">{value}</Text>
                </View>
              ))}
            </Section>

            <Section title="What stays on this phone">
              <View className="flex-row gap-3">
                <ShieldCheck size={20} className="text-credit" />
                <Text className="flex-1">
                  Only messages from banks and payment apps are read. Messages from people are never opened.
                </Text>
              </View>
              <View className="flex-row gap-3">
                <Smartphone size={20} className="text-credit" />
                <Text className="flex-1">Everything is stored encrypted on this phone. Nothing is sent anywhere.</Text>
              </View>
            </Section>

            <Text variant="label">Bring in past payments from the last</Text>
            <View className="flex-row gap-2">
              {IMPORT_CHOICES.map((d) => (
                <Chip key={d} label={`${d} days`} selected={range === d} onPress={() => setRange(d)} />
              ))}
            </View>

            {denied && (
              <Card className="gap-2.5 bg-surface-muted">
                <Text className="text-sindoor" accessibilityRole="alert">
                  SMS access was not granted. You can add payments manually anytime, or allow SMS in Android settings later.
                </Text>
                <Button variant="secondary" size="md" onPress={openAppInfoSettings}>
                  Open Android settings
                </Button>
              </Card>
            )}
            <Button size="lg" onPress={turnOn}>
              Allow SMS reading
            </Button>
          </>
        ) : (
          <>
            <Section
              title="Reading bank SMS"
              action={
                <AppSwitch
                  accessibilityLabel="Automatic capture"
                  value
                  onValueChange={(v) => {
                    if (!v) turnOff();
                  }}
                />
              }
            >
              {!smsGranted && (
                <View className="gap-2">
                  <Text className="text-sindoor">SMS permission was turned off. Allow it again or add payments by hand.</Text>
                  <Button variant="secondary" size="md" onPress={openAppInfoSettings}>
                    Open Android settings
                  </Button>
                </View>
              )}
              <Text variant="caption">
                Only messages from supported banks are recognised. Some banks don&apos;t send an SMS for every payment.
              </Text>
              <Text variant="caption">
                {lastProcessed
                  ? `Up to date with SMS from ${dayLabel(istDayKey(lastProcessed), now)}, ${formatTime(lastProcessed)}`
                  : "Waiting for the first SMS import"}
              </Text>
            </Section>

            {restricted && (
              <Section title="Let Kharcha run in the background">
                <Text variant="caption">
                  Android may stop Kharcha from checking SMS while it&apos;s closed. Allowing it keeps payments up to
                  date; anything missed is still caught when you open the app.
                </Text>
                <Button variant="secondary" onPress={openBatterySettings}>
                  Open battery settings
                </Button>
              </Section>
            )}

            <Section title="Messages">
              <Button variant="secondary" onPress={() => router.push("/unrecognised")}>
                {unrecognised ? `Unrecognised messages (${unrecognised})` : "Unrecognised messages"}
              </Button>
              <Button variant="tertiary" onPress={purge}>
                Delete stored messages
              </Button>
            </Section>
          </>
        )}

        <Section title="Bank statement import (CSV)">
          <Text variant="caption">
            Import a downloaded bank statement CSV directly on this phone. Matching payments already recorded are skipped.
          </Text>
          <Button variant="secondary" loading={importingCsv} onPress={handleImportStatementCsv}>
            Import bank statement CSV
          </Button>
        </Section>

        {BETA_FEATURES.notificationCapture && notificationCaptureAvailable() && (
          <Section
            title="UPI app alerts"
            action={
              <AppSwitch
                accessibilityLabel="UPI app alerts"
                value={capture.notificationsEnabled}
                onValueChange={(on) => {
                  mutate((db) => setNotificationsEnabled(db, on));
                  if (on && !capture.notificationAccess) openNotificationSettings();
                }}
              />
            }
          >
            <Text variant="caption">
              Reads payment alerts from GPay, PhonePe, Paytm, Navi, BHIM, Amazon Pay and CRED to capture alerts without
              SMS and tag which UPI app you used. Unrelated messages and OTPs are ignored; nothing leaves this phone.
            </Text>
            {capture.notificationsEnabled && !capture.notificationAccess && (
              <>
                <Text className="text-sindoor">
                  Notification access isn&apos;t allowed yet. Allow Kharcha in Android settings to read UPI alerts.
                </Text>
                <Button variant="secondary" size="md" onPress={openNotificationSettings}>
                  Allow notification access
                </Button>
                {needsRestrictedSettingsHelp(BETA_FEATURES.notificationCapture,Number(Platform.Version),capture.notificationAccess) && (
                  <View className="gap-2 rounded-tile bg-surface-muted p-4">
                    <Text variant="body-strong">Switch greyed out?</Text>
                    <Text variant="caption">If you trust this installation, open App info and check the menu for Allow restricted settings. Then return to Notification access. You can also keep adding payments manually.</Text>
                    <Button variant="secondary" onPress={openAppInfoSettings}>Open App info</Button>
                  </View>
                )}
              </>
            )}
            {capture.notificationsEnabled && capture.notificationAccess && (
              <View className="gap-2.5">
                {notifHealth && notifHealth.sdkInt >= 35 && notifHealth.sensitiveNotificationsState !== "allowed" && (
                  <Text variant="caption">
                    Android may hide some UPI notification details on this phone. Keep Bank SMS reading on so payments
                    still appear automatically.
                  </Text>
                )}

                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded: showTroubleshooting }}
                  onPress={() => setShowTroubleshooting((v) => !v)}
                  className="min-h-11 flex-row items-center justify-between rounded-tile bg-surface-muted px-3 py-2 active:opacity-80"
                >
                  <Text variant="label" className="text-text-muted">
                    Troubleshooting
                  </Text>
                  {showTroubleshooting ? (
                    <ChevronDown size={16} className="text-text-muted" />
                  ) : (
                    <ChevronRight size={16} className="text-text-muted" />
                  )}
                </Pressable>

                {showTroubleshooting && (
                  <View className="gap-2.5 pt-1">
                    <Text variant="caption">
                      Notification access: Enabled · Listener:{" "}
                      {notifHealth?.listenerConnected ? "Connected" : "Waiting to bind"} · Restricted settings:{" "}
                      {notifHealth?.restrictedSettingsState ?? "unknown"}
                    </Text>

                    {notifHealth && !notifHealth.listenerConnected && (
                      <Button
                        variant="secondary"
                        size="md"
                        onPress={() => {
                          requestNotificationRebind();
                          capture.refreshHealth();
                        }}
                      >
                        Reconnect alert listener
                      </Button>
                    )}

                    {notifHealth &&
                      notifHealth.sdkInt >= 35 &&
                      notifHealth.sensitiveNotificationsState !== "allowed" && (
                        <Card className="gap-2 bg-haldi-soft">
                          <Text variant="body-strong">Android 15/16 sensitive-notification limit</Text>
                          <Text variant="caption">
                            Android restricts sensitive notification content ({notifHealth.sensitiveNotificationsState})
                            for sideloaded builds even when Notification Access or Restricted Settings is enabled. Some
                            UPI payment alerts may arrive with their details hidden by Android.
                          </Text>
                          <Text variant="caption">
                            Keep Bank SMS reading on, or share a screenshot / enter by hand if a payment alert isn&apos;t
                            delivered cleanly.
                          </Text>
                          <Button variant="secondary" size="md" onPress={openAppInfoSettings}>
                            Open Android App Info
                          </Button>
                        </Card>
                      )}

                    {notifHealth && (
                      <Text variant="caption">
                        {notifHealth.lastPostedAt > 0
                          ? `Last UPI alert seen: ${dayLabel(istDayKey(notifHealth.lastPostedAt), now)}, ${formatTime(notifHealth.lastPostedAt)}`
                          : "No UPI app alert received yet while active."}
                        {notifHealth.redactedCount > 0 ? ` · ${notifHealth.redactedCount} hidden by Android` : ""}
                        {notifHealth.observedFields ? ` · Fields: ${notifHealth.observedFields}` : ""}
                      </Text>
                    )}
                  </View>
                )}
              </View>
            )}
          </Section>
        )}
      </ScrollView>
    </Screen>
  );
}
