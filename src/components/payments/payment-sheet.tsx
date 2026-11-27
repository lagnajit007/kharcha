"use client";

import { useEffect, useMemo, useRef, useState, useTransition, type FormEvent } from "react";
import { BottomSheet } from "@/components/arc/bottom-sheet/bottom-sheet";
import { Button } from "@/components/arc/button/button";
import { ChipGroup } from "@/components/arc/chip-group/chip-group";
import { Input } from "@/components/arc/input/input";
import { MoneyInput } from "@/components/arc/money-input/money-input";
import SegmentedControl from "@/components/arc/segmented-control/segmented-control";
import { Alert } from "@/components/arc/alert/alert";
import { formatINR } from "@/lib/money";
import { UPI_APPS } from "@/lib/onboarding/onboarding";
import type { QuickAddContext, ShopOption } from "@/lib/quick-add/context";
import { splitEvenly, splitStatus } from "@/lib/quick-add/split";
import { suggestForShop } from "@/lib/quick-add/suggest";
import type { UpiAppValue } from "@/lib/supabase/types";
import { saveQuickAdd, updatePayment } from "@/lib/payments/actions";
import { fromIstInput, toIstInput } from "@/lib/payments/days";
import type { Payment } from "@/lib/payments/types";

const NEW = "new:";
const MAX_SHOP_CHIPS = 6;

const norm = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();

function matchShop(shops: ShopOption[], text: string) {
  const q = norm(text);
  if (!q) return null;
  return (
    shops.find((s) => norm(s.name) === q) ??
    shops.find((s) => s.aliases.some((a) => norm(a) === q)) ??
    null
  );
}

/**
 * Quick add (new payment) or edit (existing payment) in a bottom sheet. For edits, give the sheet
 * `key={payment.id}` so it starts from that payment's values.
 */
