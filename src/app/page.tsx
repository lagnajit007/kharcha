import Link from "next/link";
import { Wallet } from "lucide-react";
import { PageStub } from "@/components/page-stub";

// Temporary links until the floating bottom nav lands (Prompt 0b).
const tabs = [
  { href: "/transactions", label: "Payments" },
  { href: "/add", label: "Add" },
  { href: "/inbox", label: "Inbox" },
  { href: "/insights", label: "Insights" },
];

export default function HomePage() {
  return (
    <PageStub
      title="Home"
      emptyTitle="No spending yet"
      description="Add your first UPI payment to see where your money goes this month."
      icon={<Wallet width={24} height={24} strokeWidth={1.5} />}
      action={
        <nav aria-label="Sections" className="flex flex-wrap justify-center gap-2">
          {tabs.map((t) => (
            <Link
              key={t.href}
              href={t.href}
              className="flex min-h-11 items-center rounded-[var(--radius-pill)] border border-[var(--border)] bg-[var(--surface)] px-4 text-[length:var(--text-sm)] font-medium text-[var(--foreground)] hover:bg-[var(--surface-muted)]"
            >
              {t.label}
            </Link>
          ))}
        </nav>
      }
    />
  );
}
