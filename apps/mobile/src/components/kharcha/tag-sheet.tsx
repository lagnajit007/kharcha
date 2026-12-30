import { useMemo, useState } from "react";
import { ScrollView, View } from "react-native";
import { BottomSheetScrollView, BottomSheetTextInput } from "@gorhom/bottom-sheet";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import { useDb, useQuery } from "@/db/provider";
import {
  InputError,
  addItem,
  createAutoRule,
  getPayment,
  itemUsage,
  listItems,
  markPaidForOther,
  setPaymentKind,
  shouldOfferAutoRule,
  skipPayment,
  tagCreditChoice,
  tagPayment,
  tagSuggestions,
  undoPaidForOtherSplit,
  unskipPayment,
  untagPayment,
  type ItemRow,
} from "@/db/repo";
import { formatINR } from "@/lib/money";
import { dayLabel, formatTime, istDayKey } from "@/lib/days";
import { itemEmoji } from "@/lib/starter";
import { dismissTagPrompt } from "@/capture/tag-prompts";
import { dispatchPendingAlerts } from "@/capture/alerts";
import { useNow } from "@/hooks/use-now";
import { ChevronRight } from "@/components/ui/icons";
import { Money } from "@/components/ui/money";
import { Button, Chip, DashedDivider, Text, cn, inputClass } from "@/components/ui/primitives";
import { MerchantAvatar } from "./merchant-avatar";
import { OwedForm } from "./owed-form";

const GROUP_SIZE = 6;

export type TagActionOffer = { label: string; onPress: () => void };

/**
 * Tag sheet, "What was it?" (DESIGN.md §6, UX-PRINCIPLES §2.1, PRD C2–C6). Exactly 3 suggestions +
 * More; one tap tags, with Undo (and an Auto-tag offer after 10 matching payments) in the snackbar.
 */