export function PaymentSheet({
  context,
  open,
  onOpenChange,
  onSaved,
  editing,
}: {
  context: QuickAddContext;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: (message: string) => void;
  editing?: Payment | null;
}) {
  const appOptions = (
    context.profileApps.length ? context.profileApps : UPI_APPS.map((a) => a.value)
  ).map((value) => ({ value, label: UPI_APPS.find((a) => a.value === value)?.label ?? value }));

  const initial = suggestForShop({
    shopId: null,
    memory: context.memory,
    items: context.items,
    lastUsedApp: context.lastUsedApp,
    profileApps: context.profileApps,
  });

  const editLines = (editing?.lines ?? []).filter((l) => l.itemId);
  const [amount, setAmount] = useState<number | null>(editing?.amountPaise ?? null);
  const [shopText, setShopText] = useState(editing?.shop?.name ?? "");
  const [upiApp, setUpiApp] = useState<UpiAppValue>(editing?.upiApp ?? initial.upiApp);
  /** The shop the item chips were last suggested for; chip order is derived from fresh context. */
  const [suggestShopId, setSuggestShopId] = useState<string | null>(editing?.shop?.id ?? null);
  const [newItems, setNewItems] = useState<string[]>([]);
  const [selected, setSelected] = useState<string[]>(editLines.map((l) => l.itemId!));
  const [splits, setSplits] = useState<Record<string, number | null>>(
    editLines.length >= 2
      ? Object.fromEntries(editLines.map((l) => [l.itemId!, l.amountPaise]))
      : {},
  );
  const [itemDraft, setItemDraft] = useState("");
  const [note, setNote] = useState(editing?.note ?? "");
  const [when, setWhen] = useState(editing ? toIstInput(editing.occurredAt) : "");
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const amountRef = useRef<HTMLInputElement>(null);

  // Derived, not stored: after a save, router.refresh() brings new items and memory in `context`.
  const itemOrder = useMemo(
    () =>
      suggestForShop({
        shopId: suggestShopId,
        memory: context.memory,
        items: context.items,
        lastUsedApp: context.lastUsedApp,
        profileApps: context.profileApps,
      }).itemOrder,
    [context, suggestShopId],
  );

  // Focus the amount whenever the sheet opens (by default on /add, or from the Quick add card),
  // so the number keypad is up straight away.
  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => amountRef.current?.focus(), 400);
    return () => clearTimeout(t);
  }, [open]);

  const matched = matchShop(context.shops, shopText);
  const nameOf = (id: string) =>
    id.startsWith(NEW)
      ? id.slice(NEW.length)
      : (context.items.find((i) => i.id === id)?.name ?? id);

  const shopChips = useMemo(() => {
    const q = norm(shopText);
    const list = q
      ? context.shops.filter(
          (s) => norm(s.name).includes(q) || s.aliases.some((a) => norm(a).includes(q)),
        )
      : context.shops;
    return list.slice(0, MAX_SHOP_CHIPS).map((s) => ({ value: s.id, label: s.name }));
  }, [context.shops, shopText]);

  /** Re-split evenly whenever the total or the chosen items change. */
  function resplit(total: number | null, ids: string[]) {
    if (!total || ids.length < 2) return setSplits({});
    const parts = splitEvenly(total, ids.length);
    setSplits(Object.fromEntries(ids.map((id, i) => [id, parts[i]])));
  }

  /** When the text now names a different known shop, pre-fill from its memory (PRD CA-2). */
  function changeShop(text: string) {
    const before = matchShop(context.shops, shopText)?.id ?? null;
    const after = matchShop(context.shops, text);
    setShopText(text);
    if ((after?.id ?? null) === before) return;
    const s = suggestForShop({
      shopId: after?.id ?? null,
      memory: context.memory,
      items: context.items,
      lastUsedApp: context.lastUsedApp,
      profileApps: context.profileApps,
    });
    setUpiApp(s.upiApp);
    setSuggestShopId(after?.id ?? null);
    setSelected(s.selectedItemIds);
    resplit(amount, s.selectedItemIds);
  }

  function changeAmount(value: number | null) {
    setAmount(value);
    resplit(value, selected);
  }

  function changeSelected(ids: string[]) {
    setSelected(ids);
    resplit(amount, ids);
  }

  function addItem(e: FormEvent) {
    e.preventDefault();
    const name = itemDraft.trim().replace(/\s+/g, " ");
    if (!name) return;
    const existing = context.items.find((i) => norm(i.name) === norm(name));
    const id = existing?.id ?? `${NEW}${name}`;
    if (!existing && !newItems.some((n) => norm(n) === norm(name)))
      setNewItems((n) => [...n, name]);
    changeSelected(selected.includes(id) ? selected : [...selected, id]);
    setItemDraft("");
  }

  function reset() {
    setAmount(null);
    setShopText("");
    // Keep the app just used: it's the best guess for the next payment.
    setSuggestShopId(null);
    setNewItems([]);
    setSelected([]);
    setSplits({});
    setNote("");
    setError(undefined);
  }

  const status =
    selected.length >= 2 && amount
      ? splitStatus(
          amount,
          selected.map((id) => splits[id] ?? null),
        )
      : null;
  const canSave = Boolean(
    amount && amount > 0 && shopText.trim() && (!status || status.state === "ok"),
  );

  function save() {
    if (!amount) return;
    setError(undefined);
    const lines = selected.map((id) => ({
      ...(id.startsWith(NEW) ? { itemName: id.slice(NEW.length) } : { itemId: id }),
      amountPaise: selected.length === 1 ? amount : (splits[id] ?? 0),
    }));
    const payment = { amountPaise: amount, shop: shopText, upiApp, note, lines };
    const shopLabel = shopText.trim().replace(/\s+/g, " ");
    startTransition(async () => {
      if (editing) {
        const occurredAt = fromIstInput(when);
        if (!occurredAt) return setError("Enter when the payment happened");
        const result = await updatePayment({ id: editing.id, occurredAt, payment });
        if (!result.ok) return setError(result.error);
        onSaved(`Updated ${formatINR(amount)} at ${shopLabel}`);
        onOpenChange(false);
        return;
      }
      const result = await saveQuickAdd(payment);
      if (!result.ok) return setError(result.error);
      onSaved(`Saved ${formatINR(amount)} at ${shopLabel}`);
      reset();
      onOpenChange(false);
    });
  }

  const itemOptions = [
    ...itemOrder.map((id) => ({ value: id, label: nameOf(id) })),
    ...newItems.map((n) => ({ value: `${NEW}${n}`, label: n })),
  ];

  return (
    <BottomSheet
      open={open}
      onOpenChange={onOpenChange}
      title={editing ? "Edit payment" : "Quick add"}
      description={editing ? "Change any detail, then save." : "Amount, shop, and what you bought."}
      detents={[0.92]}
    >
      <div className="flex flex-col gap-5 pb-[calc(env(safe-area-inset-bottom)+16px)]">
        <MoneyInput
          ref={amountRef}
          label="Amount"
          currency="INR"
          currencies={["INR"]}
          locale="en-IN"
          quickAdd={[10, 20, 50, 100]}
          value={amount}
          onValueChange={(v) => changeAmount(v)}
        />

        <div className="flex flex-col gap-2">
          <Input
            label="Paid to"
            placeholder="Shop or person"
            autoComplete="off"
            maxLength={120}
            value={shopText}
            onChange={(e) => changeShop(e.target.value)}
          />
          {shopChips.length > 0 && (
            <ChipGroup
              label="Recent shops"
              multiple={false}
              options={shopChips}
              value={matched ? [matched.id] : []}
              onValueChange={(v) => {
                const shop = context.shops.find((s) => s.id === v[0]);
                changeShop(shop ? shop.name : "");
              }}
            />
          )}
        </div>

        <div className="flex flex-col gap-2">
          <span className="text-[length:var(--text-sm)] font-medium">Paid with</span>
          <SegmentedControl
            label="UPI app"
            options={appOptions}
            value={upiApp}
            onValueChange={(v) => setUpiApp(v as UpiAppValue)}
            fullWidth={appOptions.length <= 4}
          />
        </div>

        <div className="flex flex-col gap-2">
          <ChipGroup
            label="What did you buy?"
            options={itemOptions}
            value={selected}
            onValueChange={changeSelected}
            maxVisible={12}
          />
          <form onSubmit={addItem} className="flex items-end gap-2">
            <div className="flex-1">
              <Input
                label="Something else?"
                placeholder="e.g. Pan masala"
                maxLength={60}
                value={itemDraft}
                onChange={(e) => setItemDraft(e.target.value)}
              />
            </div>
            <Button type="submit" variant="secondary" disabled={!itemDraft.trim()}>
              Add
            </Button>
          </form>
        </div>

        {selected.length >= 2 && (
          <fieldset className="flex flex-col gap-3" aria-describedby="split-status">
            <legend className="mb-1 text-[length:var(--text-sm)] font-medium">
              Split the amount
            </legend>
            {selected.map((id) => (
              <MoneyInput
                key={id}
                label={nameOf(id)}
                currency="INR"
                currencies={["INR"]}
                locale="en-IN"
                quickAdd={[]}
                value={splits[id] ?? null}
                onValueChange={(v) => setSplits((s) => ({ ...s, [id]: v }))}
              />
            ))}
            <p
              id="split-status"
              role="status"
              className={`text-[length:var(--text-sm)] ${
                status?.state === "ok" ? "text-[var(--success)]" : "text-[var(--danger)]"
              }`}
            >
              {status?.state === "ok"
                ? "Adds up to the total"
                : status?.state === "left"
                  ? `${formatINR(status.diff)} left to assign`
                  : status
                    ? `${formatINR(status.diff)} over the total`
                    : "Enter the amount first"}
            </p>
          </fieldset>
        )}

        {editing && (
          <Input
            label="When"
            type="datetime-local"
            value={when}
            max={toIstInput(new Date().toISOString())}
            onChange={(e) => setWhen(e.target.value)}
          />
        )}

        <Input
          label="Note (optional)"
          maxLength={500}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />

        {error && (
          <Alert tone="danger" title="Not saved">
            {error}
          </Alert>
        )}

        {/* Pinned to the bottom of the sheet so a remembered shop is amount → shop → Save, no scrolling. */}
        <div className="sticky bottom-0 bg-[var(--surface-raised)] pt-2 pb-2">
          <Button size="lg" className="w-full" disabled={!canSave} loading={pending} onClick={save}>
            Save
          </Button>
        </div>
      </div>
    </BottomSheet>
  );
}
