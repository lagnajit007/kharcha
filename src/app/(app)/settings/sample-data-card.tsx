"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Alert } from "@/components/arc/alert/alert";
import { Button } from "@/components/arc/button/button";
import { Card } from "@/components/arc/card/card";
import { loadSampleData, removeSampleData } from "@/lib/payments/actions";

/**
 * Demo only (removed before launch): fills the account with a realistic month so every screen
 * can be explored, then removes exactly those rows. Real payments are never touched.
 */
export function SampleDataCard({ hasSample }: { hasSample: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ tone: "success" | "danger"; text: string }>();

  function run(kind: "load" | "remove") {
    setMessage(undefined);
    startTransition(async () => {
      const r = kind === "load" ? await loadSampleData() : await removeSampleData();
      if (!r.ok) return setMessage({ tone: "danger", text: r.error });
      setMessage({
        tone: "success",
        text:
          kind === "load"
            ? `Added ${r.count} sample payments. Open Home, Payments, Inbox and Insights to explore.`
            : `Removed ${r.count} sample payments. Your own payments are unchanged.`,
      });
      router.refresh();
    });
  }

  return (
    <div id="sample-data" className="scroll-mt-20">
      <Card
        title="Sample data"
        description={
          hasSample
            ? "A sample month is in your account, marked so it can be removed exactly."
            : "Fill your account with a realistic month of payments to see how every screen works. Remove it any time; your own payments stay."
        }
      >
        <div className="flex flex-col gap-3">
          {message && (
            <Alert
              tone={message.tone}
              title={message.tone === "success" ? "Done" : "Something went wrong"}
            >
              {message.text}
            </Alert>
          )}
          {hasSample ? (
            <Button
              variant="secondary"
              className="w-full"
              loading={pending}
              onClick={() => run("remove")}
            >
              Remove sample data
            </Button>
          ) : (
            <Button className="w-full" loading={pending} onClick={() => run("load")}>
              Load sample data
            </Button>
          )}
        </div>
      </Card>
    </div>
  );
}
