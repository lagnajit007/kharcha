"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, FileSpreadsheet, Zap } from "lucide-react";
import Toast from "@/components/arc/toast/toast";
import type { QuickAddContext } from "@/lib/quick-add/context";
import { PaymentSheet } from "@/components/payments/payment-sheet";

const later = [
  {
    icon: Camera,
    title: "Share a screenshot",
    body: "From GPay, PhonePe, Zepto or Blinkit — coming soon.",
  },
  {
    icon: FileSpreadsheet,
    title: "Import a bank statement",
    body: "CSV from your bank — coming soon.",
  },
];

/** The + Add tab: quick add opens straight away; the other capture ways arrive in M5 and M6. */
export function AddScreen({ context }: { context: QuickAddContext }) {
  const [open, setOpen] = useState(true);
  const [toast, setToast] = useState<string | null>(null);
  const router = useRouter();

  function saved(message: string) {
    setToast(message);
    // Reload shops and shop memory so the next quick add suggests what was just learned.
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-3 pt-4">
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex min-h-16 items-center gap-3 rounded-[var(--radius-panel)] border border-[var(--border)] bg-[var(--surface)] p-4 text-left hover:bg-[var(--surface-muted)]"
      >
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-control)] bg-[var(--accent)] text-[var(--accent-foreground)]">
          <Zap size={20} aria-hidden />
        </span>
        <span className="flex flex-col">
          <span className="font-medium">Quick add</span>
          <span className="text-[length:var(--text-sm)] text-[var(--text-secondary)]">
            Amount, shop and items in a few taps.
          </span>
        </span>
      </button>

      {later.map(({ icon: Icon, title, body }) => (
        <div
          key={title}
          aria-disabled="true"
          className="flex min-h-16 items-center gap-3 rounded-[var(--radius-panel)] border border-[var(--border)] p-4 opacity-60"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-control)] bg-[var(--surface-muted)] text-[var(--text-secondary)]">
            <Icon size={20} aria-hidden />
          </span>
          <span className="flex flex-col">
            <span className="font-medium">{title}</span>
            <span className="text-[length:var(--text-sm)] text-[var(--text-secondary)]">
              {body}
            </span>
          </span>
        </div>
      ))}

      <PaymentSheet context={context} open={open} onOpenChange={setOpen} onSaved={saved} />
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
    </div>
  );
}
