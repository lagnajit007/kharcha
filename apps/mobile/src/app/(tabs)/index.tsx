import { Illustration } from "@/components/kharcha/illustrations";
import {RowLink} from "@/components/ui/RowLink";
import {useDockPadding} from "@/components/navigation/dock";
import { type ComponentRef, useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { router } from "expo-router";
import { BottomSheetModal, BottomSheetView } from "@gorhom/bottom-sheet";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useDb, useQuery } from "@/db/provider";
import {
  countPayments,
  countToTag,
  createAutoRule,
  getSetting,
  getSmsGapSignals,
  listOwedToMe,
  listToTag,
  monthSummary,
  setSetting,
  settleOwedPayment,
  shouldOfferAutoRule,
  skipPayment,
  tagPayment,
  tagSuggestions,
  unsettleOwedPayment,
  unskipPayment,
  untagPayment,
  type PaymentRow,
} from "@/db/repo";
import { formatINR, formatINRCompact } from "@/lib/money";
import { isRecapWindow,dayLabel, formatTime, istDayKey, monthName, summaryAsOf } from "@/lib/days";
import { BETA_FEATURES } from "@/lib/features";
import {
  BACKUP_REMINDER_DISMISSED_AT_KEY,
  BACKUP_REMINDED_AT_KEY,
  shouldShowBackupReminder,
} from "@/lib/backup-reminder";
import { dismissTagPrompt, readPromptSettings } from "@/capture/tag-prompts";
import { useCapture } from "@/capture/capture-provider";
import { dismissBalanceGap, listPendingBalanceGaps } from "@/capture/balance-gap";
import { batteryRestricted, hasSmsPermission, openBatterySettings } from "@/capture/sms";
import {
  excludeToTagFromRecent,
  pickHomeNotice,
  shouldShowSmsGapBanner,
  shouldShowSwipeHint,
  SMS_GAP_DISMISSED_AT_KEY,
} from "@/lib/home-feed";
import { categoryColour, itemEmoji } from "@/lib/starter";
import { usePaymentsUi } from "@/components/payments/payments-ui";
import { useNow } from "@/hooks/use-now";
import { TransactionRow } from "@/components/kharcha/transaction-row";
import { MoneyCard } from "@/components/kharcha/money-card";
import { InboxCard } from "@/components/kharcha/inbox-card";
import { AppBottomSheetModal } from "@/components/ui/bottom-sheet";
import { Button, Card, DashedDivider, Divider, Empty, IconButton, Text, TextButton, cn } from "@/components/ui/primitives";
import { useHideAmounts } from "@/components/ui/hide-amounts";
import { Screen } from "@/components/ui/screen";
import { PressableSpring } from "@/components/ui/PressableSpring";
import { useMotionEnabled } from "@/components/ui/motion";
import { ChartColumn, Check, Plus, Store, Tag, Wallet, X } from "@/components/ui/icons";
import { useMonthPeriod } from "@/components/period/month-period";
import { BrandLockup } from "@/components/kharcha/brand-lockup";

const RECENT_ROWS = 7;
const TO_TAG_ROWS = 3;

function countTimesLabel(n: number): string {
  return n === 1 ? "1 time" : `${n} times`;
}

function deltaLabel(current: number, previous: number): string | null {
  if (previous <= 0 || current === previous) return null;
  const diff = current - previous;
  return `${diff > 0 ? "▲" : "▼"} ${formatINRCompact(Math.abs(diff))}`;
}

/**
 * Home (§2.1): single-row header, Hero MoneyCard with inline month pill & progress bar,
 * To-tag row/card, 2 whole-tappable stat tiles, conditional Owed card with timeline, and Recent (max 7).
 */
