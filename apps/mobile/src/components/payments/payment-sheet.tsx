import { useHideAmounts } from "@/components/ui/hide-amounts";
import { formatPaiseInput, formatSpokenRupees } from "@/lib/split-math";
import { useEffect, useMemo, useRef, useState } from "react";
import { Alert, BackHandler, Keyboard, Pressable, ScrollView, View } from "react-native";
import * as Crypto from "expo-crypto";
import { BottomSheetScrollView, BottomSheetTextInput } from "@gorhom/bottom-sheet";
import * as Haptics from "expo-haptics";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useDb, useQuery } from "@/db/provider";
import {
  deletePayment,
  findTodayDuplicate,
  getPayment,
  getSetting,
  InputError,
  listItems,
  listShops,
  resolveUnrecognised,
  restoreUnrecognised,
  savePayment,
  setSetting,
  shopQuickAmounts,
  suggestItems,
  updatePayment,
  type PaymentRow,
} from "@/db/repo";
import { formatINR, parseRupees } from "@/lib/money";
import { dayLabel, istDayKey } from "@/lib/days";
import { fillLastWithRemainder } from "@/lib/split";
import { ItemSplitTree } from "@/components/kharcha/ItemSplitTree";
import { BETA_FEATURES } from "@/lib/features";
import { UPI_APPS, itemEmoji } from "@/data/seed";
import { rankItemSuggestions } from "@/logic/suggestions";
import { dispatchPendingAlerts } from "@/capture/alerts";
import {
  Button,
  Chip,
  Divider,
  ListGroup,
  QuantityStepper,
  Text,
  TextButton,
  cn,
  inputClass,
} from "@/components/ui/primitives";
import {
  Calendar,
  ChevronDown,
  ChevronRight,
  Delete,
  GitMerge,
  Store,
  Users,
  X,
} from "@/components/ui/icons";
import { PickerSheet, type PickerOption } from "@/components/ui/PickerSheet";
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
const QUICK_AMOUNTS_PAISE = [2000, 5000, 10000, 20000] as const;
const LAST_UPI_APP_KEY = "payments.lastUpiApp";
const DAY_CHOICES = ["Today", "Yesterday", "2 days ago"] as const;
const DATE_OPTIONS: PickerOption[] = DAY_CHOICES.map((label, idx) => ({ value: String(idx), label }));
const UPI_APP_OPTIONS: PickerOption[] = UPI_APPS.map((a) => ({
  value: a.value,
  label: a.label,
}));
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
  prefillUnrecognisedId,
  prefillOccurredAt,
  prefillRawText,
  onDone,
  onCancel,
  onPasteReceipt,
  onOpenOwed,
}: {
  editing?: PaymentRow | null;
  duplicate?: PaymentRow | null;
  /** Starting amount, e.g. from an unrecognised bank SMS. */
  prefillAmountPaise?: number | null;
  /** Source event ID when adding an unrecognised SMS manually so saving marks it resolved. */
  prefillUnrecognisedId?: number | null;
  /** Original SMS received timestamp when adding an unrecognised message by hand. */
  prefillOccurredAt?: number | null;
  /** Raw SMS snippet shown for reference when adding an unrecognised message by hand. */
  prefillRawText?: string | null;
  onDone: (message: string, undo?: () => void) => void;
  onCancel?: () => void;
  onPasteReceipt?: () => void;
  onOpenOwed?: (payment: PaymentRow) => void;
}) {
  const { db, mutate } = useDb();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const shops = useQuery(listShops);
  const items = useQuery((db) => listItems(db, { includeArchived: false }));
  const seed = editing ?? duplicate ?? null;

  const initialLines = useMemo(() => (seed ? hydrateEditingLines(seed.lines, seed.discountPaise ?? 0) : null), [seed]);

  const lastUpiApp = useQuery((d) => getSetting(d, LAST_UPI_APP_KEY, "gpay"));
  const [amountText, setAmountText] = useState(
    seed ? String(seed.amountPaise / 100) : prefillAmountPaise ? String(prefillAmountPaise / 100) : "",
  );
  const [discountPaise, setDiscountPaise] = useState(seed?.discountPaise ?? 0);
  const [shopName, setShopName] = useState(seed?.shopName ?? "");
  const [upiApp, setUpiApp] = useState(seed?.upiApp ?? lastUpiApp);
  function chooseApp(value: string) {
    Haptics.selectionAsync()?.catch?.(() => {});
    setUpiApp(value);
  }
  const [selected, setSelected] = useState<string[]>(initialLines?.selected ?? []);
  const [splitText, setSplitText] = useState<Record<string, string>>(initialLines?.splitText ?? {});
  const [qtyByKey, setQtyByKey] = useState<Record<string, number>>(initialLines?.qtyByKey ?? {});
  const [newItems, setNewItems] = useState<string[]>(initialLines?.newItems ?? []);
  const [unlinkedKeys] = useState<string[]>(initialLines?.unlinkedKeys ?? []);
  const [itemDraft, setItemDraft] = useState("");
  const [note, setNote] = useState(seed?.note ?? "");
  const [dayOffset, setDayOffset] = useState(0);
  const [usePrefillDate, setUsePrefillDate] = useState(Boolean(!seed && prefillOccurredAt));
  const [appPickerOpen, setAppPickerOpen] = useState(false);
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const [itemPickerOpen, setItemPickerOpen] = useState(false);
  const [showCustomItem, setShowCustomItem] = useState(false);
  const [swapItemKey, setSwapItemKey] = useState<string | null>(null);
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);
  const [showSlowSpinner, setShowSlowSpinner] = useState(false);
  const [footerHeight, setFooterHeight] = useState(96);
  const [keypadOpen, setKeypadOpen] = useState(!seed && !prefillAmountPaise);
  const [detailsOpen, setDetailsOpen] = useState(!!seed || !!prefillAmountPaise);
  const shopField = useRef<{ focus(): void } | null>(null);
  // Android Back should close the custom keypad before dismissing the draft sheet.
  useEffect(() => {
    if (!keypadOpen || appPickerOpen || itemPickerOpen || datePickerOpen) return;
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      setKeypadOpen(false);
      return true;
    });
    return () => subscription.remove();
  }, [keypadOpen, appPickerOpen, itemPickerOpen, datePickerOpen]);
  const [submissionKey] = useState(() => Crypto.randomUUID());
  const submissionTimestampRef = useRef<number | null>(null);
  const savingRef = useRef(false);
  const scrollRef = useRef<React.ComponentRef<typeof BottomSheetScrollView>>(null);

  const amountPaise = parseRupees(amountText);
  const matched = useMemo(() => {
    const query = norm(shopName);
    if (!query) return undefined;
    return shops.find((shop) => norm(shop.displayName) === query || shop.aliases.some((alias) => norm(alias) === query));
  }, [shopName, shops]);
  const { hidden } = useHideAmounts();
  const learnedAmounts = useQuery(
    (db) => (matched && !hidden && !seed ? shopQuickAmounts(db, matched.id) : []),
    [matched?.id, hidden, seed?.id],
  );
  const quickAmounts = learnedAmounts.length ? learnedAmounts : QUICK_AMOUNTS_PAISE;
  const suggestions = useQuery(
    (db) => (matched ? suggestItems(db, matched.id, amountPaise) : []),
    [matched?.id, amountPaise],
  );

  // Spec 03: rank via pure weighted suggestions helper and expose max 3 item suggestions + "More".
  const { topItemChips, itemChips } = useMemo(() => {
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
    const selectedKeys = new Set(selected);
    const visibleChips = allChips.filter((chip, index) => index < ranked.top3.length || selectedKeys.has(chip.key));
    return { topItemChips: visibleChips, itemChips: allChips };
  }, [suggestions, items, amountPaise, newItems, unlinkedKeys, selected]);

  // Avoid resolving every item's emoji and subtitle on each keypad press.
  const allPickerOptions = useMemo<PickerOption[]>(() => {
    if (!itemPickerOpen) return [];
    return itemChips.map((chip) => ({
      value: chip.key,
      label: chip.label,
      subtitle: chip.categoryName,
      emoji: itemEmoji(chip.label, chip.categoryName),
    }));
  }, [itemChips, itemPickerOpen]);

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

  function handleKeypadKey(key: string) {
    Haptics.selectionAsync().catch(() => {});
    const nextText = appendKeypadKey(amountText, key);
    setAmountText(nextText);
    setSplitText(evenSplit(parseRupees(nextText), selected, discountPaise));
  }

  function addQuickAmount(deltaPaise: number) {
    const nextPaise = Math.min(100_000_000, (amountPaise ?? 0) + deltaPaise);
    const formatted = formatPaiseInput(nextPaise);
    setAmountText(formatted);
    setSplitText(evenSplit(nextPaise, selected, discountPaise));
  }

  function save(openOwedAfter = false, skipDupConfirm = false) {
    if (openOwedAfter && editing && onOpenOwed) {
      onOpenOwed(editing);
      return;
    }
    if (savingRef.current) return;
    setError(undefined);
    if (!shopName.trim()) {
      setDetailsOpen(true);
      setKeypadOpen(false);
      requestAnimationFrame(() => shopField.current?.focus());
      return;
    }
    const built = buildInput({
      amountText,
      shopName,
      upiApp,
      note,
      discountPaise,
      occurredAt: editing
        ? undefined
        : usePrefillDate && prefillOccurredAt
          ? prefillOccurredAt
          : dayOffset
            ? daysAgo(Date.now(), dayOffset)
            : undefined,
      selected,
      splitText,
      qtyByKey,
      unlinkedKeys,
    });
    if (!built.ok) { setDetailsOpen(true); setKeypadOpen(false); return setError(built.error); }
    if (!editing && !skipDupConfirm && !usePrefillDate && dayOffset === 0) {
      const existing = findTodayDuplicate(db, built.input.amountPaise, "debit");
      if (existing) {
        Alert.alert(
          "Already recorded today",
          `${formatINR(existing.amountPaise)} at ${existing.shopName ?? "another payee"} is already saved today. Save this as a separate payment?`,
          [
            { text: "Cancel", style: "cancel" },
            { text: "Save anyway", onPress: () => save(openOwedAfter, true) },
          ],
        );
        return;
      }
    }
    savingRef.current = true;
    setSaving(true);
    const slowTimer = setTimeout(() => setShowSlowSpinner(true), 300);
    try {
      const submissionTime = editing ? undefined : (submissionTimestampRef.current ??= Date.now());
      let insertedId: number | null = null;
      let savedRow: PaymentRow | undefined;
      mutate((db) => {
        setSetting(db, LAST_UPI_APP_KEY, upiApp);
        if (editing) {
          updatePayment(db, editing.id, built.input);
          savedRow = getPayment(db, editing.id);
        } else {
          insertedId = savePayment(db, {
            ...built.input,
            occurredAt: usePrefillDate && prefillOccurredAt ? prefillOccurredAt : daysAgo(submissionTime!, dayOffset),
            idempotencyKey: submissionKey,
          });
          if (prefillUnrecognisedId) {
            resolveUnrecognised(db, prefillUnrecognisedId, insertedId);
          }
          savedRow = getPayment(db, insertedId);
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
      if (openOwedAfter && savedRow && onOpenOwed) {
        onOpenOwed(savedRow);
        return;
      }
      const undo =
        insertedId !== null
          ? () => {
              const createdId = insertedId!;
              mutate((db) => {
                deletePayment(db, createdId);
                if (prefillUnrecognisedId) restoreUnrecognised(db, prefillUnrecognisedId);
              });
            }
          : undefined;
      onDone(
        editing ? `Updated ${formatINR(built.input.amountPaise)}` : `${formatINR(built.input.amountPaise)} saved`,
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
      <View className="flex-row items-center gap-2 px-5 py-1">
        {onCancel ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close"
            onPress={onCancel}
            className="h-12 w-12 items-center justify-center rounded-full border border-border bg-surface active:bg-surface-muted"
          >
            <X size={20} className="text-text" />
          </Pressable>
        ) : (
          <View className="w-12" />
        )}
        <Text variant="heading" accessibilityRole="header" className="flex-1 text-center">
          {editing ? "Edit payment" : duplicate ? "Duplicate payment" : "Add payment"}
        </Text>
        <View className="w-12" />
      </View>
      <BottomSheetScrollView
        ref={scrollRef}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: footerHeight + 36 }}
        contentContainerClassName="gap-2 px-5 pt-1"
      >
        <View className="items-center gap-2">
          <View className="w-full items-center gap-1 rounded-card bg-surface-muted py-3">
            <Text variant="label" className="text-center text-text-muted">Enter amount</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Amount ${amountText || "0"} rupees`}
              accessibilityState={{ expanded: keypadOpen }}
              accessibilityHint={keypadOpen ? "Tap to close number keypad" : "Tap to open number keypad"}
              onPress={() => {
                Keyboard.dismiss();
                setKeypadOpen((open) => !open);
              }}
              className="min-h-14 w-full flex-row items-center justify-center px-3 active:opacity-75"
            >
              <Text
                maxFontSizeMultiplier={1.4}
                adjustsFontSizeToFit
                numberOfLines={1}
                className={cn("shrink font-sans-bold text-hero", amountText ? "text-text" : "text-text-faint")}
              >
                ₹{amountText || "0"}
              </Text>
              {keypadOpen && <View className="ml-1 h-10 w-0.5 rounded-full bg-neem" />}
            </Pressable>
          </View>
          <View className="flex-row flex-wrap items-center justify-center gap-2">
            {quickAmounts.map((p) => (
              <Chip
                key={p}
                label={`+${formatINR(p)}`}
                accessibilityHint={`Adds ${formatSpokenRupees(p)} to the amount`}
                onPress={() => addQuickAmount(p)}
              />
            ))}
          </View>
          <View className="w-full">
            <View className="flex-row items-center justify-between">
              <Text variant="label" className="text-text-muted">Paid via</Text>
              <TextButton chevron accessibilityLabel="Choose payment method" onPress={() => setAppPickerOpen(true)}>More</TextButton>
            </View>
            <View className="flex-row flex-wrap gap-1">
              {UPI_APP_OPTIONS.filter((app,index) => index < 3 || app.value === "cash" || app.value === upiApp).map(app => (
                <Pressable key={app.value} accessibilityRole="button" accessibilityLabel={app.label}
                  accessibilityState={{ selected: app.value === upiApp }}
                  onPress={() => chooseApp(app.value)}
                  className={cn("min-h-12 min-w-12 grow items-center justify-center rounded-full px-2 active:opacity-70",
                    app.value === upiApp ? "bg-lime" : "bg-surface-muted")}>
                  <Text variant="label" className={app.value === upiApp ? "text-on-lime" : "text-text"}>{app.label}</Text>
                </Pressable>
              ))}
            </View>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Payment details" accessibilityState={{ expanded: detailsOpen }}
            className="min-h-12 w-full flex-row items-center justify-between gap-2 px-1 active:opacity-70"
            onPress={() => {
              Keyboard.dismiss();
              setKeypadOpen(false);
              setDetailsOpen(!detailsOpen);
            }}>
            <Text variant="label" className="shrink text-text-muted">
              {detailsOpen ? "Hide details" : shopName.trim() || "Shop, items and notes"}
            </Text>
            {detailsOpen ? (
              <ChevronDown size={18} className="text-neem" />
            ) : (
              <ChevronRight size={18} className="text-neem" />
            )}
          </Pressable>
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
                        className="min-h-14 flex-1 items-center justify-center rounded-full bg-surface-muted active:opacity-75"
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

        {detailsOpen && <View className="gap-4">
        {!seed && prefillRawText ? (
          <View className="gap-1 rounded-input border border-border bg-surface-muted px-3.5 py-2.5">
            <Text variant="label" className="text-text-muted">
              From unrecognised message
            </Text>
            <Text variant="caption" className="text-text" selectable>
              {prefillRawText}
            </Text>
          </View>
        ) : null}
        <View className="gap-2">
          <View className="flex-row flex-wrap items-center justify-between gap-x-2">
            <Text variant="label" className="text-text-muted">
              Shop or person
            </Text>
            {BETA_FEATURES.receiptShareOcr && !seed && onPasteReceipt && (
              <TextButton onPress={onPasteReceipt}>Paste receipt</TextButton>
            )}
          </View>
          <View className="flex-row items-center gap-3 rounded-input border border-border bg-surface px-4">
            <Store size={20} className="text-neem" />
            <BottomSheetTextInput
              ref={(field) => { shopField.current = field as unknown as { focus(): void } | null; }}
              accessibilityLabel="Paid to"
              placeholder="Paid to"
              placeholderTextColor={colors.textFaint}
              value={shopName}
              onFocus={() => setKeypadOpen(false)}
              onChangeText={setShopName}
              className="min-h-12 flex-1 font-sans text-body text-text"
              maxLength={120}
            />
          </View>
          {shopName.trim().length > 0 && !matched && shopChips.length > 0 ? (
            <ListGroup>
              {shopChips.map((s, idx) => (
                <View key={s.id}>
                  {idx > 0 ? <Divider /> : null}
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
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerClassName="items-center gap-2"
            >
              {!shopName.trim() && <Text variant="caption">Recent</Text>}
              {shopChips.map((s) => (
                <Chip
                  key={s.id}
                  label={s.displayName}
                  selected={matched?.id === s.id}
                  onPress={() => pickShop(s.displayName)}
                />
              ))}
            </ScrollView>
          ) : null}
        </View>

        <View className="gap-2">
          <View className="flex-row items-center justify-between gap-2">
            <Text variant="label" className="flex-1 text-text-muted">
              What was it?
            </Text>
            <TextButton chevron onPress={() => setItemPickerOpen(true)}>
              More
            </TextButton>
          </View>
          <View className="flex-row flex-wrap gap-2">
            {topItemChips.map((c) => {
              const active = selected.includes(c.key);
              const isSuggested = !active && suggestions.some((s) => keyForItem(s.itemId) === c.key);
              return (
                <Chip
                  key={c.key}
                  label={c.label}
                  emoji={itemEmoji(c.label, c.categoryName)}
                  selected={active}
                  suggested={isSuggested}
                  onPress={() => toggle(c.key)}
                />
              );
            })}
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

        <ListGroup className="mt-1">
          {(selected.length < 2 || !!onOpenOwed) && (
            <>
              <Divider />
              <View className="min-h-12 flex-row flex-wrap items-center justify-between gap-2 px-4 py-1">
                {selected.length < 2 ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Split into multiple items"
                    onPress={() => setItemPickerOpen(true)}
                    className="min-h-12 flex-row items-center gap-1.5 px-1 active:opacity-75"
                  >
                    <GitMerge size={16} className="text-neem" />
                    <Text variant="label" className="text-neem">
                      Split items
                    </Text>
                  </Pressable>
                ) : (
                  <View />
                )}
                {onOpenOwed ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Paid for someone"
                    onPress={() => save(true)}
                    className="min-h-12 flex-row items-center gap-1.5 px-1 active:opacity-75"
                  >
                    <Users size={16} className="text-neem" />
                    <Text variant="label" className="text-neem">
                      Paid for someone
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            </>
          )}
          <Divider />
          <View className="min-h-12 flex-row items-center justify-between gap-3 px-4 py-1">
            <Text variant="caption" className="text-text-muted">
              Note
            </Text>
            <BottomSheetTextInput
              accessibilityLabel="Note"
              placeholder="Optional note..."
              placeholderTextColor={colors.textFaint}
              value={note}
              onChangeText={setNote}
              onFocus={() => {
                setKeypadOpen(false);
                scrollFieldIntoView();
              }}
              className="min-h-12 flex-1 text-right font-sans text-body text-text"
              maxLength={500}
            />
          </View>
          {!editing && (
            <>
              <Divider />
              <View className="min-h-12 flex-row items-center justify-between gap-2 px-4 py-1">
                <Text variant="caption" className="text-text-muted">
                  Date
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Date: ${
                    usePrefillDate && prefillOccurredAt
                      ? dayLabel(istDayKey(prefillOccurredAt), Date.now())
                      : (DAY_CHOICES[dayOffset] ?? "Today")
                  }`}
                  onPress={() => setDatePickerOpen(true)}
                  className="min-h-12 flex-row items-center gap-1.5 px-1 active:opacity-75"
                >
                  <Calendar size={15} className="text-neem" />
                  <Text variant="label" className="text-neem">
                    {usePrefillDate && prefillOccurredAt
                      ? dayLabel(istDayKey(prefillOccurredAt), Date.now())
                      : (DAY_CHOICES[dayOffset] ?? "Today")}
                  </Text>
                </Pressable>
              </View>
            </>
          )}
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
          <View className="flex-row items-center justify-between gap-3 rounded-card border border-border bg-surface px-4 py-2">
            <Text className="flex-1" numberOfLines={1}>
              Quantity · {labelFor(selected[0])}
            </Text>
            <QuantityStepper
              label={labelFor(selected[0])}
              value={qtyByKey[selected[0]] ?? 1}
              max={99}
              onChange={(delta) =>
                setQtyByKey((q) => ({ ...q, [selected[0]]: Math.min(99, Math.max(1, (q[selected[0]] ?? 1) + delta)) }))
              }
            />
          </View>
        )}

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
        </View>}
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
        title="Payment method"
        value={upiApp}
        options={UPI_APP_OPTIONS}
        onSelect={chooseApp}
        onClose={() => setAppPickerOpen(false)}
      />
      <PickerSheet
        open={datePickerOpen}
        title="Date"
        value={usePrefillDate ? null : String(dayOffset)}
        options={DATE_OPTIONS}
        onSelect={(v) => {
          setUsePrefillDate(false);
          setDayOffset(Number(v) || 0);
        }}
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
          loading={showSlowSpinner}
          disabled={saving || !amountPaise || (detailsOpen && !!shopName.trim() && status !== null && status.state !== "ok")}
          onPress={() => { if (!detailsOpen && status && status.state !== "ok") { setDetailsOpen(true); setKeypadOpen(false); return; } save(); }}
        >
          {amountPaise && !shopName.trim() ? "Add shop to continue" : "Save payment"}
        </Button>
      </View>
    </View>
  );
}
