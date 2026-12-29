import { OverviewWash } from "@/components/ui/overview-wash";
import { useEffect, useRef, useState, type ComponentRef } from "react";
import { BackHandler, Pressable, ScrollView, View, useWindowDimensions } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { router, useLocalSearchParams, type Href } from "expo-router";
import { useDb } from "@/db/provider";
import { setSetting } from "@/db/repo";
import { BETA_FEATURES } from "@/lib/features";
import { BACKUP_COPY, COMMON_COPY } from "@/i18n/strings";
import { MOTION, STAGE_MOTION } from "@/components/ui/motion";
import { useMotion } from "@/theme/motion";
import { ChevronLeft } from "@/components/ui/icons";
import { Button, Text, cn } from "@/components/ui/primitives";
import { OnboardingIllustration } from "@/components/kharcha/onboarding-illustration";

const STEPS = [
  {
    title: "Know what your UPI payments actually bought",
    body: BETA_FEATURES.smsCapture
      ? "Add a payment, then tag what you bought. Bank SMS capture is optional."
      : "Add payments yourself and tag what each one bought.",
  },
  {
    title: "Your data stays on this phone",
    body: BETA_FEATURES.smsCapture
      ? "Your payments are encrypted. Bank SMS are read only on this phone, with your permission."
      : "Nothing is read from your phone. You add payments yourself.",
    footnote: BACKUP_COPY.lostPhoneNote,
  },
  {
    title: "Lock Kharcha with PIN or fingerprint",
    body: "Optional protection you can turn on or off anytime in Settings.",
  },
];

function StepDot({ active, completed, reduced }: { active: boolean; completed: boolean; reduced: boolean }) {
  const width = useSharedValue(active ? 24 : 8);
  const opacity = useSharedValue(active ? 1 : completed ? 0.45 : 1);

  useEffect(() => {
    const targetW = active ? 24 : 8;
    const targetOpacity = active ? 1 : completed ? 0.45 : 1;
    if (reduced) {
      width.value = targetW;
      opacity.value = targetOpacity;
      return;
    }
    width.value = withTiming(targetW, { duration: MOTION.stepMs, easing: STAGE_MOTION.easeOutCubic });
    opacity.value = withTiming(targetOpacity, { duration: MOTION.stepMs, easing: STAGE_MOTION.easeOutCubic });
  }, [active, completed, opacity, reduced, width]);

  const animStyle = useAnimatedStyle(() => ({
    width: width.value,
    opacity: opacity.value,
  }));

  return <Animated.View className={cn("h-2 rounded-full", active || completed ? "bg-neem" : "bg-surface-muted")} style={animStyle} />;
}

/** First run & replayable intro (Spec 02): 3 swipeable screens, top-right Skip, no permissions requested. */
export default function Welcome() {
  const { mutate } = useDb();
  const { replay } = useLocalSearchParams<{ replay?: string }>();
  const isReplay = replay === "1";
  const { width, height, fontScale } = useWindowDimensions();
  const compact = fontScale >= 1.5 || height < 650;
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
      <OverviewWash />
      <View className="flex-row items-center justify-between pt-3">
        <View className="h-12 flex-1 items-start justify-center">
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
        <View
          accessible
          accessibilityLiveRegion="polite"
          className="flex-row items-center gap-2"
          accessibilityLabel={`Step ${step + 1} of ${STEPS.length}`}
        >
          {STEPS.map((_, i) => (
            <StepDot key={i} active={i === step} completed={i < step} reduced={Boolean(reduced)} />
          ))}
        </View>
        <View className="flex-1 items-end justify-center">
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
          <ScrollView
            key={item.title}
            style={{ width: pageWidth }}
            nestedScrollEnabled
            showsVerticalScrollIndicator={compact}
            accessibilityElementsHidden={idx !== step}
            importantForAccessibility={idx === step ? "auto" : "no-hide-descendants"}
            contentContainerClassName={cn("grow justify-center px-2", compact ? "py-2" : "py-5")}
          >
            <View className={cn("items-center", compact ? "gap-2" : "gap-4")}>
              <OnboardingIllustration step={idx} compact={compact} />
              <Text variant={compact ? "heading" : "title"} accessibilityRole="header" className="text-center">
                {item.title}
              </Text>
              <Text className="text-center text-text-muted">{item.body}</Text>
              {"footnote" in item && item.footnote ? (
                <Text variant="caption" className="text-center text-text-faint">
                  {item.footnote}
                </Text>
              ) : null}
            </View>
          </ScrollView>
        ))}
      </ScrollView>

      <View className={compact ? "gap-1 pb-2" : "gap-3 pb-6"}>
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