export function TagSheet({
  paymentId,
  onTagged,
  onDetails,
}: {
  paymentId: number;
  /** Called after a tag, skip, or owed action is saved, with snackbar text, optional Undo, and optional action. */
  onTagged: (message: string, undo?: () => void, action?: TagActionOffer) => void;
  /** "Split or add details": the full edit form. */
  onDetails: () => void;
}) {
  const { mutate } = useDb();
  const now = useNow();
  const p = useQuery((db) => getPayment(db, paymentId), [paymentId]);
  const suggestions = useQuery((db) => tagSuggestions(db, paymentId), [paymentId]);
  const [mode, setMode] = useState<"main" | "more" | "owed">("main");
  const [splitError, setSplitError] = useState<string>();

  const insets = useSafeAreaInsets();
  if (!p) return null;

  function tag(items: { id: number; name: string }[]) {
    const offerRule = mutate((db) => {
      tagPayment(
        db,
        paymentId,
        items.map((i) => i.id),
      );
      dispatchPendingAlerts(db);
      if (items.length === 1 && p!.shopId && shouldOfferAutoRule(db, p!.shopId, p!.amountPaise, items[0].id)) {
        return { shopId: p!.shopId, amountPaise: p!.amountPaise, item: items[0] };
      }
      return null;
    });
    dismissTagPrompt(paymentId);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    const action: TagActionOffer | undefined = offerRule
      ? {
          label: "Auto-tag",
          onPress: () => mutate((db) => createAutoRule(db, offerRule.shopId, offerRule.amountPaise, offerRule.item.id)),
        }
      : undefined;
    onTagged(
      `Tagged ${formatINR(p!.amountPaise)} as ${items.map((i) => i.name).join(", ")}`,
      () => mutate((db) => untagPayment(db, paymentId)),
      action,
    );
  }

  function skip() {
    mutate((db) => skipPayment(db, paymentId));
    dismissTagPrompt(paymentId);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    onTagged(`Skipped ${formatINR(p!.amountPaise)}`, () => mutate((db) => unskipPayment(db, paymentId)));
  }

  function tagCredit(choice: "money_received" | "friend_paid_back" | "self_transfer" | "refund" | "ignore") {
    const prevKind = p!.kind;
    const prevStatus = p!.status;
    mutate((db) => tagCreditChoice(db, paymentId, choice));
    dismissTagPrompt(paymentId);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    const label =
      choice === "money_received"
        ? "money received"
        : choice === "self_transfer"
          ? "self-transfer"
          : choice === "refund"
            ? "refund"
            : choice === "friend_paid_back"
              ? "paid back"
              : "ignored";
    onTagged(`Marked ${formatINR(p!.amountPaise)} as ${label}`, () =>
      mutate((db) => {
        if (choice === "ignore") unskipPayment(db, paymentId);
        else setPaymentKind(db, paymentId, prevKind);
        if (prevStatus === "untagged") untagPayment(db, paymentId);
      }),
    );
  }

  return (
    <BottomSheetScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 12) + 12 }}
      contentContainerClassName="gap-5 bg-surface px-5 pb-6 pt-2"
    >
      <View className="gap-3 pt-1">
        <View className="flex-row items-center gap-3">
          <MerchantAvatar merchant={p.merchant} shopId={p.shopId} displayName={p.shopName} size={44} />
          <View className="flex-1 gap-0.5">
            <Text variant="body-strong" numberOfLines={1}>
              {p.shopName ?? "Payment"}
            </Text>
            <Text variant="caption" numberOfLines={1}>
              {dayLabel(istDayKey(p.occurredAt), now)} · {formatTime(p.occurredAt)}
            </Text>
          </View>
        </View>
        <View className="items-center py-3"><Money paise={p.amountPaise} size="overview" credit={p.direction === "credit"} /></View>
        <DashedDivider className="mt-1" />
      </View>

      {mode === "main" && p.direction === "credit" && (
        <>
          <Text variant="heading">What was this?</Text>
          <View className="flex-row flex-wrap gap-2">
            <Chip
              label="Money received"
              suggested
              selected={p.kind === "spend" && p.status === "tagged"}
              onPress={() => tagCredit("money_received")}
            />
            <Chip
              label="Paid me back"
              suggested
              selected={p.kind === "reimbursable"}
              onPress={() => tagCredit("friend_paid_back")}
            />
            <Chip
              label="Self-transfer"
              selected={p.kind === "self_transfer"}
              onPress={() => tagCredit("self_transfer")}
            />
            <Chip
              label="Refund"
              selected={p.kind === "refund"}
              onPress={() => tagCredit("refund")}
            />
            <Chip label="Ignore" onPress={() => tagCredit("ignore")} />
          </View>
          <Button variant="secondary" size="md" onPress={onDetails}>
            Edit details
          </Button>
        </>
      )}

      {mode === "main" && p.direction !== "credit" && (
        <>
          <Text variant="heading">What did you buy?</Text>
          <View className="flex-row flex-wrap gap-2">
            {suggestions.map((s) => (
              <Chip
                key={s.itemId}
                label={s.name}
                emoji={itemEmoji(s.name, s.category)}
                suggested
                selected={s.preselect}
                accessibilityHint="Double-tap to tag"
                onPress={() => tag([{ id: s.itemId, name: s.name }])}
              />
            ))}
            <Chip
              label="More"
              icon={<ChevronRight size={16} className="text-neem" />}
              onPress={() => setMode("more")}
              accessibilityHint="Shows every item"
            />
          </View>
          <Button variant="secondary" size="md" onPress={onDetails}>
            Split or add details
          </Button>
          <View className="flex-row items-center justify-between gap-2">
            <Button variant="tertiary" size="md" onPress={() => setMode("owed")}>
              Paid for someone
            </Button>
            <Button variant="tertiary" size="md" onPress={skip}>
              Skip
            </Button>
          </View>
        </>
      )}

      {mode === "more" && (
        <ScrollView className="max-h-96" keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <MoreList onPick={(item) => tag([item])} onBack={() => setMode("main")} />
        </ScrollView>
      )}

      {mode === "owed" && (
        <OwedForm
          amountPaise={p.amountPaise}
          shopName={p.shopName}
          occurredLabel={dayLabel(istDayKey(p.occurredAt), now)}
          hasItems={p.lines.length > 0}
          onClearItems={() => mutate((db) => untagPayment(db, paymentId))}
          onCancel={() => {
            setSplitError(undefined);
            setMode("main");
          }}
          onSave={(opts) => {
            try {
              const res = mutate((db) => markPaidForOther(db, paymentId, opts));
              const owedTotal =
                opts.mySharePaise !== null && opts.mySharePaise !== undefined
                  ? p.amountPaise - opts.mySharePaise
                  : p.amountPaise;
              setSplitError(undefined);
              dismissTagPrompt(paymentId);
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
              onTagged(
                opts.personName
                  ? `${formatINR(owedTotal)} marked as owed by ${opts.personName}`
                  : `${formatINR(owedTotal)} marked as owed`,
                () => mutate((db) => undoPaidForOtherSplit(db, paymentId, res.previousState, res.createdIds)),
              );
            } catch (error) {
              setSplitError(error instanceof InputError ? error.message : "Couldn't split this payment. Try again.");
            }
          }}
        />
      )}
      {splitError && <Text className="px-5 pb-3 text-label text-sindoor">{splitError}</Text>}
    </BottomSheetScrollView>
  );
}

