import Animated, { FadeIn, FadeInRight } from "react-native-reanimated";
import { IllustrationView, type IllustrationId } from "@/components/kharcha/illustrations";
import { MOTION, STAGE_MOTION, useMotionDuration } from "@/components/ui/motion";

const ONBOARDING_ILLUSTRATIONS: readonly IllustrationId[] = ["welcomeLedger", "privacyShield", "appLockVault"];

export function OnboardingIllustration({ step, compact }: { step: number; compact: boolean }) {
  const size = compact ? 112 : 192;
  const duration = useMotionDuration(MOTION.stepMs);
  const id = ONBOARDING_ILLUSTRATIONS[step] ?? ONBOARDING_ILLUSTRATIONS[0];
  const entering = duration
    ? step > 0
      ? FadeInRight.duration(duration).easing(STAGE_MOTION.easeOutCubic)
      : FadeIn.duration(duration)
    : undefined;

  return (
    <Animated.View key={step} entering={entering} className="w-full items-center justify-center">
      <IllustrationView id={id} maxWidth={size} maxHeight={size} accessibilityMode="decorative" />
    </Animated.View>
  );
}
