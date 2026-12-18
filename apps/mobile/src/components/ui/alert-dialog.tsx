import type { ComponentProps, ReactNode } from "react";
import { Platform, StyleSheet, View } from "react-native";
import * as AlertDialogPrimitive from "@rn-primitives/alert-dialog";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import { Text } from "@/components/ui/primitives";
import { MOTION, useMotionDuration } from "@/components/ui/motion";
import { cn } from "@/lib/utils";

/**
 * RNR-powered AlertDialog adapted to Kharcha's Arc-inspired design tokens.
 * Blocks accidental outside-tap dismissal on high-consequence confirmations while preserving
 * Android hardware Back dismissal, 48dp action targets, and reduced-motion timings.
 */
export const AlertDialog = AlertDialogPrimitive.Root;
export const AlertDialogTrigger = AlertDialogPrimitive.Trigger;
export const AlertDialogPortal = AlertDialogPrimitive.Portal;

export function AlertDialogOverlay({
  className,
  style,
  ...props
}: ComponentProps<typeof AlertDialogPrimitive.Overlay>) {
  const fadeMs = useMotionDuration(MOTION.sheetOpenMs);
  return (
    <AlertDialogPrimitive.Overlay
      style={[StyleSheet.absoluteFill, style]}
      className={cn("bg-black/50", className)}
      {...props}
    >
      <Animated.View
        entering={fadeMs > 0 ? FadeIn.duration(fadeMs) : undefined}
        style={StyleSheet.absoluteFill}
      />
    </AlertDialogPrimitive.Overlay>
  );
}

export function AlertDialogContent({
  className,
  portalHost,
  children,
  ...props
}: ComponentProps<typeof AlertDialogPrimitive.Content> & {
  portalHost?: string;
}) {
  const insets = useSafeAreaInsets();
  const enterMs = useMotionDuration(MOTION.tabSwitchMs);
  const exitMs = useMotionDuration(MOTION.buttonPressMs);

  return (
    <AlertDialogPortal hostName={portalHost}>
      <AlertDialogOverlay />
      <View
        pointerEvents="box-none"
        style={[
          StyleSheet.absoluteFill,
          { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 },
        ]}
        className="items-center justify-center px-5"
      >
        <Animated.View
          entering={enterMs > 0 ? FadeIn.duration(enterMs) : undefined}
          exiting={exitMs > 0 ? FadeOut.duration(exitMs) : undefined}
          className="w-full max-w-[380px]"
        >
          <AlertDialogPrimitive.Content
            className={cn(
              "w-full gap-4 rounded-card border border-border bg-surface p-5 shadow-md",
              Platform.OS === "android" && "elevation-6",
              className,
            )}
            {...props}
          >
            {children}
          </AlertDialogPrimitive.Content>
        </Animated.View>
      </View>
    </AlertDialogPortal>
  );
}

export function AlertDialogHeader({ className, children }: { className?: string; children: ReactNode }) {
  return <View className={cn("gap-1.5", className)}>{children}</View>;
}

export function AlertDialogFooter({ className, children }: { className?: string; children: ReactNode }) {
  return <View className={cn("flex-row flex-wrap items-center justify-end gap-2 pt-1", className)}>{children}</View>;
}

export function AlertDialogTitle({ className, ...props }: ComponentProps<typeof AlertDialogPrimitive.Title>) {
  return (
    <AlertDialogPrimitive.Title className={cn("font-sans-bold text-heading text-text", className)} {...props} />
  );
}

export function AlertDialogDescription({
  className,
  ...props
}: ComponentProps<typeof AlertDialogPrimitive.Description>) {
  return (
    <AlertDialogPrimitive.Description className={cn("font-sans text-body text-text-muted", className)} {...props} />
  );
}

export function AlertDialogAction({
  className,
  variant = "primary",
  onPress,
  children,
  ...props
}: ComponentProps<typeof AlertDialogPrimitive.Action> & {
  variant?: "primary" | "destructive";
  children?: ReactNode;
}) {
  const destructive = variant === "destructive";
  return (
    <AlertDialogPrimitive.Action
      onPress={(e) => {
        Haptics.impactAsync(
          destructive ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light,
        ).catch(() => {});
        onPress?.(e);
      }}
      className={cn(
        "min-h-[48px] items-center justify-center rounded-control px-5",
        destructive ? "bg-sindoor-filled active:opacity-90" : "bg-lime active:bg-lime-strong",
        className,
      )}
      {...props}
    >
      {typeof children === "string" ? (
        <Text variant="body-strong" className={destructive ? "text-on-hero" : "text-on-lime"}>
          {children}
        </Text>
      ) : (
        children
      )}
    </AlertDialogPrimitive.Action>
  );
}

export function AlertDialogCancel({
  className,
  children,
  ...props
}: ComponentProps<typeof AlertDialogPrimitive.Cancel> & {
  children?: ReactNode;
}) {
  return (
    <AlertDialogPrimitive.Cancel
      className={cn(
        "min-h-[48px] items-center justify-center rounded-control border-[1.5px] border-border bg-surface px-4 active:bg-surface-muted",
        className,
      )}
      {...props}
    >
      {typeof children === "string" ? (
        <Text variant="body-strong" className="text-text">
          {children}
        </Text>
      ) : (
        children
      )}
    </AlertDialogPrimitive.Cancel>
  );
}
