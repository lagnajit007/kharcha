import { useEffect, useRef } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { router } from "expo-router";
import { useDb, useQuery } from "@/db/provider";
import {
  countPayments,
  countTaggedPayments,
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
} from "@/db/repo";
import { formatINR, formatINRCompact } from "@/lib/money";
import { monthName, summaryAsOf } from "@/lib/days";
import { SCREEN_COPY } from "@/i18n/strings";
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
import { Button, Divider, Empty, Section, Text, cn } from "@/components/ui/primitives";
import { Screen } from "@/components/ui/screen";
import { ChevronLeft, ChevronRight, X } from "@/components/ui/icons";
import { useQuickAddScrollReporter } from "@/components/navigation/quick-add-scroll-context";
import { useMonthPeriod } from "@/components/period/month-period";
import { BrandLockup } from "@/components/kharcha/brand-lockup";

const RECENT_ROWS = 5;
const TAGGED_NEEDED = 5;

/** Horizontal bars (DESIGN.md §6 charts): category colour fill, amount at the end. */
function Bars({
  rows,
}: {
  rows: { key: string | number; name: string; totalPaise: number; meta?: string; fill: string }[];
}) {
  const max = Math.max(...rows.map((r) => r.totalPaise), 1);
  return (
    <View className="gap-3">
      {rows.map((r) => (
        <View
          key={r.key}
          className="gap-2"
          accessible
          accessibilityLabel={`${r.name}, ${formatINR(r.totalPaise)}${r.meta ? `, ${r.meta}` : ""}`}
        >
          <View className="flex-row items-baseline justify-between gap-2">
            <Text variant="body-strong" className="flex-1" numberOfLines={1}>
              {r.name}
            </Text>
            {r.meta && <Text variant="caption">{r.meta}</Text>}
          </View>
          <View className="flex-row items-center gap-3">
            <View className="h-2 flex-1 overflow-hidden rounded-full bg-surface-muted">
              <View
                className={cn("h-full rounded-full", r.fill)}
                style={{ width: `${Math.max((r.totalPaise / max) * 100, 3)}%` }}
              />
            </View>
            <Text variant="label" style={{ fontVariant: ["tabular-nums"] }} className="w-16 text-right">
              {formatINRCompact(r.totalPaise)}
            </Text>
          </View>
        </View>
      ))}
    </View>
  );
}

/**
 * Home (A6, UX-PRINCIPLES §2.2): "Where did my money go this month?" At most 5 blocks: the money
 * card, payments to tag (only when there are some), top items and recent payments.
 */