export default function Home() {
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const owedOffset = useRef(0);
  const animate = useMotionEnabled();
  const { mutate } = useDb();
  const capture = useCapture();
  const insets = useSafeAreaInsets();
  const { openAdd, openDetail, notify, isPendingDelete } = usePaymentsUi();
  const now = useNow();
  const paddingBottom=useDockPadding(); const { monthOffset, isSwitchingMonth, openMonthPicker } = useMonthPeriod();
  const [timelineOwed, setTimelineOwed] = useState<PaymentRow | null>(null);
  const [showAllOwed, setShowAllOwed] = useState(false);
  const timelineSheetRef = useRef<BottomSheetModal>(null);

  const totalPayments = useQuery((db) => countPayments(db));
  const balanceGaps = useQuery(listPendingBalanceGaps);
  const batteryTipDismissed = useQuery((db) => getSetting(db, "capture.batteryTipDismissed", "0") === "1");
  const showBatteryTip = capture.enabled && hasSmsPermission() && batteryRestricted() && !batteryTipDismissed;
  const lastBackupAt = useQuery((db) => Number(getSetting(db, "backup.lastAt", "0")));
  const backupDismissedAt = useQuery((db) => Number(getSetting(db, BACKUP_REMINDER_DISMISSED_AT_KEY, "0")));
  const backupRemindedAt = useQuery((db) => Number(getSetting(db, BACKUP_REMINDED_AT_KEY, "0")));
  const promptSettings = useQuery(readPromptSettings);
  const firstPaymentAt = useQuery((db) => Number(getSetting(db, "backup.firstActivityAt", "0")));
  const showBackupReminder = shouldShowBackupReminder({
    now,
    paymentCount: totalPayments,
    firstPaymentAt: firstPaymentAt || (totalPayments > 0 ? now : 0),
    lastBackupAt,
    lastRemindedAt: backupRemindedAt,
    dismissedAt: backupDismissedAt,
    quietStartHour: promptSettings.quietStartHour,
    quietEndHour: promptSettings.quietEndHour,
  });

  useEffect(() => {
    if (totalPayments > 0 && !firstPaymentAt) {
      mutate((db) => setSetting(db, "backup.firstActivityAt", String(now)));
    }
  }, [totalPayments, firstPaymentAt, now, mutate]);

  useEffect(() => {
    if (timelineOwed) timelineSheetRef.current?.present();
    else timelineSheetRef.current?.dismiss();
  }, [timelineOwed]);

  // Reserve enough rows to exclude the payments already visible in To tag.
  const s = useQuery(
    (db) => monthSummary(db, summaryAsOf(now), monthOffset, RECENT_ROWS + TO_TAG_ROWS),
    [now, monthOffset],
  );
  const prevSummary = useQuery(
    (db) => (s.lastMonthPaise > 0 ? monthSummary(db, summaryAsOf(now), monthOffset - 1) : null),
    [now, monthOffset, s.lastMonthPaise],
  );
  const toTagCount = useQuery(countToTag);
  const toTagRaw = useQuery((db) => listToTag(db, TO_TAG_ROWS));
  const toTag = toTagRaw.filter((p) => !isPendingDelete(p.id));
  const tops = useQuery((db) => new Map(toTagRaw.map((p) => [p.id, tagSuggestions(db, p.id, 1)[0] ?? null])), [toTagRaw]);
  const owed = useQuery(listOwedToMe);
  const owedRows = owed.rows.filter((p) => !isPendingDelete(p.id));
  const recentRows = excludeToTagFromRecent(
    s.recent.filter((p) => !isPendingDelete(p.id)),
    toTag,
  );
  const gapSignals = useQuery(getSmsGapSignals);
  const showSmsGapBanner = shouldShowSmsGapBanner({
    smsEnabled: capture.enabled,
    smsPermissionGranted: hasSmsPermission(),
    manualCount: gapSignals.manualCount,
    latestSmsAt: gapSignals.latestSmsAt,
    smsEnabledAt: gapSignals.smsEnabledAt,
    dismissedAt: gapSignals.dismissedAt,
    now,
  });
  const swipeHintSessions = useQuery((db) => Number(getSetting(db, "home.swipeHintSessions", "0")));
  const hasSwiped = useQuery((db) => getSetting(db, "home.swipeHintSwiped", "0") === "1");
  const countedSessionRef = useRef(false);

  useEffect(() => {
    if (countedSessionRef.current || toTag.length === 0 || hasSwiped) return;
    countedSessionRef.current = true;
    if (swipeHintSessions < 4) {
      mutate((db) => setSetting(db, "home.swipeHintSessions", String(swipeHintSessions + 1)));
    }
  }, [hasSwiped, mutate, swipeHintSessions, toTag.length]);

  const activeNotice = pickHomeNotice({
    hasBalanceGap: Boolean(balanceGaps[0]),
    showBatteryTip,
    showSmsGapBanner,
    showBackupReminder,
  });
  const { hidden: amountsHidden } = useHideAmounts();

  if (totalPayments === 0 && !owedRows.length) {
    return (
      <Screen title="kharcha" headerBrand={<BrandLockup showBadge={false} />} bottomInset={false}>
        <ScrollView contentContainerStyle={{paddingBottom}} contentContainerClassName="flex-grow justify-center px-2" showsVerticalScrollIndicator={false}>
          <Empty
            layout="centered"
            illustration="emptyHomeSms"
            title="Add your first payment"
            body={
              BETA_FEATURES.smsCapture
                ? "Add payments yourself, or fill them automatically from supported bank SMS."
                : "Add payments yourself and tag what each one bought."
            }
            action={
              <View className="flex-row flex-wrap items-center justify-center gap-3 pt-1">
                {BETA_FEATURES.smsCapture && (
                  <Button variant="secondary" onPress={() => router.push("/capture")}>
                    Fill automatically
                  </Button>
                )}
              </View>
            }
          />
        </ScrollView>
      </Screen>
    );
  }

  const topCat = s.topCategories[0];
  const topItem = s.topItems[0];
  const prevTopCatPaise = topCat && prevSummary ? (prevSummary.topCategories.find((c) => c.id === topCat.id)?.totalPaise ?? 0) : 0;
  const prevTopItemPaise = topItem && prevSummary ? (prevSummary.topItems.find((i) => i.id === topItem.id)?.totalPaise ?? 0) : 0;
  const catDelta = topCat ? deltaLabel(topCat.totalPaise, prevTopCatPaise) : null;
  const itemDelta = topItem ? deltaLabel(topItem.totalPaise, prevTopItemPaise) : null;

  const shortcuts = [
    { label: "Add", hint: "Add payment", Icon: Plus, press: () => openAdd() },
    { label: "Tag", hint: "Review payments to tag", Icon: Tag,
      press: () => router.navigate({ pathname: "/payments", params: { status: "untagged" } }) },
    ...(BETA_FEATURES.monthlyRecap
      ? [{ label: "Recap", hint: "Open monthly recap", Icon: ChartColumn, press: () => router.push("/recap?period=selected") }]
      : []),
    owedRows.length
      ? { label: "Owed", hint: "Open Owed to me", Icon: Wallet,
          press: () => router.push("/owed" as never) }
      : { label: "Shops", hint: "Manage shops", Icon: Store, press: () => router.push("/shops") },
  ];

  const hasInboxBlock = toTag.length > 0 || monthOffset === 0;
  const showRecapBanner = BETA_FEATURES.monthlyRecap && monthOffset === 0 && isRecapWindow(now) && !activeNotice;
  const extraBlocks =
    (activeNotice ? 1 : 0) +
    (showRecapBanner ? 1 : 0) +
    (hasInboxBlock ? 1 : 0) +
    (owedRows.length > 0 ? 1 : 0) +
    (recentRows.length > 0 ? 1 : 0);
  // Enforce the 5-block cap (Hero + at most 4 other blocks).
  const showTopTiles = Boolean((topCat || topItem) && 1 + extraBlocks < 5);

  return (
    <Screen title="kharcha" headerBrand={<BrandLockup showBadge={false} />} bottomInset={false}>
      <ScrollView
        ref={scroll}
        style={{ opacity: isSwitchingMonth ? 0.6 : 1 }}
        contentContainerStyle={{ paddingBottom }}
        contentContainerClassName="gap-3 px-5"
        showsVerticalScrollIndicator={false}
      >
        <MoneyCard
          monthLabel={monthName(now, monthOffset)}
          monthOffset={monthOffset}
          thisMonthPaise={s.thisMonthPaise}
          lastMonthPaise={s.lastMonthPaise}
          lastMonthLabel={monthName(now, monthOffset - 1)}
          hasHistoryBeforePrevious={s.hasHistoryBeforePrevious}
          refundPaise={s.refundPaise}
          refundsExceedSpend={s.refundsExceedSpend}
          currentMonth={monthOffset === 0}
          now={now}
          onPressMonth={openMonthPicker}
          onPress={() => router.push(BETA_FEATURES.monthlyRecap ? "/recap?period=selected" : "/payments")}
        />

        <View className="flex-row items-start gap-2">
          {shortcuts.map(({ label, hint, Icon, press }, index) => (
            <PressableSpring
              key={label}
              accessibilityLabel={hint}
              feedback={index === 0 ? "medium" : "selection"}
              onPress={press ?? (() => scroll.current?.scrollTo({ y: owedOffset.current, animated: animate }))}
              className="flex-1 items-center gap-1.5"
            >
              <View className={cn("h-14 w-14 items-center justify-center rounded-full",
                index === 0 ? "bg-lime" : "border border-border bg-surface")}>
                <Icon size={22} className={index === 0 ? "text-on-lime" : "text-neem"} />
              </View>
              <Text variant="caption" className="text-center text-text" adjustsFontSizeToFit numberOfLines={1}>
                {label}
              </Text>
            </PressableSpring>
          ))}
        </View>

        {showRecapBanner && (
          <Card className="p-0 overflow-hidden">
            <RowLink
              label={`${monthName(now, -1)} recap`}
              subtitle="Top items, drops, and delivery charges"
              onPress={() => router.push("/recap?period=previous")}
            />
          </Card>
        )}
        {activeNotice === "batteryTip" && (
          <View className="gap-3 rounded-card bg-hero p-5">
            <View className="flex-row items-start justify-between gap-2">
              <View className="flex-1 gap-1">
                <Text variant="heading" className="text-on-hero">
                  Allow background SMS capture
                </Text>
                <Text variant="caption" className="text-on-hero/75">
                  Android battery optimization may pause SMS capture while Kharcha is closed.
                </Text>
              </View>
              <IconButton
                label="Dismiss battery tip"
                icon={<X size={18} className="text-on-hero" />}
                onPress={() => mutate((db) => setSetting(db, "capture.batteryTipDismissed", "1"))}
              />
            </View>
            <Button size="md" variant="secondary" className="self-start border-transparent bg-surface" onPress={openBatterySettings}>
              Open battery settings
            </Button>
          </View>
        )}

        {activeNotice === "balanceGap" && balanceGaps[0] && (
          <View className="gap-3 rounded-card bg-hero p-5">
            <View className="flex-row items-start justify-between gap-2">
              <View className="flex-1 gap-1">
                <Text variant="heading" className="text-on-hero">
                  {amountsHidden ? "Missing payment detected" : `${formatINR(balanceGaps[0].missingPaise)} left account (••${balanceGaps[0].last4})`}
                </Text>
                <Text variant="caption" className="text-on-hero/75">
                  Your bank balance dropped between messages without a matching payment record.
                </Text>
              </View>
              <IconButton
                label="Dismiss missing payment suggestion"
                icon={<X size={18} className="text-on-hero" />}
                onPress={() => mutate((db) => dismissBalanceGap(db, balanceGaps[0]!.id))}
              />
            </View>
            <Button
              size="md"
              className="self-start"
              onPress={() => {
                const gap = balanceGaps[0]!;
                mutate((db) => dismissBalanceGap(db, gap.id));
                openAdd({ amountPaise: gap.missingPaise });
              }}
            >
              Add payment
            </Button>
          </View>
        )}

        {activeNotice === "smsGap" && (
          <View className="flex-row items-center justify-between gap-2 rounded-card border border-border bg-surface px-4 py-2.5">
            <Text variant="caption" className="flex-1 text-text-muted">
              No bank SMS captured lately. Add payments yourself anytime.
            </Text>
            <IconButton
              label="Dismiss reminder"
              icon={<X size={18} className="text-text-muted" />}
              onPress={() => mutate((db) => setSetting(db, SMS_GAP_DISMISSED_AT_KEY, String(now)))}
            />
          </View>
        )}

        {activeNotice === "backupReminder" && (
          <View className="gap-3 rounded-card bg-hero p-5">
            <View className="flex-row items-start justify-between gap-2">
              <View className="flex-1 gap-1">
                <Text variant="heading" className="text-on-hero">
                  {lastBackupAt ? "Time for a fresh backup" : "No encrypted backup yet"}
                </Text>
                <Text variant="caption" className="text-on-hero/75">
                  Save an encrypted copy to restore if this phone is lost or reset.
                </Text>
              </View>
              <IconButton
                label="Dismiss backup reminder"
                icon={<X size={18} className="text-on-hero" />}
                onPress={() => mutate((db) => setSetting(db, BACKUP_REMINDER_DISMISSED_AT_KEY, String(now)))}
              />
            </View>
            <View className="flex-row flex-wrap items-center justify-between gap-2">
            <Button
              size="md"
              onPress={() => {
                mutate((db) => setSetting(db, BACKUP_REMINDED_AT_KEY, String(now)));
                router.push("/backup");
              }}
            >
              Back up now
            </Button>
            <Illustration name="appLockVault" size={72} />
            </View>
          </View>
        )}

        <InboxCard
          total={toTag.length === 0 && toTagCount <= toTagRaw.length ? 0 : toTagCount}
          rows={toTag}
          showWhenEmpty={monthOffset === 0}
          showHint={shouldShowSwipeHint(swipeHintSessions, hasSwiped)}
          topSuggestion={(id) => tops.get(id) ?? null}
          onOpen={openDetail}
          onReviewAll={() => router.navigate({ pathname: "/payments", params: { status: "untagged" } })}
          onAccept={(p, tag) => {
            const offer = mutate((db) => {
              tagPayment(db, p.id, [tag.itemId]);
              setSetting(db, "home.swipeHintSwiped", "1");
              if (p.shopId && shouldOfferAutoRule(db, p.shopId, p.amountPaise, tag.itemId)) {
                return { shopId: p.shopId, amountPaise: p.amountPaise, itemId: tag.itemId };
              }
              return null;
            });
            dismissTagPrompt(p.id);
            notify(
              `Tagged ${formatINR(p.amountPaise)} as ${tag.name}`,
              () => mutate((db) => untagPayment(db, p.id)),
              offer
                ? {
                    label: "Auto-tag",
                    onPress: () => mutate((db) => createAutoRule(db, offer.shopId, offer.amountPaise, offer.itemId)),
                  }
                : undefined,
            );
          }}
          onSkip={(p) => {
            mutate((db) => {
              skipPayment(db, p.id);
              setSetting(db, "home.swipeHintSwiped", "1");
            });
            dismissTagPrompt(p.id);
            notify(`Skipped ${formatINR(p.amountPaise)}`, () => mutate((db) => unskipPayment(db, p.id)));
          }}
        />

        {showTopTiles && (topCat || topItem) && (
          <View className="flex-row gap-3">
            {topCat && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={amountsHidden ? `Top category: ${topCat.name}` : `Top category: ${topCat.name}, ${formatINR(topCat.totalPaise)}`}
                onPress={() => router.navigate({ pathname: "/payments", params: { categoryId: String(topCat.id) } })}
                className="flex-1 justify-between gap-2 rounded-card border border-border bg-surface p-4 active:bg-surface-muted/60"
              >
                <Text variant="caption" numberOfLines={1}>
                  Top category
                </Text>
                <View className="gap-1">
                  <View className="flex-row items-center gap-1.5">
                    <View className={cn("h-2.5 w-2.5 rounded-full", categoryColour(topCat.name))} />
                    <Text variant="body-strong" className="flex-1" numberOfLines={1}>
                      {topCat.name}
                    </Text>
                  </View>
                  <View className="flex-row flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                    <Text variant="heading" style={{ fontVariant: ["tabular-nums"] }}>
                      {amountsHidden ? "₹••••" : formatINRCompact(topCat.totalPaise)}
                    </Text>
                    {catDelta && !amountsHidden ? (
                      <View className="rounded-full bg-surface-muted px-2 py-0.5">
                        <Text variant="caption" style={{ fontVariant: ["tabular-nums"] }}>
                          {catDelta}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                </View>
              </Pressable>
            )}
            {topItem && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={
                  amountsHidden
                    ? `Top item: ${topItem.name}, ${countTimesLabel(topItem.count)}`
                    : `Top item: ${topItem.name}, ${formatINR(topItem.totalPaise)}, ${countTimesLabel(topItem.count)}`
                }
                onPress={() => router.push(`/item/${topItem.id}` as never)}
                className="flex-1 justify-between gap-2 rounded-card border border-border bg-surface p-4 active:bg-surface-muted/60"
              >
                <Text variant="caption" numberOfLines={1}>
                  Top item
                </Text>
                <View className="gap-1">
                  <Text variant="body-strong" numberOfLines={1}>
                    {`${itemEmoji(topItem.name, topItem.categoryName)} ${topItem.name}`}
                  </Text>
                  <View className="flex-row flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                    <Text variant="heading" style={{ fontVariant: ["tabular-nums"] }}>
                      {amountsHidden ? "₹••••" : formatINRCompact(topItem.totalPaise)}
                    </Text>
                    <View className="flex-row items-center gap-1">
                      <Text variant="caption" numberOfLines={1}>
                        {countTimesLabel(topItem.qty > topItem.count ? topItem.qty : topItem.count)}
                      </Text>
                      {itemDelta && !amountsHidden ? (
                        <View className="rounded-full bg-surface-muted px-1.5 py-0.5">
                          <Text variant="caption" style={{ fontVariant: ["tabular-nums"] }}>
                            {itemDelta}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                  </View>
                </View>
              </Pressable>
            )}
          </View>
        )}

        {owedRows.length > 0 && (
          <Card className="gap-2" onLayout={(event) => { owedOffset.current = event.nativeEvent.layout.y; }}>
            <View className="flex-row flex-wrap items-center justify-between gap-2">
              <Text variant="heading">Owed to me</Text>
              <View className="flex-row items-center gap-2">
                <Text variant="heading" style={{ fontVariant: ["tabular-nums"] }}>
                  {amountsHidden ? "₹••••" : formatINR(owed.totalPaise)}
                </Text>
                <TextButton chevron accessibilityLabel="View all owed splits" onPress={() => router.push("/owed" as never)}>
                  View all
                </TextButton>
              </View>
            </View>
            {(showAllOwed ? owedRows : owedRows.slice(0, 3)).map((o, i, arr) => (
              <View key={o.id}>
                <TransactionRow payment={o} onPress={setTimelineOwed} />
                {i < arr.length - 1 && <Divider className="mx-2" />}
              </View>
            ))}
            {owedRows.length > 3 ? (
              <TextButton onPress={() => setShowAllOwed((v) => !v)} className="self-start">
                {showAllOwed ? "Show less" : `Show all (${owedRows.length})`}
              </TextButton>
            ) : null}
          </Card>
        )}

        {recentRows.length > 0 && (
          <Card className="gap-1">
            <View className="flex-row items-center justify-between gap-2 pb-1">
              <Text variant="heading">Recent</Text>
              <TextButton chevron onPress={() => router.navigate("/payments")}>
                See all
              </TextButton>
            </View>
            {recentRows.slice(0, RECENT_ROWS).map((p, i, arr) => (
              <TransactionRow
                key={p.id}
                payment={p}
                onPress={openDetail}
                showDivider={i < arr.length - 1}
              />
            ))}
          </Card>
        )}
      </ScrollView>

      <AppBottomSheetModal
        ref={timelineSheetRef}
        enableDynamicSizing
        maxDynamicContentSize={440}
        onDismiss={() => setTimelineOwed(null)}
      >
        {timelineOwed ? (
          <BottomSheetView
            className="gap-4 px-5 pb-6 pt-1"
            style={{ paddingBottom: Math.max(insets.bottom, 16) + 8 }}
          >
            <View className="gap-0.5">
              <Text variant="heading">{timelineOwed.paidForName ?? timelineOwed.shopName ?? "Owed to you"}</Text>
              <Text variant="caption">
                {`${formatINR(timelineOwed.amountPaise)} · ${dayLabel(istDayKey(timelineOwed.occurredAt), now)}`}
              </Text>
            </View>
            <DashedDivider />
            <View className="gap-3 pl-1">
              <View className="flex-row items-center gap-3">
                <View className="h-6 w-6 items-center justify-center rounded-full bg-lime-soft">
                  <Check size={14} className="text-neem" />
                </View>
                <View className="flex-1">
                  <Text variant="body-strong">Paid by you</Text>
                  <Text variant="caption">
                    {`${dayLabel(istDayKey(timelineOwed.occurredAt), now)}, ${formatTime(timelineOwed.occurredAt)}`}
                  </Text>
                </View>
              </View>
              <View className="flex-row items-center gap-3">
                <View className="h-6 w-6 items-center justify-center rounded-full bg-haldi-soft">
                  <View className="h-2.5 w-2.5 rounded-full bg-haldi" />
                </View>
                <View className="flex-1">
                  <Text variant="body-strong">Waiting</Text>
                  <Text variant="caption">
                    {timelineOwed.paidForName
                      ? `Waiting for ${timelineOwed.paidForName} to pay back`
                      : "Waiting to get paid back"}
                  </Text>
                </View>
              </View>
              <View className="flex-row items-center gap-3">
                <View
                  className={cn(
                    "h-6 w-6 items-center justify-center rounded-full",
                    timelineOwed.settledAt ? "bg-lime-soft" : "bg-surface-muted",
                  )}
                >
                  {timelineOwed.settledAt ? <Check size={14} className="text-neem" /> : null}
                </View>
                <View className="flex-1">
                  <Text variant="body-strong" className={timelineOwed.settledAt ? "text-text" : "text-text-muted"}>
                    Settled
                  </Text>
                  <Text variant="caption">
                    {timelineOwed.settledAt
                      ? `Received ${dayLabel(istDayKey(timelineOwed.settledAt), now)}`
                      : "Pending"}
                  </Text>
                </View>
              </View>
            </View>
            <Button
              size="lg"
              onPress={() => {
                const target = timelineOwed;
                setTimelineOwed(null);
                mutate((db) => settleOwedPayment(db, target.id));
                notify(`Marked ${formatINR(target.amountPaise)} settled`, () =>
                  mutate((db) => unsettleOwedPayment(db, target.id)),
                );
              }}
            >
              Mark settled
            </Button>
          </BottomSheetView>
        ) : null}
      </AppBottomSheetModal>
    </Screen>
  );
}
