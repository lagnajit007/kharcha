import { useState } from "react";
import { Alert, ScrollView, Switch, View } from "react-native";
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
  openNotificationSettings,
  setNotificationsEnabled,
} from "@/capture/notifications";
import { dayLabel, formatTime, istDayKey } from "@/lib/days";
import { useNow } from "@/hooks/use-now";
import { Button, Card, Chip, Section, Text } from "@/components/ui/primitives";
import { Screen } from "@/components/ui/screen";
import { ShieldCheck, Smartphone } from "@/components/ui/icons";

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
  const capture = useCapture();
  const now = useNow();
  const days = useQuery((db) => Number(getSetting(db, SMS_IMPORT_DAYS_KEY, "90")));
  const lastProcessed = useQuery((db) => Number(getSetting(db, LAST_PROCESSED_KEY, "0")));
  const unrecognised = useQuery(countUnrecognised);
  const [denied, setDenied] = useState(false);
  const [range, setRange] = useState<number>(days);
  const restricted = capture.enabled && batteryRestricted();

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
      <Screen title="Automatic capture" showSettings={false}>
        <View className="px-4">
          <Text>Automatic capture needs the Android app. You can keep adding payments by hand.</Text>
        </View>
      </Screen>
    );
  }

  return (
    <Screen title="Automatic capture" showSettings={false}>
      <ScrollView contentContainerClassName="gap-4 px-4 pb-10">
        {!capture.enabled ? (
          <>
            <Text>
              Kharcha can read the payment SMS your bank already sends, so payments appear on their own and you only add
              what you bought.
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
              <Text className="text-sindoor" accessibilityRole="alert">
                Kharcha can&apos;t read SMS without permission. You can still add payments by hand, or allow SMS in
                Android settings later.
              </Text>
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
                <Switch
                  accessibilityLabel="Automatic capture"
                  value
                  onValueChange={(v) => {
                    if (!v) turnOff();
                  }}
                />
              }
            >
              {!hasSmsPermission() && (
                <Text className="text-sindoor">SMS permission was removed. Allow it again to keep capturing.</Text>
              )}
              {capture.running ? (
                <Text>Reading messages… {capture.progress} so far</Text>
              ) : (
                <Text variant="caption">
                  {lastProcessed
                    ? `Up to date with SMS from ${dayLabel(istDayKey(lastProcessed), now)}, ${formatTime(lastProcessed)}`
                    : "Waiting for the first import"}
                </Text>
              )}
              {capture.last && !capture.running && (
                <Text variant="caption">
                  Last check: {capture.last.created} new {capture.last.created === 1 ? "payment" : "payments"}
                  {capture.last.merged ? `, ${capture.last.merged} matched to ones you added` : ""}
                </Text>
              )}
              <Button variant="secondary" onPress={() => capture.runNow()} loading={capture.running}>
                Check now
              </Button>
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

        {notificationCaptureAvailable() && (
          <Section
            title="UPI app alerts"
            action={
              <Switch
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
              Reads payment alerts from GPay, PhonePe, Paytm, Navi, BHIM, Amazon Pay and CRED to tag which UPI app you
              used. Personal chats and OTPs are never opened.
            </Text>
            {capture.notificationsEnabled && !capture.notificationAccess && (
              <>
                <Text className="text-sindoor">
                  Notification access isn&apos;t allowed yet. Allow Kharcha in Android settings to read UPI alerts.
                </Text>
                <Button variant="secondary" size="md" onPress={openNotificationSettings}>
                  Allow notification access
                </Button>
              </>
            )}
            {capture.notificationsEnabled && capture.notificationAccess && (
              <Text variant="caption">Active: merging UPI app alerts with your payments.</Text>
            )}
          </Section>
        )}
      </ScrollView>
    </Screen>
  );
}
