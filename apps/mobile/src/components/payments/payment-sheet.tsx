import { useEffect, useMemo, useRef, useState } from "react";
import { Keyboard, Pressable, View } from "react-native";
import * as Crypto from "expo-crypto";
import { BottomSheetScrollView, BottomSheetTextInput, BottomSheetView } from "@gorhom/bottom-sheet";
import * as Haptics from "expo-haptics";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useDb, useQuery } from "@/db/provider";
import {
  deletePayment,
  getSetting,
  InputError,
  listItems,
  listShops,
  savePayment,
  setSetting,
  suggestItems,
  updatePayment,
  type PaymentRow,
} from "@/db/repo";
import { formatINR, parseRupees } from "@/lib/money";
import { fillLastWithRemainder } from "@/lib/split";
import { ItemSplitTree } from "@/components/kharcha/ItemSplitTree";
import { BETA_FEATURES } from "@/lib/features";
import { UPI_APPS, appLabel, itemEmoji } from "@/data/seed";
import { rankItemSuggestions } from "@/logic/suggestions";
import { dispatchPendingAlerts } from "@/capture/alerts";
import { AppBottomSheetModal } from "@/components/ui/bottom-sheet";
import { Button, Chip, Divider, ListGroup, Text, TextButton, cn, inputClass } from "@/components/ui/primitives";
import { Delete, X } from "@/components/ui/icons";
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

const MAX_SHOP_CHIPS = 3;
const QUICK_AMOUNTS_PAISE = [1000, 2000, 5000, 10000, 20000] as const;
const LAST_UPI_APP_KEY = "payments.lastUpiApp";
const DAY_CHOICES = ["Today", "Yesterday", "2 days ago"] as const;
const DATE_OPTIONS: PickerOption[] = DAY_CHOICES.map((label, idx) => ({ value: String(idx), label }));
const UPI_APP_OPTIONS: PickerOption[] = UPI_APPS.map((a) => ({ value: a.value, label: a.label }));
const KEYPAD_ROWS = [
  ["1", "2", "3"],
  ["4", "5", "6"],
  ["7", "8", "9"],
  [".", "0", "backspace"],
] as const;
const norm = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();

