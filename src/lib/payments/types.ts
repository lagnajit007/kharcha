import type { Database } from "@/lib/supabase/types";

type Enums = Database["public"]["Enums"];

export type PaymentLine = {
  id: string;
  itemId: string | null;
  itemName: string | null;
  categoryId: string | null;
  amountPaise: number;
  quantity: number;
};

/** A payment as the app shows it: the bank-level transaction plus what it bought. */
export type Payment = {
  id: string;
  amountPaise: number;
  direction: Enums["txn_direction"];
  occurredAt: string;
  upiApp: Enums["upi_app"] | null;
  source: Enums["txn_source"];
  status: Enums["txn_status"];
  isTransfer: boolean;
  isSample: boolean;
  note: string | null;
  shop: { id: string; name: string } | null;
  lines: PaymentLine[];
};

/** Counts as spend: money out, not a transfer to a friend or your own account (PRD CA-6). */
export const isSpend = (p: Pick<Payment, "direction" | "isTransfer">) =>
  p.direction === "debit" && !p.isTransfer;
