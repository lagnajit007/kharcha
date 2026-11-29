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
    body: "No account, no sign-in, no cloud. Everything is encrypted on this phone. If you lose the phone without a backup, the data is gone — backups arrive in a later update.",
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

  const finish = (setUpLock: boolean) => {
    mutate((db) => setSetting(db, "onboarded", "1"));
    router.replace("/");
    if (setUpLock) router.push("/lock-setup");
  };

  return (
    <SafeAreaView className="flex-1 bg-background px-6">
      <View className="flex-row gap-2 pt-4" accessibilityLabel={`Step ${step + 1} of ${STEPS.length}`}>
        {STEPS.map((_, i) => (
          <View key={i} className={cn("h-1 flex-1 rounded-full", i <= step ? "bg-accent" : "bg-muted")} />
        ))}
      </View>
      <View className="flex-1 justify-center gap-5">
        <View className="h-14 w-14 items-center justify-center rounded-panel bg-accent-subtle">
          <s.Icon size={28} className="text-accent" />
        </View>
        <Text variant="title" className="text-3xl">
          {s.title}
        </Text>
        <Text className="text-lg text-secondary">{s.body}</Text>
      </View>
      <View className="gap-3 pb-6">
        {last ? (
          <>
            <Button size="lg" onPress={() => finish(true)}>
              Set up app lock
            </Button>
            <Button size="lg" variant="ghost" onPress={() => finish(false)}>
              Skip for now
            </Button>
          </>
        ) : (
          <Button size="lg" onPress={() => setStep(step + 1)}>
            Next
          </Button>
        )}
      </View>
    </SafeAreaView>
  );
}