export default function Home() {
  const { mutate } = useDb();
  const capture = useCapture();
  const { openAdd, openDetail, notify, isPendingDelete } = usePaymentsUi();
  const reportScrollY = useQuickAddScrollReporter();
  const now = useNow();
  const { monthOffset, earliestOffset, setMonthOffset, openMonthPicker } = useMonthPeriod();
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
  const taggedCount = useQuery(countTaggedPayments);
  const s = useQuery((db) => monthSummary(db, summaryAsOf(now), monthOffset), [now, monthOffset]);
  const toTagCount = useQuery(countToTag);
  const toTagRaw = useQuery((db) => listToTag(db, 3));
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

  if (totalPayments === 0 && !owedRows.length) {
    return (
      <Screen title="kharcha" subtitle={SCREEN_COPY.home.subtitle} headerBrand={<BrandLockup />} bottomInset={false}>
        <ScrollView contentContainerClassName="flex-grow justify-center px-2 pb-24" showsVerticalScrollIndicator={false}>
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
                <Button onPress={() => openAdd()}>Add payment</Button>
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

  const canGoNext = monthOffset < 0;
  const headerCenter = (
    <View className="min-w-0 flex-1 flex-row items-center justify-center">
      <View className="flex-row items-center rounded-full bg-surface-muted px-1 py-0.5">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Previous month"
          accessibilityState={{ disabled: monthOffset <= earliestOffset }}
          disabled={monthOffset <= earliestOffset}
          hitSlop={6}
          onPress={() => setMonthOffset(monthOffset - 1)}
          className={cn("h-9 w-9 items-center justify-center rounded-full active:bg-surface", monthOffset <= earliestOffset && "opacity-35")}
        >
          <ChevronLeft size={16} className="text-text" />
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={`Choose month, ${monthName(now, monthOffset)}`} onPress={openMonthPicker} className="min-h-9 max-w-[132px] justify-center px-1.5">
          <Text variant="label" maxFontSizeMultiplier={1.25} numberOfLines={1}>{monthName(now, monthOffset)}</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Next month"
          accessibilityState={{ disabled: !canGoNext }}
          disabled={!canGoNext}
          hitSlop={6}
          onPress={() => setMonthOffset(monthOffset + 1)}
          className={cn("h-9 w-9 items-center justify-center rounded-full", canGoNext ? "active:bg-surface" : "opacity-35")}
        >
          <ChevronRight size={16} className="text-text" />
        </Pressable>
      </View>
    </View>
  );

  return (
    <Screen
      title="kharcha"
      subtitle={SCREEN_COPY.home.subtitle}
      headerBrand={<BrandLockup />}
      headerCenter={headerCenter}
      bottomInset={false}
    >
      <ScrollView
        contentContainerClassName="gap-3 px-5 pb-28"
        onScroll={(event) => reportScrollY(event.nativeEvent.contentOffset.y)}
        scrollEventThrottle={16}
      >
        <MoneyCard
          monthLabel={monthName(now, monthOffset)}
          thisMonthPaise={s.thisMonthPaise}
          lastMonthPaise={s.lastMonthPaise}
          lastMonthLabel={monthName(now, monthOffset - 1)}
          hasHistoryBeforePrevious={s.hasHistoryBeforePrevious}
          refundPaise={s.refundPaise}
          refundsExceedSpend={s.refundsExceedSpend}
          currentMonth={monthOffset === 0}
          onPress={() => router.navigate("/payments")}
        />

        {showBatteryTip && (
          <View className="gap-2 rounded-card border border-border bg-surface p-4">
            <View className="flex-row items-start justify-between gap-2">
              <View className="flex-1 gap-1">
                <Text variant="body-strong">Allow background SMS capture</Text>
                <Text variant="caption">
                  Android battery optimization may pause SMS capture while Kharcha is closed.
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Dismiss battery tip"
                onPress={() => mutate((db) => setSetting(db, "capture.batteryTipDismissed", "1"))}
                className="h-10 w-10 items-center justify-center rounded-full active:bg-surface-muted"
              >
                <X size={16} className="text-text-muted" />
              </Pressable>
            </View>
            <Button size="md" variant="secondary" onPress={openBatterySettings}>
              Open battery settings
            </Button>
          </View>
        )}

        {balanceGaps[0] && (
          <View className="gap-2 rounded-card bg-haldi-soft p-4">
            <View className="flex-row items-start justify-between gap-2">
              <View className="flex-1 gap-0.5">
                <Text variant="body-strong">
                  {formatINR(balanceGaps[0].missingPaise)} left your account (••{balanceGaps[0].last4}). Add it?
                </Text>
                <Text variant="caption">
                  Your bank balance dropped between messages without a matching payment record.
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Dismiss missing payment suggestion"
                onPress={() => mutate((db) => dismissBalanceGap(db, balanceGaps[0]!.id))}
                className="h-10 w-10 items-center justify-center rounded-full active:bg-surface-muted"
              >
                <X size={16} className="text-text-muted" />
              </Pressable>
            </View>
            <Button
              size="md"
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

        {showSmsGapBanner && (
          <View className="flex-row items-center justify-between gap-2 rounded-card border border-border bg-surface px-4 py-2.5">
            <Text variant="caption" className="flex-1 text-text-muted">
              No bank SMS captured lately. Add payments yourself anytime.
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Dismiss reminder"
              onPress={() => mutate((db) => setSetting(db, SMS_GAP_DISMISSED_AT_KEY, String(now)))}
              className="h-12 w-12 items-center justify-center rounded-full active:bg-surface-muted"
            >
              <X size={16} className="text-text-muted" />
            </Pressable>
          </View>
        )}

        {showBackupReminder && (
          <View className="gap-2 rounded-card border border-border bg-surface p-4">
            <View className="flex-row items-start justify-between gap-2">
              <View className="flex-1 gap-0.5">
                <Text variant="body-strong">Back up your Kharcha data</Text>
                <Text variant="caption">
                  No encrypted backup saved recently. A forgotten recovery phrase or password cannot be reset.
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Dismiss backup reminder"
                onPress={() => mutate((db) => setSetting(db, BACKUP_REMINDER_DISMISSED_AT_KEY, String(now)))}
                className="h-10 w-10 items-center justify-center rounded-full active:bg-surface-muted"
              >
                <X size={16} className="text-text-muted" />
              </Pressable>
            </View>
            <Button
              size="md"
              variant="secondary"
              onPress={() => {
                mutate((db) => setSetting(db, BACKUP_REMINDED_AT_KEY, String(now)));
                router.push("/backup");
              }}
            >
              Back up now
            </Button>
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

        {(s.topCategories[0] || s.topItems[0]) && (
          <View className="flex-row gap-3">
            {s.topCategories[0] && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Top category: ${s.topCategories[0].name}, ${formatINR(s.topCategories[0].totalPaise)}`}
                onPress={() =>
                  router.navigate({ pathname: "/payments", params: { categoryId: String(s.topCategories[0]!.id) } })
                }
                className="flex-1 justify-between gap-2 rounded-card border border-border bg-surface p-4 active:bg-surface-muted/60"
              >
                <View className="flex-row items-center justify-between gap-1">
                  <Text variant="caption" numberOfLines={1}>
                    Top category
                  </Text>
                  <ChevronRight size={14} className="text-text-faint" />
                </View>
                <View className="gap-1">
                  <View className="flex-row items-center gap-1.5">
                    <View className={cn("h-2.5 w-2.5 rounded-full", categoryColour(s.topCategories[0].name))} />
                    <Text variant="body-strong" className="flex-1" numberOfLines={1}>
                      {s.topCategories[0].name}
                    </Text>
                  </View>
                  <Text variant="heading" style={{ fontVariant: ["tabular-nums"] }}>
                    {formatINRCompact(s.topCategories[0].totalPaise)}
                  </Text>
                </View>
              </Pressable>
            )}
            {s.topItems[0] && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Top item: ${s.topItems[0].name}, ${formatINR(s.topItems[0].totalPaise)}`}
                onPress={() => router.push(`/item/${s.topItems[0]!.id}` as never)}
                className="flex-1 justify-between gap-2 rounded-card border border-border bg-surface p-4 active:bg-surface-muted/60"
              >
                <View className="flex-row items-center justify-between gap-1">
                  <Text variant="caption" numberOfLines={1}>
                    Top item
                  </Text>
                  <ChevronRight size={14} className="text-text-faint" />
                </View>
                <View className="gap-1">
                  <Text variant="body-strong" numberOfLines={1}>
                    {`${itemEmoji(s.topItems[0].name, s.topItems[0].categoryName)} ${s.topItems[0].name}`}
                  </Text>
                  <View className="flex-row items-baseline justify-between gap-2">
                    <Text variant="heading" style={{ fontVariant: ["tabular-nums"] }}>
                      {formatINRCompact(s.topItems[0].totalPaise)}
                    </Text>
                    <Text variant="caption" numberOfLines={1}>
                      {s.topItems[0].qty > s.topItems[0].count ? `${s.topItems[0].qty}×` : `${s.topItems[0].count}×`}
                    </Text>
                  </View>
                </View>
              </Pressable>
            )}
          </View>
        )}

        {owedRows.length > 0 && (
          <Section
            title="Owed to me"
            action={
              <Text variant="heading" style={{ fontVariant: ["tabular-nums"] }}>
                {formatINR(owed.totalPaise)}
              </Text>
            }
          >
            {owedRows.slice(0, 3).map((o, i, arr) => (
              <View key={o.id}>
                <View className="flex-row items-center gap-2">
                  <View className="flex-1">
                    <TransactionRow payment={o} onPress={openDetail} />
                  </View>
                  <Button
                    variant="secondary"
                    size="md"
                    onPress={() => {
                      mutate((db) => settleOwedPayment(db, o.id));
                      notify(`Marked ${formatINR(o.amountPaise)} settled`, () =>
                        mutate((db) => unsettleOwedPayment(db, o.id)),
                      );
                    }}
                  >
                    Got paid
                  </Button>
                </View>
                {i < arr.length - 1 && <Divider className="my-1" />}
              </View>
            ))}
          </Section>
        )}

        {taggedCount >= TAGGED_NEEDED && s.topItems.length > 1 && !(toTag.length > 0 && owedRows.length > 0) && (
          <Section
            title="Top items"
            action={
              <Button variant="tertiary" size="md" onPress={() => router.navigate("/items")}>
                Breakdown
              </Button>
            }
          >
            <Bars
              rows={s.topItems.slice(0, 4).map((i) => ({
                key: i.id,
                name: `${itemEmoji(i.name, i.categoryName)} ${i.name}`,
                totalPaise: i.totalPaise,
                meta: i.qty > i.count ? `${i.qty} bought` : `${i.count}×`,
                fill: categoryColour(i.categoryName),
              }))}
            />
          </Section>
        )}

        {recentRows.length > 0 && (
          <Section
            title="Recent"
            action={
              <Button variant="tertiary" size="md" onPress={() => router.navigate("/payments")}>
                See all
              </Button>
            }
          >
            {recentRows.slice(0, RECENT_ROWS).map((p, i, arr) => (
              <TransactionRow
                key={p.id}
                payment={p}
                onPress={openDetail}
                showDivider={i < arr.length - 1}
              />
            ))}
          </Section>
        )}
      </ScrollView>
    </Screen>
  );
}
