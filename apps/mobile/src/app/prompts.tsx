import { useState } from "react";
import { Alert, ScrollView, View } from "react-native";
import { useDb, useQuery } from "@/db/provider";
import {
  deleteAutoRule,
  getSetting,
  listAutoRules,
  setSetting,
  toggleAutoRule,
} from "@/db/repo";
import {
  BUDGET_MONTHLY_PAISE_KEY,
  HEALTH_ALERTS_ENABLED_KEY,
  LARGE_PAYMENT_PAISE_KEY,
} from "@/lib/alerts";
import { formatINR, parseRupees } from "@/lib/money";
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
import { AppSwitch, Button, Chip, IconButton, Input, Section, SegmentedControl, Text } from "@/components/ui/primitives";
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
  const budgetPaise = useQuery((db) => Number(getSetting(db, BUDGET_MONTHLY_PAISE_KEY, "0")), [], ["settings"]);
  const largePaise = useQuery((db) => Number(getSetting(db, LARGE_PAYMENT_PAISE_KEY, "0")), [], ["settings"]);
  const healthAlertsOn = useQuery((db) => getSetting(db, HEALTH_ALERTS_ENABLED_KEY, "1") === "1", [], ["settings"]);
  const [budgetText, setBudgetText] = useState(() => (budgetPaise > 0 ? String(Math.round(budgetPaise / 100)) : ""));
  const [notifAllowed, setNotifAllowed] = useState(hasPostNotificationPermission);
  const eveningInQuietHours =
    evening.enabled && isEveningTimeInQuietHours(evening.hour, settings.quietStartHour, settings.quietEndHour);

  return (
    <Screen title={SCREEN_COPY.prompts.title} subtitle={SCREEN_COPY.prompts.subtitle} showSettings={false}>
      <ScrollView contentContainerClassName="gap-4 px-5 pt-2 pb-10">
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
          <SegmentedControl
            options={MODES}
            value={settings.mode}
            onChange={(mode) => mutate((db) => writePromptSettings(db, { mode }))}
          />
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
                <View className="rounded-input bg-haldi-soft px-3 py-2">
                  <Text variant="caption" className="text-neem">
                    Your quiet hours cover this time, so the reminder won&apos;t fire until quiet hours end.
                  </Text>
                </View>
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

        <Section title="Spending & health alerts">
          <View className="gap-2">
            <Text variant="body-strong">Monthly budget warning</Text>
            <Text variant="caption">
              {budgetPaise > 0
                ? `Warns once at 80% and 100% of ${formatINR(budgetPaise)}.`
                : "Off until you set a monthly limit."}
            </Text>
            <View className="flex-row items-end gap-2">
              <View className="flex-1">
                <Input
                  label="Monthly limit (₹)"
                  keyboardType="number-pad"
                  placeholder="Off"
                  value={budgetText}
                  onChangeText={setBudgetText}
                />
              </View>
              <Button
                variant="secondary"
                size="md"
                onPress={() => {
                  const trimmed = budgetText.trim();
                  const next = trimmed ? (parseRupees(trimmed) ?? 0) : 0;
                  mutate((db) => setSetting(db, BUDGET_MONTHLY_PAISE_KEY, String(next)), ["settings"]);
                }}
              >
                {budgetText.trim() ? "Save" : "Turn off"}
              </Button>
            </View>
          </View>
          <View className="gap-2 pt-2">
            <Text variant="body-strong">Large payment alert</Text>
            <Text variant="caption">
              {largePaise > 0
                ? `Alerts for any single spend of ${formatINR(largePaise)} or more.`
                : "Off. Choose a threshold to get notified."}
            </Text>
            <View className="flex-row flex-wrap gap-2">
              {[
                { label: "Off", paise: 0 },
                { label: "₹1,000", paise: 100_000 },
                { label: "₹2,000", paise: 200_000 },
                { label: "₹5,000", paise: 500_000 },
              ].map((opt) => (
                <Chip
                  key={opt.paise}
                  label={opt.label}
                  selected={largePaise === opt.paise}
                  onPress={() => mutate((db) => setSetting(db, LARGE_PAYMENT_PAISE_KEY, String(opt.paise)), ["settings"])}
                />
              ))}
            </View>
          </View>
          <View className="flex-row items-center justify-between gap-3 pt-2">
            <View className="flex-1 gap-0.5">
              <Text>Backup &amp; capture health alerts</Text>
              <Text variant="caption">Quiet reminder at most once a week if overdue</Text>
            </View>
            <AppSwitch
              accessibilityLabel="Backup and capture health alerts"
              value={healthAlertsOn}
              onValueChange={(v) => mutate((db) => setSetting(db, HEALTH_ALERTS_ENABLED_KEY, v ? "1" : "0"), ["settings"])}
            />
          </View>
        </Section>

        <Section title="Auto-tag rules">
          {rules.length === 0 ? (
            <Text variant="caption">
              After 5 matching payments, Kharcha suggests the item as selected. After 10, you can choose to tag it automatically.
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
                <IconButton
                  label={`Delete rule for ${r.shopName}`}
                  icon={<Delete size={18} className="text-sindoor" />}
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
                />
              </View>
            ))
          )}
        </Section>
      </ScrollView>
    </Screen>
  );
}
