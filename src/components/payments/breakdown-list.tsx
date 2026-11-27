import Link from "next/link";
import { formatINR } from "@/lib/money";

export type BreakdownItem = {
  key: string;
  name: string;
  totalPaise: number;
  share: number;
  meta?: string;
  href?: string;
};

/** Horizontal bars with ₹ labels; each row links to the matching payments. */
export function BreakdownList({ rows, label }: { rows: BreakdownItem[]; label: string }) {
  const max = Math.max(...rows.map((r) => r.totalPaise), 1);
  return (
    <ul aria-label={label} className="flex flex-col gap-1">
      {rows.map((r) => {
        const body = (
          <span className="flex flex-col gap-1.5 py-2">
            <span className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 truncate font-medium">{r.name}</span>
              <span className="shrink-0 tabular-nums">{formatINR(r.totalPaise)}</span>
            </span>
            <span className="flex items-center gap-3">
              <span className="h-1.5 flex-1 overflow-hidden rounded-[var(--radius-pill)] bg-[var(--surface-muted)]">
                <span
                  className="block h-full rounded-[var(--radius-pill)] bg-[var(--accent)]"
                  style={{ width: `${Math.max((r.totalPaise / max) * 100, 2)}%` }}
                />
              </span>
              <span className="w-24 shrink-0 text-right text-[length:var(--text-xs)] text-[var(--text-secondary)]">
                {r.meta ?? `${Math.round(r.share * 100)}%`}
              </span>
            </span>
          </span>
        );
        return (
          <li key={r.key}>
            {r.href ? (
              <Link
                href={r.href}
                className="block rounded-[var(--radius-control)] px-2 hover:bg-[var(--surface-muted)]"
              >
                {body}
              </Link>
            ) : (
              <div className="px-2">{body}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
