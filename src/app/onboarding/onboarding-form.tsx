"use client";

import { useState, useTransition, type FormEvent } from "react";
import { Alert } from "@/components/arc/alert/alert";
import { Button } from "@/components/arc/button/button";
import { ChipGroup } from "@/components/arc/chip-group/chip-group";
import { Input } from "@/components/arc/input/input";
import { Stepper } from "@/components/arc/stepper/stepper";
import { STARTER_ITEMS, UPI_APPS } from "@/lib/onboarding/onboarding";
import type { UpiAppValue } from "@/lib/supabase/types";
import { completeOnboarding } from "./actions";

const steps = [
  { id: "apps", label: "UPI apps", description: "Where you pay" },
  { id: "items", label: "Usual items", description: "What you buy" },
];

export function OnboardingForm({
  initialApps,
  initialItems,
}: {
  initialApps: UpiAppValue[];
  initialItems: string[];
}) {
  const [step, setStep] = useState(0);
  const [apps, setApps] = useState<string[]>(initialApps);
  const starterNames = STARTER_ITEMS.map((i) => i.name);
  const [custom, setCustom] = useState<string[]>(
    initialItems.filter((n) => !starterNames.some((s) => s.toLowerCase() === n.toLowerCase())),
  );
  const [items, setItems] = useState<string[]>(initialItems);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  const itemOptions = [...starterNames, ...custom].map((name) => ({ value: name, label: name }));

  function addCustom(e: FormEvent) {
    e.preventDefault();
    const name = draft.trim().replace(/\s+/g, " ");
    if (!name) return;
    const known = itemOptions.find((o) => o.value.toLowerCase() === name.toLowerCase());
    const value = known?.value ?? name;
    if (!known) setCustom((c) => [...c, name]);
    setItems((s) => (s.includes(value) ? s : [...s, value]));
    setDraft("");
  }

  function finish() {
    setError(undefined);
    startTransition(async () => {
      const result = await completeOnboarding({ upiApps: apps, items });
      if (result?.error) setError(result.error);
    });
  }

  return (
    <div className="flex flex-1 flex-col gap-6">
      <Stepper steps={steps} current={step} label="Setup progress" compact />

      {step === 0 ? (
        <section className="flex flex-col gap-4" aria-labelledby="apps-heading">
          <div className="flex flex-col gap-1">
            <h2
              id="apps-heading"
              className="font-heading text-[length:var(--text-2xl)] font-semibold"
            >
              Which UPI apps do you use?
            </h2>
            <p className="text-[var(--text-secondary)]">
              Pick all that apply. You can change this later.
            </p>
          </div>
          <ChipGroup label="UPI apps" options={UPI_APPS} value={apps} onValueChange={setApps} />
        </section>
      ) : (
        <section className="flex flex-col gap-4" aria-labelledby="items-heading">
          <div className="flex flex-col gap-1">
            <h2
              id="items-heading"
              className="font-heading text-[length:var(--text-2xl)] font-semibold"
            >
              What do you usually buy?
            </h2>
            <p className="text-[var(--text-secondary)]">
              These become one-tap chips when you add a payment.
            </p>
          </div>
          <ChipGroup
            label="Usual items"
            options={itemOptions}
            value={items}
            onValueChange={setItems}
          />
          <form onSubmit={addCustom} className="flex items-end gap-2">
            <div className="flex-1">
              <Input
                label="Add your own"
                placeholder="e.g. Pan masala"
                value={draft}
                maxLength={60}
                onChange={(e) => setDraft(e.target.value)}
              />
            </div>
            <Button type="submit" variant="secondary" disabled={!draft.trim()}>
              Add
            </Button>
          </form>
        </section>
      )}

      {error && (
        <Alert tone="danger" title="Not saved">
          {error}
        </Alert>
      )}

      <div className="mt-auto flex gap-3 pb-[env(safe-area-inset-bottom)]">
        {step > 0 && (
          <Button variant="ghost" onClick={() => setStep(0)} disabled={pending}>
            Back
          </Button>
        )}
        {step === 0 ? (
          <Button
            className="flex-1"
            size="lg"
            disabled={apps.length === 0}
            onClick={() => setStep(1)}
          >
            Next
          </Button>
        ) : (
          <Button
            className="flex-1"
            size="lg"
            disabled={items.length === 0}
            loading={pending}
            onClick={finish}
          >
            Start tracking
          </Button>
        )}
      </div>
    </div>
  );
}
