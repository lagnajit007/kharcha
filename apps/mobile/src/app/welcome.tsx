import Animated, { FadeIn } from "react-native-reanimated";
import { MOTION, useMotionEnabled } from "@/components/ui/motion";
import { useState } from "react";
import { ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { useDb } from "@/db/provider";
import { setSetting } from "@/db/repo";
import { Button, Text, cn } from "@/components/ui/primitives";
import { OnboardingIllustration } from "@/components/kharcha/onboarding-illustration";

const STEPS = [
  {
    title: "Track what your UPI payments bought",
    body: "Pay with any UPI app, and tag each bank SMS with a single tap.",
  },
  {
    title: "Your data stays on this phone",
    body: "No sign-ups, no cloud sync, and zero tracking of your spends.",
  },
  {
    title: "Lock Kharcha with PIN or fingerprint",
    body: "Optional protection you can turn on or off anytime in Settings.",
  },
];

/** First run (A1): three screens, no account, no permissions; then Home. */
export default function Welcome() {
  const { mutate } = useDb();
  const [step, setStep] = useState(0);
  const motion = useMotionEnabled();
  const s = STEPS[step]!;
  const last = step === STEPS.length - 1;

  const finish = (dest?: "lock" | "restore") => {
    mutate((db) => setSetting(db, "onboarded", "1"));
    router.replace("/");
    if (dest === "lock") router.push("/lock-setup");
    else if (dest === "restore") router.push("/backup");
  };

  return (
    <SafeAreaView edges={["top", "bottom"]} className="flex-1 bg-canvas px-5">
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityValue={{ min: 1, max: STEPS.length, now: step + 1 }}
        className="flex-row gap-2 pt-4"
        accessibilityLabel={`Step ${step + 1} of ${STEPS.length}`}
      >
        {STEPS.map((_, i) => (
          <View
            key={i}
            className={cn(
              "h-1.5 flex-1 rounded-full",
              i === step ? "bg-lime" : i < step ? "bg-lime-soft" : "bg-surface-muted",
            )}
          />
        ))}
      </View>
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ flexGrow: 1, justifyContent: "center", paddingVertical: 20 }}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View
          key={step}
          entering={motion ? FadeIn.duration(MOTION.stepMs) : undefined}
          className="items-center gap-4 px-1"
        >
          <OnboardingIllustration step={step} />
          <Text accessibilityRole="header" accessibilityLiveRegion="polite" variant="title" className="text-center">
            {s.title}
          </Text>
          <Text className="text-center text-text-muted">{s.body}</Text>
        </Animated.View>
      </ScrollView>
      <View className="gap-3 pb-6">
        {last ? (
          <>
            <Button size="lg" onPress={() => finish("lock")}>
              Set PIN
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
