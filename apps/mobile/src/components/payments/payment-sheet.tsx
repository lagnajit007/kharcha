import { useEffect, useMemo, useRef, useState, type ComponentRef } from "react";
import { Keyboard, Pressable, ScrollView, View, type TextInput } from "react-native";
import { BottomSheetScrollView, BottomSheetTextInput } from "@gorhom/bottom-sheet";
import * as Haptics from "expo-haptics";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useDb, useQuery } from "@/db/provider";
import { InputError, listItems, listShops, savePayment, suggestItems, updatePayment, type PaymentRow } from "@/db/repo";
import { formatINR, parseRupees } from "@/lib/money";
import { UPI_APPS } from "@/lib/starter";
import { dispatchPendingAlerts } from "@/capture/alerts";
import { Button, Chip, Text, cn, inputClass } from "@/components/ui/primitives";
import { buildInput, daysAgo, evenSplit, formStatus, keyForItem, keyForNew } from "./payment-form";

const MAX_SHOP_CHIPS = 6;
const norm = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();

const fieldClass = inputClass;

/**
 * Quick add (A4) and edit (A5) in one form. For a known shop: amount → tap the shop chip → Save,
 * with items and UPI app pre-filled from shop memory.
 */
export function PaymentForm({
  editing,
  prefillAmountPaise,
  onDone,
  onPasteReceipt,
}: {
  editing?: PaymentRow | null;
  /** Starting amount, e.g. from an unrecognised bank SMS. */
  prefillAmountPaise?: number | null;
  onDone: (message: string) => void;
  onPasteReceipt?: () => void;
}) {
  const { db, mutate } = useDb();
  const insets = useSafeAreaInsets();
  const shops = useQuery(listShops);
  const items = useQuery((db) => listItems(db, { includeArchived: false }));

  const [amountText, setAmountText] = useState(
    editing ? String(editing.amountPaise / 100) : prefillAmountPaise ? String(prefillAmountPaise / 100) : "",
  );
  const [shopName, setShopName] = useState(editing?.shopName ?? "");
  const [upiApp, setUpiApp] = useState(editing?.upiApp ?? "gpay");
  const [selected, setSelected] = useState<string[]>(
    editing ? editing.lines.filter((l) => l.itemId).map((l) => keyForItem(l.itemId!)) : [],
  );
  const [splitText, setSplitText] = useState<Record<string, string>>(
    editing && editing.lines.length > 1
      ? Object.fromEntries(
          editing.lines.filter((l) => l.itemId).map((l) => [keyForItem(l.itemId!), String(l.amountPaise / 100)]),
        )
      : {},
  );
  const [qtyByKey, setQtyByKey] = useState<Record<string, number>>(
    editing
      ? Object.fromEntries(
          editing.lines.filter((l) => l.itemId).map((l) => [keyForItem(l.itemId!), Math.max(1, l.qty)]),
        )
      : {},
  );
  const [newItems, setNewItems] = useState<string[]>([]);
  const [itemDraft, setItemDraft] = useState("");
  const [note, setNote] = useState(editing?.note ?? "");
  const [dayOffset, setDayOffset] = useState(0);
  const [error, setError] = useState<string>();
  const amountRef = useRef<ComponentRef<typeof TextInput>>(null);

  useEffect(() => {
    if (editing) return;
    const t = setTimeout(() => amountRef.current?.focus(), 350);
    return () => clearTimeout(t);
  }, [editing]);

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
    return [...first, ...rest, ...newItems.map((n) => ({ key: keyForNew(n), label: n }))];
  }, [suggestions, items, newItems]);

  const shopChips = useMemo(() => {
    const q = norm(shopName);
    return (q ? shops.filter((s) => norm(s.displayName).includes(q)) : shops).slice(0, MAX_SHOP_CHIPS);
  }, [shops, shopName]);

  function choose(keys: string[]) {
    setSelected(keys);
    setSplitText(evenSplit(amountPaise, keys));
  }

  /** Picking a known shop pre-fills its usual item and app (only on new payments). */
  function pickShop(name: string) {
    setShopName(name);
    // A chosen shop usually completes the form; close the keyboard so Save is in view.
    Keyboard.dismiss();
    if (editing) return;
    const shop = shops.find((s) => s.displayName === name);
    if (!shop) return;
    const pre = suggestItems(db, shop.id, amountPaise)
      .filter((x) => x.preselect)
      .map((x) => keyForItem(x.itemId));
    choose(pre);
  }

  function toggle(key: string) {
    choose(selected.includes(key) ? selected.filter((k) => k !== key) : [...selected, key]);
  }

  function addItem() {
    const name = itemDraft.trim().replace(/\s+/g, " ");
    if (!name) return;
    const existing = items.find((i) => norm(i.name) === norm(name));
    const key = existing ? keyForItem(existing.id) : keyForNew(name);
    if (!existing && !newItems.some((n) => norm(n) === norm(name))) setNewItems([...newItems, name]);
    if (!selected.includes(key)) choose([...selected, key]);
    setItemDraft("");
  }

  const status = formStatus(amountText, selected, splitText);

  function save() {
    setError(undefined);
    const built = buildInput({
      amountText,
      shopName,
      upiApp,
      note,
      occurredAt: editing ? undefined : dayOffset ? daysAgo(Date.now(), dayOffset) : undefined,
      selected,
      splitText,
      qtyByKey,
    });
    if (!built.ok) return setError(built.error);
    try {
      mutate((db) => {
        if (editing) updatePayment(db, editing.id, built.input);
        else savePayment(db, built.input);
        dispatchPendingAlerts(db);
      });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      onDone(`${editing ? "Updated" : "Saved"} ${formatINR(built.input.amountPaise)} at ${shopName.trim()}`);
    } catch (e) {
      setError(e instanceof InputError ? e.message : "Couldn't save. Please try again.");
    }
  }

  const labelFor = (key: string) => itemChips.find((c) => c.key === key)?.label ?? key.slice(4);

  return (
    <View className="flex-1">
      <BottomSheetScrollView keyboardShouldPersistTaps="handled" contentContainerClassName="gap-5 px-5 pb-6">
        <View className="flex-row items-center justify-between gap-2">
          <Text variant="title">{editing ? "Edit payment" : "Quick add"}</Text>
          {!editing && onPasteReceipt && (
            <Button variant="tertiary" size="md" onPress={onPasteReceipt}>
              Paste receipt
            </Button>
          )}
        </View>

        <View className="gap-2">
          <Text variant="label">Amount</Text>
          <View className="flex-row items-center rounded-input border border-border bg-surface px-3">
            <Text className="font-sans-semibold text-heading text-text-muted">₹</Text>
            <BottomSheetTextInput
              ref={amountRef as never}
              accessibilityLabel="Amount"
              keyboardType="decimal-pad"
              inputMode="decimal"
              value={amountText}
              onChangeText={(t) => {
                setAmountText(t);
                setSplitText(evenSplit(parseRupees(t), selected));
              }}
              placeholder="0"
              className="h-16 flex-1 px-2 font-sans-semibold text-hero text-text"
            />
          </View>
        </View>

        <View className="gap-2">
          <Text variant="label">Paid to</Text>
          <BottomSheetTextInput
            accessibilityLabel="Paid to"
            placeholder="Shop or person"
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
          <Text variant="label">Paid with</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-2">
            {UPI_APPS.map((a) => (
              <Chip key={a.value} label={a.label} selected={upiApp === a.value} onPress={() => setUpiApp(a.value)} />
            ))}
          </ScrollView>
        </View>

        <View className="gap-2">
          <Text variant="label">What did you buy?</Text>
          <View className="flex-row flex-wrap gap-2">
            {itemChips.slice(0, 24).map((c) => (
              <Chip key={c.key} label={c.label} selected={selected.includes(c.key)} onPress={() => toggle(c.key)} />
            ))}
          </View>
          <View className="flex-row gap-2">
            <BottomSheetTextInput
              accessibilityLabel="Something else?"
              placeholder="Something else?"
              value={itemDraft}
              onChangeText={setItemDraft}
              onSubmitEditing={addItem}
              className={cn(fieldClass, "flex-1")}
              maxLength={60}
            />
            <Button variant="secondary" onPress={addItem} disabled={!itemDraft.trim()}>
              Add
            </Button>
          </View>
        </View>

        {selected.length === 1 && (
          <View className="flex-row items-center justify-between rounded-input border border-border bg-surface-muted px-3 py-2">
            <Text className="flex-1" numberOfLines={1}>
              Quantity · {labelFor(selected[0])}
            </Text>
            <View className="flex-row items-center gap-2">
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Decrease quantity for ${labelFor(selected[0])}`}
                hitSlop={8}
                onPress={() => setQtyByKey((q) => ({ ...q, [selected[0]]: Math.max(1, (q[selected[0]] ?? 1) - 1) }))}
                className="h-9 w-9 items-center justify-center rounded-full bg-surface"
              >
                <Text variant="heading">−</Text>
              </Pressable>
              <Text variant="body-strong" className="w-7 text-center" style={{ fontVariant: ["tabular-nums"] }}>
                {qtyByKey[selected[0]] ?? 1}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Increase quantity for ${labelFor(selected[0])}`}
                hitSlop={8}
                onPress={() => setQtyByKey((q) => ({ ...q, [selected[0]]: Math.min(99, (q[selected[0]] ?? 1) + 1) }))}
                className="h-9 w-9 items-center justify-center rounded-full bg-surface"
              >
                <Text variant="heading">+</Text>
              </Pressable>
            </View>
          </View>
        )}

        {selected.length >= 2 && (
          <View className="gap-2">
            <Text variant="label">Split the amount</Text>
            {selected.map((key) => {
              const q = qtyByKey[key] ?? 1;
              return (
                <View key={key} className="flex-row items-center gap-2">
                  <Text className="flex-1" numberOfLines={1}>
                    {labelFor(key)}
                  </Text>
                  <View className="rounded-pill flex-row items-center gap-1 bg-surface-muted px-1.5 py-1">
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Decrease quantity for ${labelFor(key)}`}
                      hitSlop={6}
                      onPress={() => setQtyByKey((prev) => ({ ...prev, [key]: Math.max(1, q - 1) }))}
                      className="h-7 w-7 items-center justify-center rounded-full bg-surface"
                    >
                      <Text variant="label">−</Text>
                    </Pressable>
                    <Text variant="label" className="w-5 text-center" style={{ fontVariant: ["tabular-nums"] }}>
                      {q}
                    </Text>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Increase quantity for ${labelFor(key)}`}
                      hitSlop={6}
                      onPress={() => setQtyByKey((prev) => ({ ...prev, [key]: Math.min(99, q + 1) }))}
                      className="h-7 w-7 items-center justify-center rounded-full bg-surface"
                    >
                      <Text variant="label">+</Text>
                    </Pressable>
                  </View>
                  <BottomSheetTextInput
                    accessibilityLabel={`Amount for ${labelFor(key)}`}
                    keyboardType="decimal-pad"
                    value={splitText[key] ?? ""}
                    onChangeText={(t) => setSplitText({ ...splitText, [key]: t })}
                    className={cn(fieldClass, "w-28 text-right")}
                  />
                </View>
              );
            })}
            <Text
              className={status?.state === "ok" ? "text-label text-credit" : "text-label text-sindoor"}
              accessibilityLiveRegion="polite"
            >
              {!status
                ? "Enter the amount first"
                : status.state === "ok"
                  ? "Adds up to the total"
                  : status.state === "left"
                    ? `${formatINR(status.diff)} left to assign`
                    : `${formatINR(status.diff)} over the total`}
            </Text>
          </View>
        )}

        {!editing && (
          <View className="flex-row gap-2">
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
            className={fieldClass}
            maxLength={500}
          />
        </View>
      </BottomSheetScrollView>

      {/* Save stays in view so a known shop is amount → shop → Save, without scrolling. */}
      <View className="gap-2 border-t border-border px-5 pt-3" style={{ paddingBottom: insets.bottom + 12 }}>
        {error && (
          <Text className="text-sindoor" accessibilityRole="alert">
            {error}
          </Text>
        )}
        <Button
          size="lg"
          onPress={save}
          disabled={!amountPaise || !shopName.trim() || (status !== null && status.state !== "ok")}
        >
          Save
        </Button>
      </View>
    </View>
  );
}
