import { useEffect, useMemo, useRef, useState, type ComponentRef } from "react";
import { Keyboard, Pressable, View, type TextInput } from "react-native";
import * as Crypto from "expo-crypto";
import { BottomSheetScrollView, BottomSheetTextInput } from "@gorhom/bottom-sheet";
import * as Haptics from "expo-haptics";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useDb, useQuery } from "@/db/provider";
import { getSetting, InputError, listItems, listShops, savePayment, setSetting, suggestItems, updatePayment, type PaymentRow } from "@/db/repo";
import { formatINR, parseRupees } from "@/lib/money";
import { fillLastWithRemainder } from "@/lib/split";
import { ItemSplitTree } from "@/components/kharcha/ItemSplitTree";
import { BETA_FEATURES } from "@/lib/features";
import { UPI_APPS, appLabel, itemEmoji } from "@/data/seed";
import { rankItemSuggestions } from "@/logic/suggestions";
import { dispatchPendingAlerts } from "@/capture/alerts";
import { Button, Chip, ListGroup, Text, cn, inputClass } from "@/components/ui/primitives";
import { PickerSheet, type PickerOption } from "@/components/ui/PickerSheet";
import { RowLink } from "@/components/ui/RowLink";
import { useThemeColors } from "@/components/ui/theme";
import {
  buildInput,
  daysAgo,
  evenSplit,
  formStatus,
  hydrateEditingLines,
  keyForItem,
  keyForNew,
  updateSplitForSelection,
} from "./payment-form";

const MAX_SHOP_CHIPS = 4;
const LAST_UPI_APP_KEY = "payments.lastUpiApp";
const DAY_CHOICES = ["Today", "Yesterday", "2 days ago"] as const;
const DATE_OPTIONS: PickerOption[] = DAY_CHOICES.map((label, idx) => ({ value: String(idx), label }));
const UPI_APP_OPTIONS: PickerOption[] = UPI_APPS.map((a) => ({ value: a.value, label: a.label }));
const norm = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();

const fieldClass = inputClass;

/**
 * Add payment (A4) and edit (A5) in one form. For a known shop: amount → tap the shop chip → Save,
 * with items and UPI app pre-filled from shop memory.
 */
