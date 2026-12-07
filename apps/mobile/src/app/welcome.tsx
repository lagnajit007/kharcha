import { useEffect, useRef, useState, type ComponentRef } from "react";
import { BackHandler, Pressable, ScrollView, View, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useLocalSearchParams, type Href } from "expo-router";
import { useDb } from "@/db/provider";
import { setSetting } from "@/db/repo";
import { BETA_FEATURES } from "@/lib/features";
import { BACKUP_COPY, COMMON_COPY } from "@/i18n/strings";
import { useMotion } from "@/theme/motion";
import { ChevronLeft } from "@/components/ui/icons";
import { Button, Text, cn } from "@/components/ui/primitives";
import { OnboardingIllustration } from "@/components/kharcha/onboarding-illustration";

const STEPS = [
  {
    title: "Track what your UPI payments bought",
    body: BETA_FEATURES.smsCapture
      ? "Add payments yourself or turn on optional bank SMS capture later, then tag what each one bought."
      : "Add payments yourself and tag what each one bought.",
  },
  {
    title: "Your data stays on this phone",
    body: BETA_FEATURES.smsCapture
      ? "Everything stays encrypted on this phone. Optional bank SMS capture never leaves your device."
      : "Nothing is read from your phone. You add payments yourself.",
    footnote: BACKUP_COPY.lostPhoneNote,
  },
  {
    title: "Lock Kharcha with PIN or fingerprint",
    body: "Optional protection you can turn on or off anytime in Settings.",
  },
];

/** First run & replayable intro (Spec 02): 3 swipeable screens, top-right Skip, no permissions requested. */
export default function Welcome() {
  const { mutate } = useDb();
  const { replay } = useLocalSearchParams<{ replay?: string }>();
  const isReplay = replay === "1";
  const { width } = useWindowDimensions();
  const pageWidth = Math.max(width - 40, 280);
  const { reduced } = useMotion();
  const pagerRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const [step, setStep] = useState(0);
  const last = step === STEPS.length - 1;

  const goToStep = (next: number) => {
    const clamped = Math.max(0, Math.min(STEPS.length - 1, next));
    setStep(clamped);
    pagerRef.current?.scrollTo({ x: clamped * pageWidth, animated: !reduced });
  };

  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (step > 0) {
        goToStep(step - 1);
        return true;
      }
      if (isReplay && router.canGoBack()) {
        router.back();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  });

  const finish = (dest?: "lock" | "restore") => {
    mutate((db) => setSetting(db, "onboarded", "1"));
    if (isReplay && !dest) {
      if (router.canGoBack()) router.back();
      else router.replace("/");
      return;
    }
    router.replace("/");
    if (dest === "lock") router.push("/lock-setup");
    else if (dest === "restore") router.push("/backup" as Href);
  };

  return (
    <SafeAreaView edges={["top", "bottom"]} className="flex-1 bg-canvas px-5">
      <View className="flex-row items-center justify-between pt-3">
        <View className="h-12 w-12 items-start justify-center">
          {step > 0 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={COMMON_COPY.back}
              hitSlop={6}
              onPress={() => goToStep(step - 1)}
              className="-ml-2 h-12 w-12 items-center justify-center rounded-full active:bg-surface-muted"
            >
              <ChevronLeft size={24} className="text-text" />
            </Pressable>
          ) : null}
        </View>
        <View className="flex-row items-center gap-2" accessibilityLabel={`Step ${step + 1} of ${STEPS.length}`}>
          {STEPS.map((_, i) => (
            <View
              key={i}
              className={cn(
                "h-2 rounded-full",
                i === step ? "w-6 bg-lime" : i < step ? "w-2 bg-lime-soft" : "w-2 bg-surface-muted",
              )}
            />
          ))}
        </View>
        <View className="min-w-12 items-end justify-center">
          <Button size="md" variant="tertiary" onPress={() => finish()}>
            {COMMON_COPY.skip}
          </Button>
        </View>
      </View>

      <ScrollView
        ref={pagerRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(e) => {
          const idx = Math.round(e.nativeEvent.contentOffset.x / pageWidth);
          if (idx >= 0 && idx < STEPS.length) setStep(idx);
        }}
        className="flex-1"
      >
        {STEPS.map((item, idx) => (
          <View key={item.title} style={{ width: pageWidth }} className="flex-1 justify-center px-2 py-5">
            <View className="items-center gap-4">
              <OnboardingIllustration step={idx} />
              <Text variant="title" className="text-center">
                {item.title}
              </Text>
              <Text className="text-center text-text-muted">{item.body}</Text>
              {"footnote" in item && item.footnote ? (
                <Text variant="caption" className="text-center text-text-faint">
                  {item.footnote}
                </Text>
              ) : null}
            </View>
          </View>
        ))}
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
            <Button size="lg" onPress={() => goToStep(step + 1)}>
              Next
            </Button>
            <Button size="md" variant="tertiary" onPress={() => finish("restore")}>
              Restore from backup
            </Button>
          </>
        )}
      </View>
    </SafeAreaView>
  );
}