function appendKeypadKey(current: string, key: string): string {
  if (key === "backspace") return current.slice(0, -1);
  if (key === ".") {
    if (current.includes(".")) return current;
    return current ? `${current}.` : "0.";
  }
  const [whole = "", frac] = current.split(".");
  if (frac !== undefined) {
    if (frac.length >= 2) return current;
    return `${whole}.${frac}${key}`;
  }
  if (whole === "0") return key;
  if (whole.length >= 6) return current;
  return `${whole}${key}`;
}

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
  onCancel,
  onPasteReceipt,
}: {
  editing?: PaymentRow | null;
  duplicate?: PaymentRow | null;
  /** Starting amount, e.g. from an unrecognised bank SMS. */
  prefillAmountPaise?: number | null;
  onDone: (message: string, undo?: () => void) => void;
  onCancel?: () => void;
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
  const [noteSheetOpen, setNoteSheetOpen] = useState(false);
  const [noteDraft, setNoteDraft] = useState(seed?.note ?? "");
  const [showCustomItem, setShowCustomItem] = useState(false);
  const [swapItemKey, setSwapItemKey] = useState<string | null>(null);
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);
  const [showSlowSpinner, setShowSlowSpinner] = useState(false);
  const [footerHeight, setFooterHeight] = useState(96);
  const [keypadOpen, setKeypadOpen] = useState(!seed && !prefillAmountPaise);
  const [submissionKey] = useState(() => Crypto.randomUUID());
  const submissionTimestampRef = useRef<number | null>(null);
  const savingRef = useRef(false);
  const noteSheetRef = useRef<React.ComponentRef<typeof AppBottomSheetModal>>(null);
  const scrollRef = useRef<React.ComponentRef<typeof BottomSheetScrollView>>(null);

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
    // A chosen shop usually completes the form; close the keyboard and keypad so Save is in view.
    Keyboard.dismiss();
    setKeypadOpen(false);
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

  useEffect(() => {
    if (noteSheetOpen) noteSheetRef.current?.present();
    else noteSheetRef.current?.dismiss();
  }, [noteSheetOpen]);

  function handleKeypadKey(key: string) {
    Haptics.selectionAsync().catch(() => {});
    const nextText = appendKeypadKey(amountText, key);
    setAmountText(nextText);
    setSplitText(evenSplit(parseRupees(nextText), selected, discountPaise));
  }

  function addQuickAmount(deltaPaise: number) {
    Haptics.selectionAsync().catch(() => {});
    const nextPaise = Math.min(100_000_000, (amountPaise ?? 0) + deltaPaise);
    const formatted = (nextPaise / 100).toFixed(2).replace(/\.00$/, "");
    setAmountText(formatted);
    setSplitText(evenSplit(nextPaise, selected, discountPaise));
  }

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
    const slowTimer = setTimeout(() => setShowSlowSpinner(true), 300);
    try {
      const submissionTime = editing ? undefined : (submissionTimestampRef.current ??= Date.now());
      let insertedId: number | null = null;
      mutate((db) => {
        setSetting(db, LAST_UPI_APP_KEY, upiApp);
        if (editing) {
          updatePayment(db, editing.id, built.input);
        } else {
          insertedId = savePayment(db, {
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
      clearTimeout(slowTimer);
      setShowSlowSpinner(false);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      const undo =
        insertedId !== null
          ? () => {
              const createdId = insertedId!;
              mutate((db) => deletePayment(db, createdId));
            }
          : undefined;
      onDone(
        editing
          ? `Updated ${formatINR(built.input.amountPaise)}`
          : `${formatINR(built.input.amountPaise)} saved`,
        undo,
      );
    } catch (e) {
      clearTimeout(slowTimer);
      setShowSlowSpinner(false);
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
          <Text variant="heading">{editing ? "Edit payment" : duplicate ? "Duplicate payment" : "Add payment"}</Text>
          <View className="flex-row items-center gap-1">
            {BETA_FEATURES.receiptShareOcr && !seed && onPasteReceipt && (
              <TextButton onPress={onPasteReceipt}>Paste receipt</TextButton>
            )}
            {onCancel ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close"
                hitSlop={6}
                onPress={onCancel}
                className="-mr-2 h-12 w-12 items-center justify-center rounded-full active:bg-surface-muted"
              >
                <X size={22} className="text-text" />
              </Pressable>
            ) : null}
          </View>
        </View>

        <View className="items-center gap-3 py-1">
          <Text variant="caption">Enter amount</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Amount ${amountText || "0"} rupees`}
            accessibilityHint={keypadOpen ? "Amount keypad open" : "Tap to open number keypad"}
            onPress={() => {
              Keyboard.dismiss();
              setKeypadOpen(true);
            }}
            className="min-h-[60px] flex-row items-center justify-center px-3"
          >
            <Text
              maxFontSizeMultiplier={1.4}
              style={{ fontSize: 26, lineHeight: 34, includeFontPadding: false }}
              className="mr-1 font-sans-bold text-text-muted"
            >
              ₹
            </Text>
            <Text
              maxFontSizeMultiplier={1.4}
              style={{
                fontSize: 44,
                lineHeight: 54,
                includeFontPadding: false,
                fontVariant: ["tabular-nums"],
              }}
              className={cn("font-sans-heavy", amountText ? "text-text" : "text-text-faint")}
            >
              {amountText || "0"}
            </Text>
            {keypadOpen && <View className="ml-1 h-10 w-0.5 rounded-full bg-lime" />}
          </Pressable>
          <View className="flex-row flex-wrap items-center justify-center gap-2">
            {QUICK_AMOUNTS_PAISE.map((p) => (
              <Chip
                key={p}
                label={`+₹${p / 100}`}
                accessibilityHint={`Adds ${p / 100} rupees to the amount`}
                onPress={() => addQuickAmount(p)}
              />
            ))}
          </View>
          {keypadOpen && (
            <View className="w-full gap-2 pt-1">
              {KEYPAD_ROWS.map((row, rowIdx) => (
                <View key={rowIdx} className="flex-row gap-2">
                  {row.map((key) => {
                    const isBack = key === "backspace";
                    return (
                      <Pressable
                        key={key}
                        accessibilityRole="button"
                        accessibilityLabel={isBack ? "Backspace" : key === "." ? "Decimal point" : key}
                        onPress={() => handleKeypadKey(key)}
                        className="h-14 flex-1 items-center justify-center rounded-full border border-border bg-surface active:opacity-75"
                      >
                        {isBack ? (
                          <Delete size={22} className="text-text" />
                        ) : (
                          <Text variant="heading" style={{ fontVariant: ["tabular-nums"] }}>
                            {key}
                          </Text>
                        )}
                      </Pressable>
                    );
                  })}
                </View>
              ))}
            </View>
          )}
        </View>

        <View className="gap-2">
          <Text variant="label">Paid to</Text>
          <BottomSheetTextInput
            accessibilityLabel="Paid to"
            placeholder="Shop or person"
            placeholderTextColor={colors.textFaint}
            value={shopName}
            onFocus={() => setKeypadOpen(false)}
            onChangeText={setShopName}
            className={fieldClass}
            maxLength={120}
          />
          {shopName.trim().length > 0 && !matched && shopChips.length > 0 ? (
            <ListGroup>
              {shopChips.map((s, idx) => (
                <View key={s.id}>
                  {idx > 0 ? <Divider className="mx-4" /> : null}
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Select ${s.displayName}`}
                    onPress={() => pickShop(s.displayName)}
                    className="min-h-12 justify-center px-4 py-2.5 active:bg-surface-muted"
                  >
                    <Text variant="body-strong">{s.displayName}</Text>
                  </Pressable>
                </View>
              ))}
            </ListGroup>
          ) : shopChips.length > 0 ? (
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
          ) : null}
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
          <RowLink
            label="Paid with"
            value={appLabel(upiApp)}
            className="min-h-[56px] py-2.5"
            onPress={() => setAppPickerOpen(true)}
          />
          {!editing && (
            <>
              <Divider className="mx-4" />
              <RowLink
                label="Date"
                value={DAY_CHOICES[dayOffset] ?? "Today"}
                className="min-h-[56px] py-2.5"
                onPress={() => setDatePickerOpen(true)}
              />
            </>
          )}
          <Divider className="mx-4" />
          <RowLink
            label="Note"
            value={note.trim() ? note.trim() : "Add"}
            className="min-h-[56px] py-2.5"
            onPress={() => {
              setNoteDraft(note);
              setNoteSheetOpen(true);
            }}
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
          <TextButton
            accessibilityLabel="Split into multiple items"
            className="self-start"
            onPress={() => setItemPickerOpen(true)}
          >
            Split into multiple items
          </TextButton>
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

      </BottomSheetScrollView>

      <AppBottomSheetModal
        ref={noteSheetRef}
        enableDynamicSizing
        maxDynamicContentSize={360}
        onDismiss={() => setNoteSheetOpen(false)}
        keyboardBehavior="interactive"
        android_keyboardInputMode="adjustResize"
      >
        <BottomSheetView className="gap-4 px-5 pb-6 pt-1" style={{ paddingBottom: Math.max(insets.bottom, 16) + 8 }}>
          <Text variant="heading">Note</Text>
          <BottomSheetTextInput
            accessibilityLabel="Note"
            placeholder="Add an optional note"
            placeholderTextColor={colors.textFaint}
            value={noteDraft}
            onChangeText={setNoteDraft}
            multiline
            className={cn(fieldClass, "min-h-[88px] py-3")}
            maxLength={500}
          />
          <Button
            size="lg"
            onPress={() => {
              setNote(noteDraft.trim());
              setNoteSheetOpen(false);
            }}
          >
            Save note
          </Button>
        </BottomSheetView>
      </AppBottomSheetModal>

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
        className="gap-2 border-t border-border bg-surface-raised px-5 pt-3"
        style={{ paddingBottom: Math.max(insets.bottom, 12) + 8 }}
      >
        {error && (
          <Text className="text-sindoor" accessibilityRole="alert">
            {error}
          </Text>
        )}
        <Button
          size="lg"
          loading={showSlowSpinner}
          disabled={saving || !amountPaise || !shopName.trim() || (status !== null && status.state !== "ok")}
          onPress={save}
        >
          {amountPaise ? `Save ${formatINR(amountPaise)}` : "Save"}
        </Button>
      </View>
    </View>
  );
}