function MoreList({ onPick, onBack }: { onPick: (item: { id: number; name: string }) => void; onBack: () => void }) {
  const { mutate } = useDb();
  const items = useQuery((db) => listItems(db, { includeArchived: false }));
  const usage = useQuery(itemUsage);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [newName, setNewName] = useState<string | null>(null);
  const [error, setError] = useState<string>();

  const byUse = (a: ItemRow, b: ItemRow) =>
    (usage.get(b.id)?.uses ?? 0) - (usage.get(a.id)?.uses ?? 0) || a.name.localeCompare(b.name);
  const recent = useMemo(
    () =>
      items
        .filter((i) => usage.has(i.id))
        .sort((a, b) => usage.get(b.id)!.lastAt - usage.get(a.id)!.lastAt)
        .slice(0, 6),
    [items, usage],
  );
  const groups = useMemo(() => {
    const m = new Map<string, ItemRow[]>();
    for (const i of items) m.set(i.categoryName ?? "Other", [...(m.get(i.categoryName ?? "Other") ?? []), i]);
    // "Other" always goes last (UX §2.1: it's only for items that fit nowhere).
    return [...m.entries()]
      .map(([name, list]) => [name, list.sort(byUse)] as const)
      .sort(([a], [b]) => (a === "Other" ? 1 : b === "Other" ? -1 : 0));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, usage]);
  const q = query.trim().toLowerCase();
  const matches = q ? items.filter((i) => i.name.toLowerCase().includes(q)).sort(byUse) : [];

  const chip = (i: ItemRow) => (
    <Chip key={i.id} label={i.name} emoji={itemEmoji(i.name, i.categoryName)} onPress={() => onPick(i)} />
  );

  function create() {
    try {
      const name = (newName ?? "").trim();
      const id = mutate((db) => addItem(db, name));
      onPick({ id, name });
    } catch (e) {
      setError(e instanceof InputError ? e.message : "Couldn't add that item.");
    }
  }

  return (
    <View className="gap-4">
      <View className="flex-row items-center justify-between">
        <Text variant="heading">All items</Text>
        <Button variant="tertiary" size="md" onPress={onBack}>
          Back
        </Button>
      </View>
      <BottomSheetTextInput
        accessibilityLabel="Search items"
        placeholder="Search items"
        placeholderClassName="text-text-faint"
        value={query}
        onChangeText={setQuery}
        className={inputClass}
      />
      {q ? (
        <View className="flex-row flex-wrap gap-2">
          {matches.length ? matches.map(chip) : <Text className="text-text-muted">No item called “{query}” yet.</Text>}
        </View>
      ) : (
        <>
          {recent.length > 0 && (
            <View className="gap-2">
              <Text variant="label" className="text-text-muted">
                Recent
              </Text>
              <View className="flex-row flex-wrap gap-2">{recent.map(chip)}</View>
            </View>
          )}
          {groups.map(([name, list]) => (
            <View key={name} className="gap-2">
              <Text variant="label" className="text-text-muted">
                {name}
              </Text>
              <View className="flex-row flex-wrap gap-2">
                {(open[name] ? list : list.slice(0, GROUP_SIZE)).map(chip)}
                {list.length > GROUP_SIZE && (
                  <Chip label={open[name] ? "Show less" : `Show all (${list.length})`} onPress={() => setOpen((prev) => ({ ...prev, [name]: !prev[name] }))} />
                )}
              </View>
            </View>
          ))}
        </>
      )}
      {newName === null ? (
        <Button variant="tertiary" size="md" className="self-start" onPress={() => setNewName(query.trim())}>
          + New item
        </Button>
      ) : (
        <View className="gap-2">
          <BottomSheetTextInput
            accessibilityLabel="New item name"
            placeholder="Name, e.g. Cold drink"
            placeholderClassName="text-text-faint"
            value={newName}
            onChangeText={setNewName}
            className={cn(inputClass, error && "border-[1.5px] border-sindoor")}
          />
          {error && <Text className="text-label text-sindoor">{error}</Text>}
          <Button variant="secondary" size="md" disabled={!newName.trim()} onPress={create}>
            Add and tag
          </Button>
        </View>
      )}
    </View>
  );
}