export function PaymentForm({
  editing,
  duplicate,
  prefillAmountPaise,
  onDone,
  onPasteReceipt,
}: {
  editing?: PaymentRow | null;
  duplicate?: PaymentRow | null;
  /** Starting amount, e.g. from an unrecognised bank SMS. */
  prefillAmountPaise?: number | null;
  onDone: (message: string) => void;
  onPasteReceipt?: () => void;
}) {
  const { db, mutate } = useDb();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const shops = useQuery(listShops);
  const items = useQuery((db) => listItems(db, { includeArchived: false }));
  const seed = editing ?? duplicate ?? null;

  const initialLines = useMemo(
    () => (seed ? hydrateEditingLines(seed.lines, seed.discountPaise ?? 0) : null),
    [seed],
  );

  const lastUpiApp = useQuery((d) => getSetting(d, LAST_UPI_APP_KEY, "gpay"));
  const [amountText, setAmountText] = useState(
    seed ? String(seed.amountPaise / 100) : prefillAmountPaise ? String(prefillAmountPaise / 100) : "",
  );
  const [discountPaise, setDiscountPaise] = useState(seed?.discountPaise ?? 0);
  const [shopName, setShopName] = useState(seed?.shopName ?? "");
  const [upiApp, setUpiApp] = useState(seed?.upiApp ?? lastUpiApp);
  const [selected, setSelected] = useState<string[]>(initialLines?.selected ?? []);
  const [splitText, setSplitText] = useState<Record<string, string>>(initialLines?.splitText ?? {});
  const [qtyByKey, setQtyByKey] = useState<Record<string, number>>(initialLines?.qtyByKey ?? {});
  const [newItems, setNewItems] = useState<string[]>(initialLines?.newItems ?? []);
  const [unlinkedKeys] = useState<string[]>(initialLines?.unlinkedKeys ?? []);
  const [itemDraft, setItemDraft] = useState("");
  const [note, setNote] = useState(seed?.note ?? "");
  const [dayOffset, setDayOffset] = useState(0);
  const [appPickerOpen, setAppPickerOpen] = useState(false);
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const [itemPickerOpen, setItemPickerOpen] = useState(false);
  const [showMoreDetails, setShowMoreDetails] = useState(Boolean(seed?.note));
  const [showCustomItem, setShowCustomItem] = useState(false);
  const [swapItemKey, setSwapItemKey] = useState<string | null>(null);
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);
  const [footerHeight, setFooterHeight] = useState(96);
  const [submissionKey] = useState(() => Crypto.randomUUID());
  const submissionTimestampRef = useRef<number | null>(null);
  const savingRef = useRef(false);
  const amountRef = useRef<ComponentRef<typeof TextInput>>(null);
  const scrollRef = useRef<ComponentRef<typeof BottomSheetScrollView>>(null);

  useEffect(() => {
    if (seed) return;
    const t = setTimeout(() => amountRef.current?.focus(), 220);
    return () => clearTimeout(t);
  }, [seed]);

  const amountPaise = parseRupees(amountText);
  const matched = shops.find(
    (s) => norm(s.displayName) === norm(shopName) || s.aliases.some((a) => norm(a) === norm(shopName)),
  );
  const suggestions = useQuery(
    (db) => (matched ? suggestItems(db, matched.id, amountPaise) : []),
    [matched?.id, amountPaise],
  );

  // Spec 03: rank via pure weighted suggestions helper and expose max 3 item suggestions + "More".
  const { topItemChips, allPickerOptions, itemChips } = useMemo(() => {
    const statById = new Map(suggestions.map((s) => [s.itemId, s]));
    const ranked = rankItemSuggestions({
      candidates: items.map((it, idx) => {
        const st = statById.get(it.id);
        return {
          itemId: it.id,
          name: it.name,
          categoryName: it.categoryName,
          shopCount: st?.timesChosen ?? 0,
          shopAmountCount: st && amountPaise ? st.timesChosen : 0,
          timeOfDayCount: 0,
          lastUsedAt: st ? 10_000 - idx : 1_000 - idx,
        };
      }),
      amountPaise,
    });
    const rankedList = [...ranked.top3, ...ranked.rest].map((r) => ({
      key: keyForItem(r.itemId),
      label: r.name,
      categoryName: r.categoryName ?? undefined,
    }));
    const customList = [
      ...newItems.map((n) => ({ key: keyForNew(n), label: n, categoryName: undefined })),
      ...unlinkedKeys.map((key) => ({ key, label: "Unlinked receipt line", categoryName: undefined })),
    ];
    const allChips = [...rankedList, ...customList];
    const top3Keys = new Set(ranked.top3.map((r) => keyForItem(r.itemId)));
    const visibleChips = [
      ...allChips.filter((c) => top3Keys.has(c.key) || selected.includes(c.key)),
    ];
    const pickerOpts: PickerOption[] = allChips.map((c) => ({
      value: c.key,
      label: c.label,
      subtitle: c.categoryName,
      emoji: itemEmoji(c.label, c.categoryName),
    }));
    return { topItemChips: visibleChips, allPickerOptions: pickerOpts, itemChips: allChips };
  }, [suggestions, items, amountPaise, newItems, unlinkedKeys, selected]);

  const shopChips = useMemo(() => {
    const q = norm(shopName);
    return (q ? shops.filter((s) => norm(s.displayName).includes(q)) : shops).slice(0, MAX_SHOP_CHIPS);
  }, [shops, shopName]);

  function choose(keys: string[], nextDiscount = discountPaise, preserve = false) {
    setSelected(keys);
    setSplitText(
      preserve
        ? updateSplitForSelection(amountPaise, selected, keys, splitText, nextDiscount)
        : evenSplit(amountPaise, keys, nextDiscount),
    );
  }

  /** Picking a known shop pre-fills its usual item and app (only on new payments). */
  function pickShop(name: string) {
    setShopName(name);
    // A chosen shop usually completes the form; close the keyboard so Save is in view.
    Keyboard.dismiss();
    if (seed) return;
    const shop = shops.find((s) => s.displayName === name);
    if (!shop) return;
    const pre = suggestItems(db, shop.id, amountPaise)
      .filter((x) => x.preselect)
      .map((x) => keyForItem(x.itemId));
    choose(pre);
  }

  function toggle(key: string) {
    const next = selected.includes(key) ? selected.filter((k) => k !== key) : [...selected, key];
    choose(next, discountPaise, true);
  }

  function addItem() {
    const name = itemDraft.trim().replace(/\s+/g, " ");
    if (!name) return;
    const existing = items.find((i) => norm(i.name) === norm(name));
    const key = existing ? keyForItem(existing.id) : keyForNew(name);
    if (!existing && !newItems.some((n) => norm(n) === norm(name))) setNewItems([...newItems, name]);
    if (!selected.includes(key)) choose([...selected, key], discountPaise, true);
    setItemDraft("");
  }

  const status = formStatus(amountText, selected, splitText, discountPaise);

  function save() {
    if (savingRef.current) return;
    setError(undefined);
    const built = buildInput({
      amountText,
      shopName,
      upiApp,
      note,
      discountPaise,
      occurredAt: editing ? undefined : dayOffset ? daysAgo(Date.now(), dayOffset) : undefined,
      selected,
      splitText,
      qtyByKey,
      unlinkedKeys,
    });
    if (!built.ok) return setError(built.error);
    savingRef.current = true;
    setSaving(true);
    try {
      const submissionTime = editing ? undefined : (submissionTimestampRef.current ??= Date.now());
      mutate((db) => {
        setSetting(db, LAST_UPI_APP_KEY, upiApp);
        if (editing) {
          updatePayment(db, editing.id, built.input);
        } else {
          savePayment(db, {
            ...built.input,
            occurredAt: daysAgo(submissionTime!, dayOffset),
            idempotencyKey: submissionKey,
          });
        }
      });
      // The payment is already committed here. A local notification is optional platform work;
      // if it fails, do not report the saved payment as a failed save or leave its list stale.
      try {
        mutate((currentDb) => dispatchPendingAlerts(currentDb));
      } catch {
        // This optional platform step must not change the committed payment's save feedback.
      }
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      onDone(`${editing ? "Updated" : "Saved"} ${formatINR(built.input.amountPaise)} at ${shopName.trim()}`);
    } catch (e) {
      savingRef.current = false;
      setSaving(false);
      setError(e instanceof InputError ? e.message : "Couldn't save. Please try again.");
    }
  }

  const labelFor = (key: string) => itemChips.find((c) => c.key === key)?.label ?? key.slice(4);

  const scrollFieldIntoView = () => {
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 160);
  };

  return (
    <View className="flex-1">
      <BottomSheetScrollView
        ref={scrollRef}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: footerHeight + 36 }}
        contentContainerClassName="gap-5 px-5 pt-1"
      >
        <View className="flex-row items-center justify-between gap-2">
          <Text variant="title">{editing ? "Edit payment" : duplicate ? "Duplicate payment" : "Add payment"}</Text>
          {BETA_FEATURES.receiptShareOcr && !seed && onPasteReceipt && (
            <Button variant="tertiary" size="md" onPress={onPasteReceipt}>
              Paste receipt
            </Button>
          )}
        </View>

        <View className="gap-2">
          <Text variant="label">Amount</Text>
          <View className="min-h-[72px] flex-row items-center rounded-input border border-border bg-surface px-3.5 py-2">
            <Text
              maxFontSizeMultiplier={1.4}
              style={{ fontSize: 26, lineHeight: 34, includeFontPadding: false }}
              className="font-sans-semibold text-text-muted"
            >
              ₹
            </Text>
            <BottomSheetTextInput
              ref={amountRef as never}
              accessibilityLabel="Amount"
              keyboardType="decimal-pad"
              inputMode="decimal"
              value={amountText}
              onChangeText={(t) => {
                setAmountText(t);
                setSplitText(evenSplit(parseRupees(t), selected, discountPaise));
              }}
              placeholder="0"
              placeholderTextColor={colors.textFaint}
              maxFontSizeMultiplier={1.4}
              style={{
                fontSize: 44,
                lineHeight: 54,
                includeFontPadding: false,
                textAlignVertical: "center",
                fontVariant: ["tabular-nums"],
              }}
              className="min-h-[56px] flex-1 px-2 py-1 font-sans-semibold text-text"
            />
          </View>
        </View>

        <View className="gap-2">
          <Text variant="label">Paid to</Text>
          <BottomSheetTextInput
            accessibilityLabel="Paid to"
            placeholder="Shop or person"
            placeholderTextColor={colors.textFaint}
            value={shopName}
            onChangeText={setShopName}
            className={fieldClass}
            maxLength={120}
          />
          {shopChips.length > 0 && (
            <View className="flex-row flex-wrap gap-2">
              {shopChips.map((s) => (
                <Chip
                  key={s.id}
                  label={s.displayName}
                  selected={matched?.id === s.id}
                  onPress={() => pickShop(s.displayName)}
                />
              ))}
            </View>
          )}
        </View>

        <View className="gap-2">
          <Text variant="label">What did you buy?</Text>
          <View className="flex-row flex-wrap gap-2">
            {topItemChips.map((c) => (
              <Chip key={c.key} label={c.label} selected={selected.includes(c.key)} onPress={() => toggle(c.key)} />
            ))}
            <Chip label="More" onPress={() => setItemPickerOpen(true)} />
          </View>
          {showCustomItem && (
            <View className="flex-row items-center gap-2 pt-1">
              <BottomSheetTextInput
                accessibilityLabel="Something else?"
                placeholder="Something else?"
                placeholderTextColor={colors.textFaint}
                value={itemDraft}
                onChangeText={setItemDraft}
                onFocus={scrollFieldIntoView}
                onSubmitEditing={addItem}
                className={cn(fieldClass, "flex-1")}
                maxLength={60}
              />
              <Button variant="secondary" onPress={addItem} disabled={!itemDraft.trim()}>
                Add
              </Button>
            </View>
          )}
        </View>

        <ListGroup>
          <RowLink label="Paid with" value={appLabel(upiApp)} onPress={() => setAppPickerOpen(true)} />
          {!editing && (
            <RowLink label="Date" value={DAY_CHOICES[dayOffset] ?? "Today"} onPress={() => setDatePickerOpen(true)} />
          )}
          <RowLink
            label="More details"
            value={note.trim() ? "Note added" : showMoreDetails ? "Hide" : "Note"}
            onPress={() => setShowMoreDetails((v) => !v)}
          />
        </ListGroup>

        {discountPaise > 0 && (
          <View className="flex-row items-center justify-between rounded-input bg-surface-muted px-3 py-2">
            <Text variant="caption">Receipt discount: -{formatINR(discountPaise)}</Text>
            <Button
              variant="tertiary"
              size="md"
              onPress={() => {
                setDiscountPaise(0);
                choose(selected, 0);
              }}
            >
              Remove
            </Button>
          </View>
        )}

        {selected.length === 1 && discountPaise === 0 && (
          <View className="flex-row items-center justify-between rounded-input border border-border bg-surface-muted px-3 py-2">
            <Text className="flex-1" numberOfLines={1}>
              Quantity · {labelFor(selected[0])}
            </Text>
            <View className="flex-row items-center gap-2">
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Decrease quantity for ${labelFor(selected[0])}`}
                hitSlop={6}
                onPress={() => setQtyByKey((q) => ({ ...q, [selected[0]]: Math.max(1, (q[selected[0]] ?? 1) - 1) }))}
                className="h-10 w-10 items-center justify-center rounded-full bg-surface active:bg-surface-muted"
              >
                <Text variant="heading">−</Text>
              </Pressable>
              <Text variant="body-strong" className="w-7 text-center" style={{ fontVariant: ["tabular-nums"] }}>
                {qtyByKey[selected[0]] ?? 1}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Increase quantity for ${labelFor(selected[0])}`}
                hitSlop={6}
                onPress={() => setQtyByKey((q) => ({ ...q, [selected[0]]: Math.min(99, (q[selected[0]] ?? 1) + 1) }))}
                className="h-10 w-10 items-center justify-center rounded-full bg-surface active:bg-surface-muted"
              >
                <Text variant="heading">+</Text>
              </Pressable>
            </View>
          </View>
        )}

        {amountPaise && selected.length < 2 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Split items"
            onPress={() => setItemPickerOpen(true)}
            className="min-h-10 self-start justify-center active:opacity-75"
          >
            <Text variant="label" className="text-neem">
              Split into multiple items
            </Text>
          </Pressable>
        ) : null}

        {(selected.length >= 2 || (selected.length === 1 && discountPaise > 0)) && (
          <ItemSplitTree
            editable
            useBottomSheetInputs
            shopLabel={shopName.trim() || "Payment"}
            totalPaise={(amountPaise ?? 0) + discountPaise}
            status={status}
            rows={selected.map((key) => ({
              key,
              label: labelFor(key),
              qty: qtyByKey[key] ?? 1,
              amountText: splitText[key] ?? "",
            }))}
            onChangeAmount={(key, next) => setSplitText((prev) => ({ ...prev, [key]: next }))}
            onSwapItem={(key) => {
              setSwapItemKey(key);
              setItemPickerOpen(true);
            }}
            onChangeQty={(key, delta) =>
              setQtyByKey((prev) => ({ ...prev, [key]: Math.min(99, Math.max(1, (prev[key] ?? 1) + delta)) }))
            }
            onSplitEqually={() => setSplitText(evenSplit(amountPaise, selected, discountPaise))}
            onFillRemainder={() => {
              const target = (amountPaise ?? 0) + discountPaise;
              const filled = fillLastWithRemainder(
                target,
                selected.map((k) => parseRupees(splitText[k] ?? "")),
              );
              const nextMap: Record<string, string> = {};
              selected.forEach((k, idx) => {
                const paise = filled[idx] ?? 0;
                nextMap[k] = (paise / 100).toFixed(2).replace(/\.00$/, "");
              });
              setSplitText(nextMap);
            }}
            onAddItem={() => {
              setSwapItemKey(null);
              setItemPickerOpen(true);
            }}
          />
        )}

        {showMoreDetails && (
          <View className="gap-2">
            <Text variant="label">Note (optional)</Text>
            <BottomSheetTextInput
              accessibilityLabel="Note"
              value={note}
              onChangeText={setNote}
              onFocus={scrollFieldIntoView}
              className={fieldClass}
              maxLength={500}
            />
          </View>
        )}
      </BottomSheetScrollView>

      <PickerSheet
        open={itemPickerOpen}
        title={swapItemKey ? "Replace item" : "What did you buy?"}
        value={swapItemKey ?? selected[0] ?? null}
        options={allPickerOptions}
        onSelect={(key) => {
          if (swapItemKey) {
            if (!selected.includes(key)) {
              const replaced = selected.map((k) => (k === swapItemKey ? key : k));
              const nextSplit = { ...splitText };
              nextSplit[key] = nextSplit[swapItemKey] ?? "";
              delete nextSplit[swapItemKey];
              setSelected(replaced);
              setSplitText(nextSplit);
            }
            setSwapItemKey(null);
            return;
          }
          toggle(key);
        }}
        onClose={() => {
          setSwapItemKey(null);
          setItemPickerOpen(false);
        }}
        footerAction={{
          label: "+ New item",
          onPress: () => {
            setSwapItemKey(null);
            setShowCustomItem(true);
            scrollFieldIntoView();
          },
        }}
      />
      <PickerSheet
        open={appPickerOpen}
        title="Paid with"
        value={upiApp}
        options={UPI_APP_OPTIONS}
        onSelect={setUpiApp}
        onClose={() => setAppPickerOpen(false)}
      />
      <PickerSheet
        open={datePickerOpen}
        title="Date"
        value={String(dayOffset)}
        options={DATE_OPTIONS}
        onSelect={(v) => setDayOffset(Number(v) || 0)}
        onClose={() => setDatePickerOpen(false)}
      />

      {/* Save stays in view so a known shop is amount → shop → Save, without scrolling. */}
      <View
        onLayout={(e) => {
          const h = Math.round(e.nativeEvent.layout.height);
          if (h > 0 && Math.abs(h - footerHeight) > 2) setFooterHeight(h);
        }}
        className="gap-2 border-t border-border bg-surface px-5 pt-3"
        style={{ paddingBottom: Math.max(insets.bottom, 12) + 8 }}
      >
        {error && (
          <Text className="text-sindoor" accessibilityRole="alert">
            {error}
          </Text>
        )}
        <Button
          size="lg"
          loading={saving}
          disabled={saving || !amountPaise || !shopName.trim() || (status !== null && status.state !== "ok")}
          onPress={save}
        >
          Save
        </Button>
      </View>
    </View>
  );
}
