import Link from "next/link";
import { CircleUser } from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";

export function AppHeader() {
  return (
    <header className="sticky top-0 z-40 flex h-14 items-center justify-between bg-[var(--background)] px-4 pt-[env(safe-area-inset-top)]">
      <Link
        href="/"
        className="font-heading text-[length:var(--text-xl)] font-semibold tracking-[var(--tracking-display)] text-[var(--foreground)]"
      >
        Kharcha
      </Link>
      <div className="flex items-center gap-1">
        <ThemeToggle />
        <Link
          href="/settings"
          aria-label="Profile and settings"
          className="flex h-11 w-11 items-center justify-center rounded-full text-[var(--foreground)] hover:bg-[var(--surface-muted)]"
        >
          <CircleUser size={24} aria-hidden />
        </Link>
      </div>
    </header>
  );
}
