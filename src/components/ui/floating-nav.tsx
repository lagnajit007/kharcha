"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion, MotionConfig } from "motion/react";
import { Home, ReceiptText, Plus, Inbox, ChartColumn, type LucideIcon } from "lucide-react";

type NavItem = { href: string; label: string; icon: LucideIcon };

const items: NavItem[] = [
  { href: "/", label: "Home", icon: Home },
  { href: "/transactions", label: "Payments", icon: ReceiptText },
  { href: "/add", label: "Add", icon: Plus },
  { href: "/inbox", label: "Inbox", icon: Inbox },
  { href: "/insights", label: "Insights", icon: ChartColumn },
];

export default function FloatingNav({ inboxCount = 0 }: { inboxCount?: number }) {
  const pathname = usePathname();

  return (
    <MotionConfig reducedMotion="user">
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-50 mx-auto w-full max-w-lg px-3 pb-[calc(env(safe-area-inset-bottom)+12px)]"
      >
        <ul className="relative flex items-center justify-between rounded-full border border-[var(--border)] bg-[var(--surface)] px-1 py-1.5 shadow-lg">
          {items.map(({ href, label, icon: Icon }) => {
            const active = href === "/" ? pathname === "/" : pathname.startsWith(href);

            if (href === "/add") {
              return (
                <li key={href} className="flex flex-1 justify-center">
                  <Link
                    href={href}
                    aria-label="Add a payment"
                    className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--background)] shadow-md transition-transform active:scale-95"
                  >
                    <Icon size={24} aria-hidden />
                  </Link>
                </li>
              );
            }

            return (
              <li key={href} className="flex-1">
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={`relative flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-full px-1 py-1.5 text-[11px] font-medium transition-colors ${
                    active
                      ? "text-[var(--accent)]"
                      : "text-[var(--foreground)] opacity-60 hover:opacity-100"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="floating-nav-indicator"
                      className="absolute inset-0 rounded-full bg-[color-mix(in_oklab,var(--accent)_14%,transparent)]"
                      transition={{ type: "spring", stiffness: 400, damping: 30 }}
                    />
                  )}
                  <span className="relative">
                    <Icon size={22} aria-hidden />
                    {href === "/inbox" && inboxCount > 0 && (
                      <span className="absolute -right-2 -top-1 min-w-4 rounded-full bg-[var(--accent)] px-1 text-center text-[10px] leading-4 text-[var(--background)]">
                        {inboxCount > 99 ? "99+" : inboxCount}
                        <span className="sr-only"> to review</span>
                      </span>
                    )}
                  </span>
                  <span className="relative">{label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </MotionConfig>
  );
}
