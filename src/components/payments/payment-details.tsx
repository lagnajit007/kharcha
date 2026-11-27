"use client";

import { createContext, useContext, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Trash2 } from "lucide-react";
import { Alert } from "@/components/arc/alert/alert";
import { Button } from "@/components/arc/button/button";
import { Dialog, DialogClose, DialogContent } from "@/components/arc/dialog/dialog";
import { Drawer, DrawerContent } from "@/components/arc/drawer/drawer";
import { Switch } from "@/components/arc/switch/switch";
import Toast from "@/components/arc/toast/toast";
import { formatINR } from "@/lib/money";
import { deletePayment, setTransfer } from "@/lib/payments/actions";
import { dayLabel, formatTime, istDayKey } from "@/lib/payments/days";
import type { Payment } from "@/lib/payments/types";
import type { QuickAddContext } from "@/lib/quick-add/context";
import { PaymentSheet } from "./payment-sheet";
import { appLabel } from "./payment-row";

const SOURCE_LABEL: Record<Payment["source"], string> = {
  manual: "Quick add",
  screenshot: "Screenshot",
  statement: "Bank statement",
  gmail: "Gmail",
  notification: "Notification",
  aa: "Account Aggregator",
};

const OpenPayment = createContext<(p: Payment) => void>(() => {});

/** Lets any list open the detail drawer for a payment. */
export const useOpenPayment = () => useContext(OpenPayment);

/**
 * Detail drawer (PRD CA-6): amount, shop, app, time, item lines, source; edit, delete, and
 * "mark as transfer". Wrap a screen in this provider and call useOpenPayment() from rows.
 */
export function PaymentDetailsProvider({
  context,
  children,
}: {
  context: QuickAddContext;
  children: ReactNode;
}) {
  const router = useRouter();
  const [payment, setPayment] = useState<Payment | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<Payment | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  function open(p: Payment) {
    setPayment(p);
    setError(undefined);
    setDrawerOpen(true);
  }

  function done(message: string) {
    setToast(message);
    router.refresh();
  }

  function toggleTransfer(next: boolean) {
    if (!payment) return;
    const p = payment;
    setPayment({ ...p, isTransfer: next }); // optimistic
    startTransition(async () => {
      const r = await setTransfer(p.id, next);
      if (!r.ok) {
        setPayment(p);
        setError(r.error);
        return;
      }
      done(next ? "Marked as a transfer — left out of spending" : "Counted as spending again");
    });
  }

  function remove() {
    if (!payment) return;
    const p = payment;
    startTransition(async () => {
      const r = await deletePayment(p.id);
      setConfirmDelete(false);
      if (!r.ok) return setError(r.error);
      setDrawerOpen(false);
      done(`Deleted ${formatINR(p.amountPaise)} at ${p.shop?.name ?? "payee"}`);
    });
  }

  const p = payment;
  return (
    <OpenPayment.Provider value={open}>
      {children}

      <Drawer open={drawerOpen} onOpenChange={setDrawerOpen}>
        {p && (
          <DrawerContent
            side="bottom"
            title={p.shop?.name ?? "Payment"}
            description={`${dayLabel(istDayKey(p.occurredAt))}, ${formatTime(p.occurredAt)} · ${appLabel(p.upiApp)}`}
          >
            <div className="flex flex-col gap-5 pb-[calc(env(safe-area-inset-bottom)+12px)]">
              <p
                className={`font-heading text-[length:var(--text-4xl)] font-semibold tabular-nums ${p.isTransfer ? "text-[var(--text-muted)]" : ""}`}
                data-testid="drawer-amount"
              >
                {formatINR(p.amountPaise)}
              </p>

              <section aria-label="Items" className="flex flex-col gap-1">
                <h3 className="text-[length:var(--text-sm)] font-medium text-[var(--text-secondary)]">
                  What it bought
                </h3>
                {p.lines.length ? (
                  <ul className="flex flex-col divide-y divide-[var(--border-subtle)]">
                    {p.lines.map((l) => (
                      <li key={l.id} className="flex items-center justify-between py-2">
                        <span>
                          {l.itemName ?? "Item"}
                          {l.quantity > 1 && (
                            <span className="text-[var(--text-secondary)]"> × {l.quantity}</span>
                          )}
                        </span>
                        <span className="tabular-nums">{formatINR(l.amountPaise)}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-[var(--text-secondary)]">
                    No items yet. Tap Edit to add what you bought.
                  </p>
                )}
              </section>

              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[length:var(--text-sm)]">
                <dt className="text-[var(--text-secondary)]">Source</dt>
                <dd>{SOURCE_LABEL[p.source]}</dd>
                {p.note && (
                  <>
                    <dt className="text-[var(--text-secondary)]">Note</dt>
                    <dd>{p.note}</dd>
                  </>
                )}
                {p.isSample && (
                  <>
                    <dt className="text-[var(--text-secondary)]">Data</dt>
                    <dd>Sample payment</dd>
                  </>
                )}
              </dl>

              <div className="flex items-center justify-between gap-4 rounded-[var(--radius-control)] border border-[var(--border)] p-3">
                <span className="flex flex-col">
                  <span className="font-medium">Transfer</span>
                  <span className="text-[length:var(--text-sm)] text-[var(--text-secondary)]">
                    To a friend or your own account. Not counted as spending.
                  </span>
                </span>
                <Switch
                  aria-label="Mark as transfer"
                  checked={p.isTransfer}
                  disabled={pending}
                  onCheckedChange={toggleTransfer}
                />
              </div>

              {error && (
                <Alert tone="danger" title="Not saved">
                  {error}
                </Alert>
              )}

              <div className="flex gap-3">
                <Button
                  variant="secondary"
                  className="flex-1"
                  onClick={() => {
                    setDrawerOpen(false);
                    setEditing(p);
                  }}
                >
                  <span className="flex items-center justify-center gap-2">
                    <Pencil size={16} aria-hidden /> Edit
                  </span>
                </Button>
                <Button variant="danger" className="flex-1" onClick={() => setConfirmDelete(true)}>
                  <span className="flex items-center justify-center gap-2">
                    <Trash2 size={16} aria-hidden /> Delete
                  </span>
                </Button>
              </div>
            </div>
          </DrawerContent>
        )}
      </Drawer>

      <Dialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <DialogContent
          title="Delete this payment?"
          description={
            p
              ? `${formatINR(p.amountPaise)} at ${p.shop?.name ?? "payee"} will be removed with its items.`
              : ""
          }
        >
          <div className="flex justify-end gap-3">
            <DialogClose asChild>
              <Button variant="ghost">Keep it</Button>
            </DialogClose>
            <Button variant="danger" loading={pending} onClick={remove}>
              Delete
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {editing && (
        <PaymentSheet
          key={editing.id}
          context={context}
          editing={editing}
          open
          onOpenChange={(o) => {
            if (!o) setEditing(null);
          }}
          onSaved={done}
        />
      )}

      {toast && (
        <Toast
          key={toast}
          title={toast}
          open
          onOpenChange={(o) => {
            if (!o) setToast(null);
          }}
        />
      )}
    </OpenPayment.Provider>
  );
}
