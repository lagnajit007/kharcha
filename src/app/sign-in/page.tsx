import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Camera, FileSpreadsheet, ShieldCheck, Zap } from "lucide-react";
import { Alert } from "@/components/arc/alert/alert";
import { GoogleSignInButton } from "@/components/auth/google-sign-in-button";
import { getUser } from "@/lib/auth/session";
import { safeNextPath } from "@/lib/auth/paths";

export const metadata: Metadata = { title: "Sign in · Kharcha" };

const steps = [
  {
    icon: Zap,
    title: "Add a payment in 3 seconds",
    body: "Amount, shop, and the items it remembers.",
  },
  { icon: Camera, title: "Or share a screenshot", body: "From GPay, PhonePe, Zepto or Blinkit." },
  {
    icon: FileSpreadsheet,
    title: "Import your statement",
    body: "Weekly, to catch anything you missed.",
  },
];

const errors: Record<string, string> = {
  cancelled: "Sign-in was cancelled. Try again when you're ready.",
  failed: "That sign-in link didn't work. Please try again.",
};

/** Reads the session and query string, so it streams in behind Suspense (Cache Components). */
async function SignInAction({ searchParams }: PageProps<"/sign-in">) {
  const params = await searchParams;
  const next = safeNextPath(typeof params.next === "string" ? params.next : null);
  if (await getUser()) redirect(next);
  const error = typeof params.error === "string" ? errors[params.error] : undefined;

  return (
    <div className="flex flex-col gap-3">
      {error && (
        <Alert tone="danger" title="Not signed in">
          {error}
        </Alert>
      )}
      <GoogleSignInButton next={next === "/" ? undefined : next} />
    </div>
  );
}

export default function SignInPage(props: PageProps<"/sign-in">) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-lg flex-col gap-8 px-5 pt-[calc(env(safe-area-inset-top)+40px)] pb-10">
      <header className="flex flex-col gap-3">
        <p className="font-heading text-[length:var(--text-xl)] font-semibold tracking-[var(--tracking-display)]">
          Kharcha
        </p>
        <h1 className="font-heading text-[length:var(--text-4xl)] leading-[var(--leading-display)] font-semibold tracking-[var(--tracking-display)]">
          See what you actually bought.
        </h1>
        <p className="text-[length:var(--text-lg)] text-[var(--text-secondary)]">
          Every UPI payment, from every app, with the items it paid for — not just the shop name.
        </p>
      </header>

      <ol className="flex flex-col gap-4" aria-label="How it works">
        {steps.map(({ icon: Icon, title, body }) => (
          <li key={title} className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--radius-control)] border border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text-secondary)]">
              <Icon size={20} aria-hidden />
            </span>
            <span className="flex flex-col">
              <span className="font-medium">{title}</span>
              <span className="text-[length:var(--text-sm)] text-[var(--text-secondary)]">
                {body}
              </span>
            </span>
          </li>
        ))}
      </ol>

      <div className="mt-auto flex flex-col gap-4">
        <Suspense fallback={<div className="h-11" aria-hidden />}>
          <SignInAction {...props} />
        </Suspense>
        <p className="flex items-start gap-2 text-[length:var(--text-sm)] text-[var(--text-secondary)]">
          <ShieldCheck size={16} className="mt-0.5 shrink-0" aria-hidden />
          <span>
            Private by design: no SMS reading, no bank passwords. Your data is yours to export or
            delete any time.
          </span>
        </p>
      </div>
    </main>
  );
}
