import { useCallback, useEffect, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";
import * as SplashScreen from "expo-splash-screen";
import { KharchaRupeeMark } from "@/components/kharcha/brand-mark";
import { STAGE_MOTION, useMotionEnabled } from "@/components/ui/motion";
import { PreviewTheme, THEME_COLORS } from "@/components/ui/theme";
import { cn } from "@/lib/utils";

export const SPLASH_MARK_SIZE = 78;
export const SPLASH_WORDMARK = "Kharcha";
export const SPLASH_TAGLINE = "What your UPI payments bought";
export const SPLASH_ARM_FALLBACK_MS = 150;
export const SPLASH_REVEAL_MS = 580;
export const SPLASH_EXIT_MS = 200;
export const SPLASH_REDUCED_EXIT_MS = 100;
export const SPLASH_FAILSAFE_MS = 1500;
export const SPLASH_MARK_OFFSET_Y = 44;

export type BrandSplashOverlayProps = {
  dark: boolean;
  startupReady: boolean;
  onDismissed: () => void;
};

/**
 * Full-screen splash reveal matching light (#B6F36A) and dark (#0C110E) mockups with a
 * zero-jump native splash handoff, Reanimated 4 UI-thread reveal, reduced-motion collapse,
 * and a hard 1500 ms failsafe once startup is ready.
 */
export function BrandSplashOverlay({ dark, startupReady, onDismissed }: BrandSplashOverlayProps) {
  const motion = useMotionEnabled();
  const reduced = !motion;
  const palette = THEME_COLORS[dark ? "dark" : "light"];

  const backgroundColor = dark ? palette.canvas : palette.lime;
  const markColor = dark ? palette.lime : palette.onLime;
  const wordmarkColor = dark ? palette.lime : palette.onLime;
  const taglineColor = dark ? palette.textMuted : palette.onLime;

  const [revealArmed, setRevealArmed] = useState(reduced);
  const [revealDone, setRevealDone] = useState(reduced);
  const effectiveRevealArmed = reduced || revealArmed;
  const effectiveRevealDone = reduced || revealDone;
  const exiting = effectiveRevealDone && startupReady;

  const didHideNativeRef = useRef(false);
  const rafIdsRef = useRef<number[]>([]);
  const dismissedRef = useRef(false);
  const onDismissedRef = useRef(onDismissed);

  useEffect(() => {
    onDismissedRef.current = onDismissed;
  }, [onDismissed]);

  useEffect(() => {
    return () => {
      for (const id of rafIdsRef.current) {
        cancelAnimationFrame?.(id);
      }
      rafIdsRef.current = [];
    };
  }, []);

  const finishDismiss = useCallback(() => {
    if (dismissedRef.current) return;
    dismissedRef.current = true;
    onDismissedRef.current();
  }, []);

  const handleLayout = useCallback(() => {
    if (didHideNativeRef.current) return;
    didHideNativeRef.current = true;
    try {
      SplashScreen.setOptions?.({ duration: 0, fade: false });
    } catch {
      // Ignore when native splash module is unavailable.
    }
    const id1 = requestAnimationFrame(() => {
      SplashScreen.hideAsync().catch(() => {});
      const id2 = requestAnimationFrame(() => {
        setRevealArmed(true);
      });
      rafIdsRef.current.push(id2);
    });
    rafIdsRef.current.push(id1);
  }, []);

  const markTranslateY = useSharedValue(reduced ? 0 : SPLASH_MARK_OFFSET_Y);
  const wordmarkOpacity = useSharedValue(reduced ? 1 : 0);
  const wordmarkTranslateY = useSharedValue(reduced ? 0 : 12);
  const taglineOpacity = useSharedValue(reduced ? 1 : 0);
  const taglineTranslateY = useSharedValue(reduced ? 0 : 10);
  const containerOpacity = useSharedValue(1);
  const containerScale = useSharedValue(1);

  useEffect(() => {
    if (effectiveRevealArmed) return;
    const armFallbackTimer = setTimeout(() => {
      setRevealArmed(true);
    }, SPLASH_ARM_FALLBACK_MS);
    return () => clearTimeout(armFallbackTimer);
  }, [effectiveRevealArmed]);

  useEffect(() => {
    if (reduced) {
      markTranslateY.set(0);
      wordmarkOpacity.set(1);
      wordmarkTranslateY.set(0);
      taglineOpacity.set(1);
      taglineTranslateY.set(0);
      return;
    }

    if (!effectiveRevealArmed) return;

    // Beat 1 (0-220 ms): mark glides from exact screen center to lockup position.
    markTranslateY.set(
      withTiming(0, { duration: 220, easing: STAGE_MOTION.easeOutCubic }),
    );

    // Beat 2 (110-350 ms): wordmark reveals.
    wordmarkOpacity.set(
      withDelay(110, withTiming(1, { duration: 240, easing: STAGE_MOTION.easeOutCubic })),
    );
    wordmarkTranslateY.set(
      withDelay(110, withTiming(0, { duration: 240, easing: STAGE_MOTION.easeOutCubic })),
    );

    // Beat 3 (190-430 ms): tagline reveals.
    taglineOpacity.set(
      withDelay(190, withTiming(1, { duration: 240, easing: STAGE_MOTION.easeOutCubic })),
    );
    taglineTranslateY.set(
      withDelay(190, withTiming(0, { duration: 240, easing: STAGE_MOTION.easeOutCubic })),
    );

    const revealTimer = setTimeout(() => {
      setRevealDone(true);
    }, SPLASH_REVEAL_MS);

    return () => clearTimeout(revealTimer);
  }, [
    reduced,
    effectiveRevealArmed,
    markTranslateY,
    wordmarkOpacity,
    wordmarkTranslateY,
    taglineOpacity,
    taglineTranslateY,
  ]);

  useEffect(() => {
    if (!effectiveRevealDone || !startupReady) return;
    const exitDuration = reduced ? SPLASH_REDUCED_EXIT_MS : SPLASH_EXIT_MS;
    containerOpacity.set(
      withTiming(0, { duration: exitDuration, easing: STAGE_MOTION.easeOutCubic }),
    );
    if (!reduced) {
      containerScale.set(
        withTiming(1.02, { duration: exitDuration, easing: STAGE_MOTION.easeOutCubic }),
      );
    }
    const dismissTimer = setTimeout(finishDismiss, exitDuration);
    return () => clearTimeout(dismissTimer);
  }, [effectiveRevealDone, startupReady, reduced, containerOpacity, containerScale, finishDismiss]);

  useEffect(() => {
    if (!startupReady) return;
    const failsafeTimer = setTimeout(finishDismiss, SPLASH_FAILSAFE_MS);
    return () => clearTimeout(failsafeTimer);
  }, [startupReady, finishDismiss]);

  const containerAnimStyle = useAnimatedStyle(() => ({
    opacity: containerOpacity.get(),
    transform: [{ scale: containerScale.get() }],
  }));

  const markAnimStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: markTranslateY.get() }],
  }));

  const wordmarkAnimStyle = useAnimatedStyle(() => ({
    opacity: wordmarkOpacity.get(),
    transform: [{ translateY: wordmarkTranslateY.get() }],
  }));

  const taglineAnimStyle = useAnimatedStyle(() => ({
    opacity: taglineOpacity.get(),
    transform: [{ translateY: taglineTranslateY.get() }],
  }));

  return (
    <PreviewTheme value={dark ? "dark" : "light"}>
      <Animated.View
        testID="brand-splash-overlay"
        onLayout={handleLayout}
        pointerEvents={exiting ? "none" : "auto"}
        importantForAccessibility={exiting ? "no-hide-descendants" : "auto"}
        accessibilityElementsHidden={exiting}
        className={cn("items-center justify-center", dark ? "bg-canvas" : "bg-lime")}
        style={[
          StyleSheet.absoluteFill,
          { zIndex: 2000, elevation: 2000, backgroundColor },
          containerAnimStyle,
        ]}
      >
        <View className="items-center">
          <Animated.View testID="brand-splash-mark" style={markAnimStyle}>
            <KharchaRupeeMark size={SPLASH_MARK_SIZE} color={markColor} />
          </Animated.View>
          <Animated.View testID="brand-splash-wordmark" style={wordmarkAnimStyle}>
            <Text
              className={cn(
                "mt-6 text-center font-sans-bold text-title leading-[34px]",
                dark ? "text-lime" : "text-on-lime",
              )}
              style={{ color: wordmarkColor }}
            >
              {SPLASH_WORDMARK}
            </Text>
          </Animated.View>
          <Animated.View testID="brand-splash-tagline" style={taglineAnimStyle}>
            <Text
              maxFontSizeMultiplier={1.6}
              className={cn(
                "mt-3 px-6 text-center font-sans text-label leading-[18px]",
                dark ? "text-text-muted" : "text-on-lime",
              )}
              style={{ color: taglineColor, opacity: dark ? 1 : 0.8 }}
            >
              {SPLASH_TAGLINE}
            </Text>
          </Animated.View>
        </View>
      </Animated.View>
    </PreviewTheme>
  );
}
