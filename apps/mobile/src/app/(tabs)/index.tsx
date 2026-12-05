import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { router } from "expo-router";
import { useDb, useQuery } from "@/db/provider";
import {
  countPayments,
  countTaggedPayments,
  countToTag,
  createAutoRule,
  listOwedToMe,
  listToTag,
  monthSummary,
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
import { monthName } from "@/lib/days";
import { categoryColour, itemEmoji } from "@/lib/starter";
import { useCapture } from "@/capture/capture-provider";
import { IMPORT_CHOICES, hasSmsPermission, requestSmsPermission, setSmsEnabled } from "@/capture/sms";
import { dismissTagPrompt } from "@/capture/tag-prompts";
import { usePaymentsUi } from "@/components/payments/payments-ui";
import { useNow } from "@/hooks/use-now";
import { TransactionRow } from "@/components/kharcha/transaction-row";
import { MoneyCard } from "@/components/kharcha/money-card";
import { InboxCard } from "@/components/kharcha/inbox-card";
import { Button, Chip, Divider, Empty, Section, Text, cn } from "@/components/ui/primitives";
import { Screen } from "@/components/ui/screen";
import { ChevronLeft, ChevronRight } from "@/components/ui/icons";
import { useQuickAddScrollReporter } from "@/components/navigation/quick-add-scroll-context";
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
  const [monthOffset, setMonthOffset] = useState(0);
  const [importDays, setImportDays] = useState<number>(90);
  const totalPayments = useQuery((db) => countPayments(db));
  const taggedCount = useQuery(countTaggedPayments);
  const s = useQuery((db) => monthSummary(db, now, monthOffset), [now, monthOffset]);
  const toTagCount = useQuery(countToTag);
  const toTagRaw = useQuery((db) => listToTag(db, 3));
  const toTag = toTagRaw.filter((p) => !isPendingDelete(p.id));
  const tops = useQuery((db) => new Map(toTagRaw.map((p) => [p.id, tagSuggestions(db, p.id, 1)[0] ?? null])), [toTagRaw]);
  const owed = useQuery(listOwedToMe);
  const owedRows = owed.rows.filter((p) => !isPendingDelete(p.id));
  const recentRows = s.recent.filter((p) => !isPendingDelete(p.id));

  const smsActive = capture.enabled && hasSmsPermission();

  async function quickEnableSms(days: number) {
    const ok = await requestSmsPermission();
    if (!ok) {
      router.push("/capture");
      return;
    }
    mutate((db) => setSmsEnabled(db, true, days));
    notify(`Checking bank SMS from the last ${days} days`);
  }

  if (totalPayments === 0 && !owedRows.length) {
    return (
      <Screen title="kharcha" headerBrand={<BrandLockup />} settingsAlertDot={!smsActive} bottomInset={false}>
        <Empty
          layout="centered"
          illustration="emptyHomeSms"
          title="Fill payments from bank messages"
          body={
            smsActive
              ? "Bank SMS capture is active. Pull in recent messages or add a payment yourself."
              : "Whenever you pay by UPI, Kharcha logs the amount and asks what it was."
          }
          action={
            <View className="w-full gap-3">
              {!smsActive ? (
                <>
                  <Button onPress={() => router.push("/capture")}>Allow SMS</Button>
                  <Button variant="secondary" onPress={() => openAdd()}>
                    Add payment yourself
                  </Button>
                </>
              ) : (
                <>
                  <View className="flex-row justify-center gap-2">
                    {IMPORT_CHOICES.map((d) => (
                      <Chip key={d} label={`${d} days`} selected={importDays === d} onPress={() => setImportDays(d)} />
                    ))}
                  </View>
                  <Button onPress={() => void quickEnableSms(importDays)} loading={capture.running}>
                    Import {importDays} days
                  </Button>
                  <Button variant="secondary" onPress={() => openAdd()}>
                    Add payment yourself
                  </Button>
                </>
              )}
            </View>
          }
        />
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
          hitSlop={6}
          onPress={() => setMonthOffset((m) => m - 1)}
          className="h-9 w-9 items-center justify-center rounded-full active:bg-surface"
        >
          <ChevronLeft size={16} className="text-text" />
        </Pressable>
        <Text variant="label" className="px-1.5" numberOfLines={1}>
          {monthName(now, monthOffset)}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Next month"
          accessibilityState={{ disabled: !canGoNext }}
          disabled={!canGoNext}
          hitSlop={6}
          onPress={() => setMonthOffset((m) => Math.min(0, m + 1))}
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
      headerBrand={<BrandLockup />}
      headerCenter={headerCenter}
      settingsAlertDot={!smsActive}
      bottomInset={false}
    >
      <ScrollView
        contentContainerClassName="gap-3 px-5 pb-28"
        onScroll={(event) => reportScrollY(event.nativeEvent.contentOffset.y)}
        scrollEventThrottle={16}
      >
        <MoneyCard
          monthLabel={monthOffset === 0 ? `${monthName(now, 0)} (to date)` : monthName(now, monthOffset)}
          thisMonthPaise={s.thisMonthPaise}
          lastMonthPaise={s.lastMonthPaise}
          lastMonthLabel={monthOffset === 0 ? `${monthName(now, -1)} (full month)` : monthName(now, monthOffset - 1)}
          receivedPaise={s.receivedPaise}
          refundsExceedSpend={s.refundsExceedSpend}
          onPress={() => router.navigate("/items")}
        />

        <InboxCard
          total={toTag.length === 0 && toTagCount <= toTagRaw.length ? 0 : toTagCount}
          rows={toTag}
          showWhenEmpty={monthOffset === 0}
          topSuggestion={(id) => tops.get(id) ?? null}
          onOpen={openDetail}
          onReviewAll={() => router.navigate({ pathname: "/payments", params: { status: "untagged" } })}
          onAccept={(p, tag) => {
            const offer = mutate((db) => {
              tagPayment(db, p.id, [tag.itemId]);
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
            mutate((db) => skipPayment(db, p.id));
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

        <Section
          title="Recent"
          action={
            <Button variant="tertiary" size="md" onPress={() => router.navigate("/payments")}>
              See all
            </Button>
          }
        >
          {recentRows.length ? (
            recentRows.slice(0, RECENT_ROWS).map((p, i, arr) => (
              <TransactionRow
                key={p.id}
                payment={p}
                onPress={openDetail}
                showDivider={i < arr.length - 1}
              />
            ))
          ) : (
            <Text variant="caption">No payments recorded in {monthName(now, monthOffset)}.</Text>
          )}
        </Section>
      </ScrollView>
    </Screen>
  );
}
