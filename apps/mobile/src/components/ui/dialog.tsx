import type { ComponentProps, ReactNode } from "react";
import { KeyboardAvoidingView, Platform, StyleSheet, View } from "react-native";
import * as DialogPrimitive from "@rn-primitives/dialog";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { X } from "@/components/ui/icons";
import { MOTION, useMotionDuration } from "@/components/ui/motion";
import { cn } from "@/lib/utils";

/**
 * RNR-powered Dialog adapted to Kharcha's Arc-inspired design tokens.
 * Supports outside-tap dismissal, Android hardware back dismissal, safe-area centering,
 * keyboard avoidance, and reduced-motion fade transitions.
 */
export const Dialog = DialogPrimitive.Root;
export const DialogTrigger = DialogPrimitive.Trigger;
export const DialogPortal = DialogPrimitive.Portal;
export const DialogClose = DialogPrimitive.Close;

export function DialogOverlay({
  className,
  style,
  closeOnPress = true,
  ...props
}: ComponentProps<typeof DialogPrimitive.Overlay>) {
  const fadeMs = useMotionDuration(MOTION.sheetOpenMs);
  const exitMs = useMotionDuration(MOTION.buttonPressMs);
  return (
    <DialogPrimitive.Overlay
      closeOnPress={closeOnPress}
      style={
        typeof style === "function"
          ? (state) => [StyleSheet.absoluteFill, style(state)]
          : [StyleSheet.absoluteFill, style]
      }
      className={cn("bg-black/45", className)}
      {...props}
    >
      <Animated.View
        entering={fadeMs > 0 ? FadeIn.duration(fadeMs) : undefined}
        exiting={exitMs > 0 ? FadeOut.duration(exitMs) : undefined}
        style={StyleSheet.absoluteFill}
      />
    </DialogPrimitive.Overlay>
  );
}

export function DialogContent({
  className,
  portalHost,
  showCloseButton = true,
  children,
  ...props
}: ComponentProps<typeof DialogPrimitive.Content> & {
  portalHost?: string;
  showCloseButton?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const enterMs = useMotionDuration(MOTION.tabSwitchMs);
  const exitMs = useMotionDuration(MOTION.buttonPressMs);

  return (
    <DialogPortal hostName={portalHost}>
      <DialogOverlay />
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "padding"}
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
          <DialogPrimitive.Content
            className={cn(
              "w-full gap-4 rounded-card border border-border bg-surface p-5 shadow-md",
              Platform.OS === "android" && "elevation-6",
              className,
            )}
            {...props}
          >
            {children}
            {showCloseButton && (
              <DialogPrimitive.Close
                accessibilityLabel="Close dialog"
                hitSlop={4}
                className="absolute right-2.5 top-2.5 h-[48px] w-[48px] items-center justify-center rounded-full active:bg-surface-muted"
              >
                <X size={18} className="text-text-muted" />
              </DialogPrimitive.Close>
            )}
          </DialogPrimitive.Content>
        </Animated.View>
      </KeyboardAvoidingView>
    </DialogPortal>
  );
}

export function DialogHeader({ className, children }: { className?: string; children: ReactNode }) {
  return <View className={cn("gap-1.5 pr-10", className)}>{children}</View>;
}

export function DialogFooter({ className, children }: { className?: string; children: ReactNode }) {
  return <View className={cn("flex-row flex-wrap items-center justify-end gap-2 pt-1", className)}>{children}</View>;
}

export function DialogTitle({ className, ...props }: ComponentProps<typeof DialogPrimitive.Title>) {
  return <DialogPrimitive.Title className={cn("font-sans-bold text-heading text-text", className)} {...props} />;
}

export function DialogDescription({ className, ...props }: ComponentProps<typeof DialogPrimitive.Description>) {
  return (
    <DialogPrimitive.Description className={cn("font-sans text-body text-text-muted", className)} {...props} />
  );
}
