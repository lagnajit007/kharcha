import { useState } from "react";
import { Alert, Pressable, ScrollView, View } from "react-native";
import { useDb, useQuery } from "@/db/provider";
import { deleteAutoRule, listAutoRules, toggleAutoRule } from "@/db/repo";
import { formatINR } from "@/lib/money";
import {
  hasPostNotificationPermission,
  readPromptSettings,
  requestPostNotificationPermission,
  writePromptSettings,
} from "@/capture/tag-prompts";
import {
  EVENING_TIME_CHOICES,
  isEveningTimeInQuietHours,
  readEveningReminderSettings,
  syncEveningReminder,
  writeEveningReminderSettings,
} from "@/capture/evening-reminder";
import type { PromptMode } from "@/lib/prompts";
import { useLock } from "@/lock/lock";
import { Delete } from "@/components/ui/icons";
import { AppSwitch, Button, Chip, Section, Text } from "@/components/ui/primitives";
import { Screen } from "@/components/ui/screen";
import { SCREEN_COPY } from "@/i18n/strings";

const MODES: { value: PromptMode; label: string }[] = [
  { value: "every", label: "Every payment" },
  { value: "daily", label: "Once a day" },
  { value: "off", label: "Off" },
];

const QUIET_PRESETS: { label: string; start: number; end: number }[] = [
  { label: "10 PM – 8 AM", start: 22, end: 8 },
  { label: "11 PM – 7 AM", start: 23, end: 7 },
  { label: "9 PM – 8 AM", start: 21, end: 8 },
  { label: "No quiet hours", start: 0, end: 0 },
];

export default function PromptsAndRules() {
  const { mutate } = useDb();
  const lock = useLock();
  const settings = useQuery(readPromptSettings);
  const evening = useQuery(readEveningReminderSettings);
  const rules = useQuery(listAutoRules);
  const [notifAllowed, setNotifAllowed] = useState(hasPostNotificationPermission);
  const eveningInQuietHours =
    evening.enabled && isEveningTimeInQuietHours(evening.hour, settings.quietStartHour, settings.quietEndHour);

  return (
    <Screen title={SCREEN_COPY.prompts.title} subtitle={SCREEN_COPY.prompts.subtitle} showSettings={false}>
      <ScrollView contentContainerClassName="gap-3 px-5 pb-10">
        {!notifAllowed && (
          <Section title="Notifications off">
            <Text variant="caption">
              Allow notifications so Kharcha can ask &ldquo;What was it?&rdquo; with 1-tap buttons right after a
              payment.
            </Text>
            <Button
              size="md"
              onPress={async () => {
                setNotifAllowed(await requestPostNotificationPermission());
              }}
            >
              Allow notifications
            </Button>
          </Section>
        )}

        <Section title="When to ask">
          <Text variant="caption">Up to 6 tag prompts per day so notifications stay calm.</Text>
          <View className="flex-row flex-wrap gap-2">
            {MODES.map((m) => (
              <Chip
                key={m.value}
                label={m.label}
                selected={settings.mode === m.value}
                onPress={() => mutate((db) => writePromptSettings(db, { mode: m.value }))}
              />
            ))}
          </View>
        </Section>

        <Section
          title="Evening check-in"
          action={
            <AppSwitch
              accessibilityLabel="Evening payment reminder"
              value={evening.enabled}
              onValueChange={async (on) => {
                if (on && !hasPostNotificationPermission()) {
                  const ok = await requestPostNotificationPermission();
                  setNotifAllowed(ok);
                  if (!ok) return;
                }
                mutate((db) => writeEveningReminderSettings(db, { enabled: on }));
              }}
            />
          }
        >
          <Text variant="caption">
            Off by default. Sends at most one calm reminder per day to log anything paid without an SMS alert.
          </Text>
          {evening.enabled && (
            <>
              <View className="flex-row flex-wrap gap-2">
                {EVENING_TIME_CHOICES.map((c) => (
                  <Chip
                    key={c.label}
                    label={c.label}
                    selected={evening.hour === c.hour && evening.minute === c.minute}
                    onPress={() =>
                      mutate((db) => writeEveningReminderSettings(db, { hour: c.hour, minute: c.minute }))
                    }
                  />
                ))}
              </View>
              {eveningInQuietHours && (
                <Text variant="caption" className="text-haldi">
                  Your quiet hours cover this time, so the reminder won&apos;t fire until quiet hours end.
                </Text>
              )}
            </>
          )}
        </Section>

        <Section title="Quiet hours">
          <Text variant="caption">No tag prompt notifications during these hours.</Text>
          <View className="flex-row flex-wrap gap-2">
            {QUIET_PRESETS.map((q) => (
              <Chip
                key={q.label}
                label={q.label}
                selected={settings.quietStartHour === q.start && settings.quietEndHour === q.end}
                onPress={() =>
                  mutate((db) => {
                    writePromptSettings(db, { quietStartHour: q.start, quietEndHour: q.end });
                    syncEveningReminder(db);
                  })
                }
              />
            ))}
          </View>
        </Section>

        <Section title="Lock-screen privacy">
          <View className="flex-row items-center justify-between gap-3">
            <View className="flex-1 gap-0.5">
              <Text>Show shop &amp; amount on lock screen</Text>
              <Text variant="caption">
                {lock.settings.enabled
                  ? "Off hides shop and amount when App lock is on"
                  : "Applies whenever App lock is enabled"}
              </Text>
            </View>
            <AppSwitch
              accessibilityLabel="Show shop and amount on lock screen"
              value={settings.showDetailsWhenLocked}
              onValueChange={(v) => {
                mutate((db) => writePromptSettings(db, { showDetailsWhenLocked: v }));
              }}
            />
          </View>
        </Section>

        <Section title="Auto-tag rules">
          {rules.length === 0 ? (
            <Text variant="caption">
              After you pick the same item 5 times at a shop and amount, Kharcha offers to auto-tag it automatically.
            </Text>
          ) : (
            rules.map((r) => (
              <View key={r.id} className="min-h-12 flex-row items-center gap-3 py-1">
                <View className="flex-1 gap-0.5">
                  <Text variant="body-strong" numberOfLines={1}>
                    {r.shopName} · {formatINR(r.amountPaise)}
                  </Text>
                  <Text variant="caption" numberOfLines={1}>
                    Auto-tag as {r.itemName}
                  </Text>
                </View>
                <AppSwitch
                  accessibilityLabel={`Enable rule for ${r.shopName}`}
                  value={r.enabled}
                  onValueChange={(on) => mutate((db) => toggleAutoRule(db, r.id, on))}
                />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Delete rule for ${r.shopName}`}
                  hitSlop={10}
                  onPress={() =>
                    Alert.alert("Remove rule?", `${r.shopName} (${formatINR(r.amountPaise)}) won't auto-tag anymore.`, [
                      { text: "Keep", style: "cancel" },
                      {
                        text: "Remove",
                        style: "destructive",
                        onPress: () => mutate((db) => deleteAutoRule(db, r.id)),
                      },
                    ])
                  }
                  className="h-10 w-10 items-center justify-center rounded-full active:bg-surface-muted"
                >
                  <Delete size={18} className="text-sindoor" />
                </Pressable>
              </View>
            ))
          )}
        </Section>
      </ScrollView>
    </Screen>
  );
}
