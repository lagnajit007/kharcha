import { SplitProgress } from "./split-progress";
import { AmountInput } from "./amount-input";
import { paymentHint } from "./payment-hint";
import { QuantityStepper } from "@/components/ui/controls";
import { useEffect, useMemo, useRef, useState, type ComponentRef } from "react";
import { Keyboard, ScrollView, View, type TextInput } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue } from "react-native-reanimated";
import { causalSpring, causalTiming, MOTION, STAGE_MOTION, useMotionEnabled } from "@/components/ui/motion";
import * as Crypto from "expo-crypto";
import { BottomSheetScrollView, BottomSheetTextInput } from "@gorhom/bottom-sheet";
import * as Haptics from "expo-haptics";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useDb, useQuery } from "@/db/provider";
import { InputError, listItems, listShops, savePayment, suggestItems, updatePayment, type PaymentRow } from "@/db/repo";
import { formatINR, parseRupees } from "@/lib/money";
import { BETA_FEATURES } from "@/lib/features";
import { UPI_APPS } from "@/lib/starter";
import { dispatchPendingAlerts } from "@/capture/alerts";
import { Button, Chip, FieldMessage, Text, cn, fieldBorder, inputClass } from "@/components/ui/primitives";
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

const MAX_SHOP_CHIPS = 6;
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

  const initialLines = useMemo(() => (seed ? hydrateEditingLines(seed.lines, seed.discountPaise ?? 0) : null), [seed]);

  const [amountText, setAmountText] = useState(
    seed ? String(seed.amountPaise / 100) : prefillAmountPaise ? String(prefillAmountPaise / 100) : "",
  );
  const [discountPaise, setDiscountPaise] = useState(seed?.discountPaise ?? 0);
  const [shopName, setShopName] = useState(seed?.shopName ?? "");
  const [upiApp, setUpiApp] = useState(seed?.upiApp ?? "gpay");
  const [selected, setSelected] = useState<string[]>(initialLines?.selected ?? []);
  const [splitText, setSplitText] = useState<Record<string, string>>(initialLines?.splitText ?? {});
  const [qtyByKey, setQtyByKey] = useState<Record<string, number>>(initialLines?.qtyByKey ?? {});
  const [newItems, setNewItems] = useState<string[]>(initialLines?.newItems ?? []);
  const [unlinkedKeys] = useState<string[]>(initialLines?.unlinkedKeys ?? []);
  const [itemDraft, setItemDraft] = useState("");
  const [note, setNote] = useState(seed?.note ?? "");
  const [dayOffset, setDayOffset] = useState(0);
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);
  const [submissionKey] = useState(() => Crypto.randomUUID());
  const submissionTimestampRef = useRef<number | null>(null);
  const savingRef = useRef(false);
  const shopRef = useRef<ComponentRef<typeof TextInput>>(null);
  const [focus, setFocus] = useState<string | null>(null);
  const motion = useMotionEnabled();
  const scale = useSharedValue(1);
  const saveStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  const amountRef = useRef<ComponentRef<typeof TextInput>>(null);

  useEffect(() => {
    if (seed) return;
    const t = setTimeout(() => amountRef.current?.focus(), 350);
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

  // Items: this shop's usual items first (shop memory), then everything else A–Z.
  const itemChips = useMemo(() => {
    const first = suggestions.map((s) => ({ key: keyForItem(s.itemId), label: s.name }));
    const seen = new Set(first.map((c) => c.key));
    const rest = items
      .filter((i) => !seen.has(keyForItem(i.id)))
      .map((i) => ({ key: keyForItem(i.id), label: i.name }));
    return [
      ...first,
      ...rest,
      ...newItems.map((n) => ({ key: keyForNew(n), label: n })),
      ...unlinkedKeys.map((key) => ({ key, label: "Unlinked receipt line" })),
    ];
  }, [suggestions, items, newItems, unlinkedKeys]);

  const visibleItemChips = useMemo(() => {
    const q = norm(itemDraft);
    if (q) return itemChips.filter((c) => norm(c.label).includes(q)).slice(0, 24);
    const chosen = itemChips.filter((c) => selected.includes(c.key));
    const rest = itemChips.filter((c) => !selected.includes(c.key)).slice(0, Math.max(0, 24 - chosen.length));
    return [...chosen, ...rest];
  }, [itemChips, itemDraft, selected]);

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
  const hint = paymentHint(amountText, amountPaise, shopName, status);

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

  return (
    <View className="flex-1">
      <BottomSheetScrollView keyboardShouldPersistTaps="handled" contentContainerClassName="gap-5 px-5 pb-6">
        <View className="flex-row flex-wrap items-center justify-between gap-2">
          <Text accessibilityRole="header" variant="title">
            {editing ? "Edit payment" : duplicate ? "Duplicate payment" : "Add payment"}
          </Text>
          {BETA_FEATURES.receiptShareOcr && !seed && onPasteReceipt && (
            <Button variant="tertiary" size="md" onPress={onPasteReceipt}>
              Paste receipt
            </Button>
          )}
        </View>

        <AmountInput
          inSheet
          ref={amountRef}
          value={amountText}
          onNext={() => shopRef.current?.focus()}
          onChangeText={(t) => {
            setAmountText(t);
            setSplitText(evenSplit(parseRupees(t), selected, discountPaise));
          }}
        />

        <View className="gap-2">
          <Text variant="label">Paid to</Text>
          <BottomSheetTextInput
            ref={shopRef as never}
            accessibilityLabel="Paid to"
            returnKeyType="done"
            onFocus={() => setFocus("shop")}
            onBlur={() => setFocus(null)}
            placeholder="Shop or person"
            placeholderTextColor={colors.textFaint}
            value={shopName}
            onChangeText={setShopName}
            className={cn(fieldClass, fieldBorder(focus === "shop"))}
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
          <Text variant="label">Paid with</Text>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerClassName="gap-2"
          >
            {UPI_APPS.map((a) => (
              <Chip key={a.value} label={a.label} selected={upiApp === a.value} onPress={() => setUpiApp(a.value)} />
            ))}
          </ScrollView>
        </View>

        <View className="gap-2">
          <View className="flex-row flex-wrap items-center justify-between gap-1">
            <Text variant="label">What did you buy?</Text>
            {selected.length > 0 && (
              <Text variant="caption" accessibilityLiveRegion="polite">
                {selected.length} selected
              </Text>
            )}
          </View>
          <View className="flex-row flex-wrap gap-2">
            {visibleItemChips.map((c) => (
              <Chip
                key={c.key}
                label={c.label}
                suggested={suggestions.some((s) => keyForItem(s.itemId) === c.key)}
                selected={selected.includes(c.key)}
                onPress={() => toggle(c.key)}
              />
            ))}
          </View>
          <View className="flex-row gap-2">
            <BottomSheetTextInput
              accessibilityLabel="Something else?"
              placeholder="Something else?"
              value={itemDraft}
              onChangeText={setItemDraft}
              onSubmitEditing={addItem}
              onFocus={() => setFocus("item")}
              onBlur={() => setFocus(null)}
              className={cn(fieldClass, fieldBorder(focus === "item"), "flex-1")}
              maxLength={60}
            />
            <Button variant="secondary" onPress={addItem} disabled={!itemDraft.trim()}>
              Add
            </Button>
          </View>
        </View>

        {discountPaise > 0 && (
          <View className="flex-row items-center justify-between rounded-input bg-surface-muted px-3 py-2">
            <Text className="flex-1" variant="caption">
              Receipt discount: -{formatINR(discountPaise)}
            </Text>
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
            <QuantityStepper
              label={labelFor(selected[0])}
              value={qtyByKey[selected[0]] ?? 1}
              max={99}
              onChange={(delta) =>
                setQtyByKey((prev) => ({
                  ...prev,
                  [selected[0]]: Math.max(1, Math.min(99, (prev[selected[0]] ?? 1) + delta)),
                }))
              }
            />
          </View>
        )}

        {(selected.length >= 2 || (selected.length === 1 && discountPaise > 0)) && (
          <View className="gap-2">
            <Text variant="label">Split the amount</Text>
            {selected.map((key) => {
              const q = qtyByKey[key] ?? 1;
              return (
                <View key={key} className="gap-1">
                  <Text variant="label">{labelFor(key)}</Text>
                  <View className="flex-row items-center justify-between gap-2">
                    <QuantityStepper
                      label={labelFor(key)}
                      value={q}
                      max={99}
                      onChange={(delta) =>
                        setQtyByKey((prev) => ({ ...prev, [key]: Math.max(1, Math.min(99, (prev[key] ?? 1) + delta)) }))
                      }
                    />
                    <BottomSheetTextInput
                      accessibilityLabel={`Amount for ${labelFor(key)}`}
                      keyboardType="decimal-pad"
                      value={splitText[key] ?? ""}
                      onChangeText={(t) => setSplitText({ ...splitText, [key]: t })}
                      onFocus={() => setFocus(`split:${key}`)}
                      onBlur={() => setFocus(null)}
                      className={cn(fieldClass, fieldBorder(focus === `split:${key}`), "flex-1 text-right")}
                    />
                  </View>
                </View>
              );
            })}
            {status && amountPaise && <SplitProgress target={amountPaise + discountPaise} status={status} />}
          </View>
        )}

        {!editing && (
          <View className="flex-row flex-wrap gap-2">
            {["Today", "Yesterday", "2 days ago"].map((label, i) => (
              <Chip key={label} label={label} selected={dayOffset === i} onPress={() => setDayOffset(i)} />
            ))}
          </View>
        )}

        <View className="gap-2">
          <Text variant="label">Note (optional)</Text>
          <BottomSheetTextInput
            accessibilityLabel="Note"
            value={note}
            onChangeText={setNote}
            onFocus={() => setFocus("note")}
            onBlur={() => setFocus(null)}
            className={cn(fieldClass, fieldBorder(focus === "note"))}
            maxLength={500}
          />
        </View>
      </BottomSheetScrollView>

      {/* Save stays in view so a known shop is amount → shop → Save, without scrolling. */}
      <View
        className="gap-2 border-t border-border bg-surface px-5 pt-3"
        style={{ paddingBottom: Math.max(insets.bottom, 12) + 8 }}
      >
        {!saving && (hint || error) && <FieldMessage error={!hint}>{hint ?? error}</FieldMessage>}
        <Animated.View style={saveStyle}>
          <Button
            size="lg"
            haptic={false}
            loading={saving}
            disabled={saving || !amountPaise || !shopName.trim() || (status !== null && status.state !== "ok")}
            onPressIn={() => {
              scale.set(causalTiming(STAGE_MOTION.pressScale, motion, MOTION.buttonPressMs));
            }}
            onPressOut={() => {
              scale.set(causalSpring(1, motion));
            }}
            onPress={save}
          >
            {saving ? "Saving…" : editing ? "Save changes" : "Save"}
          </Button>
        </Animated.View>
      </View>
    </View>
  );
}
