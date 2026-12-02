import { useState } from "react";
import { View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { useDb } from "@/db/provider";
import { setSetting } from "@/db/repo";
import { Button, Text, cn } from "@/components/ui/primitives";
import { Lock, ShieldCheck, Wallet } from "@/components/ui/icons";

const STEPS = [
  {
    Icon: Wallet,
    title: "See what you actually bought",
    body: "Kharcha turns “₹20 to Umbika Shahu” into “Chai × 1”, so you can see your habits by item, not just by shop.",
  },
  {
    Icon: ShieldCheck,
    title: "Your data stays on this phone",
    body: "No account, no sign-in, no cloud. Everything is encrypted on this phone. Save an encrypted backup anytime, or restore an earlier one.",
  },
  {
    Icon: Lock,
    title: "Lock Kharcha?",
    body: "Ask for your PIN or fingerprint when you open Kharcha, and hide amounts from the recent-apps screen. You can change this any time in Settings.",
  },
];

/** First run (A1): three screens, no account, no permissions; then Home. */
export default function Welcome() {
  const { mutate } = useDb();
  const [step, setStep] = useState(0);
  const s = STEPS[step];
  const last = step === STEPS.length - 1;

  const finish = (dest?: "lock" | "restore") => {
    mutate((db) => setSetting(db, "onboarded", "1"));
    router.replace("/");
    if (dest === "lock") router.push("/lock-setup");
    else if (dest === "restore") router.push("/backup");
  };

  return (
    <SafeAreaView edges={["top", "bottom"]} className="flex-1 bg-canvas px-5">
      <View className="flex-row gap-2 pt-4" accessibilityLabel={`Step ${step + 1} of ${STEPS.length}`}>
        {STEPS.map((_, i) => (
          <View key={i} className={cn("h-1 flex-1 rounded-full", i <= step ? "bg-lime" : "bg-surface-muted")} />
        ))}
      </View>
      <View className="flex-1 justify-center gap-5">
        <View className="h-14 w-14 items-center justify-center rounded-card bg-lime-soft">
          <s.Icon size={28} className="text-neem" />
        </View>
        <Text variant="title">{s.title}</Text>
        <Text className="text-text-muted">{s.body}</Text>
      </View>
      <View className="gap-3 pb-6">
        {last ? (
          <>
            <Button size="lg" onPress={() => finish("lock")}>
              Set up app lock
            </Button>
            <Button size="lg" variant="secondary" onPress={() => finish()}>
              Skip for now
            </Button>
            <Button size="md" variant="tertiary" onPress={() => finish("restore")}>
              Restore from backup
            </Button>
          </>
        ) : (
          <>
            <Button size="lg" onPress={() => setStep(step + 1)}>
              Next
            </Button>
            {step === 1 && (
              <Button size="md" variant="tertiary" onPress={() => finish("restore")}>
                Restore from backup
              </Button>
            )}
          </>
        )}
      </View>
    </SafeAreaView>
  );
}
