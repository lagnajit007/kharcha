import type { ComponentProps, ReactNode } from "react";
import { Platform, StyleSheet, View } from "react-native";
import * as DropdownMenuPrimitive from "@rn-primitives/dropdown-menu";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import { Check, ChevronRight } from "@/components/ui/icons";
import { Text } from "@/components/ui/primitives";
import { MOTION, useMotionDuration } from "@/components/ui/motion";
import { cn } from "@/lib/utils";

/**
 * RNR-powered Dropdown Menu adapted to Kharcha's Arc-inspired design tokens.
 * Enforces >= 48dp targets, safe-area screen-edge collision avoidance, Android Back & outside-tap dismissal,
 * and reduced-motion timings.
 */
export const DropdownMenu = DropdownMenuPrimitive.Root;
export const DropdownMenuTrigger = DropdownMenuPrimitive.Trigger;
export const DropdownMenuGroup = DropdownMenuPrimitive.Group;
export const DropdownMenuPortal = DropdownMenuPrimitive.Portal;
export const DropdownMenuSub = DropdownMenuPrimitive.Sub;
export const DropdownMenuRadioGroup = DropdownMenuPrimitive.RadioGroup;

export function DropdownMenuOverlay({
  className,
  style,
  closeOnPress = true,
  ...props
}: ComponentProps<typeof DropdownMenuPrimitive.Overlay>) {
  return (
    <DropdownMenuPrimitive.Overlay
      closeOnPress={closeOnPress}
      style={
        typeof style === "function"
          ? (state) => [StyleSheet.absoluteFill, style(state)]
          : [StyleSheet.absoluteFill, style]
      }
      className={cn("bg-black/15", className)}
      {...props}
    />
  );
}

export function DropdownMenuContent({
  className,
  sideOffset = 6,
  avoidCollisions = true,
  insets: insetsProp,
  children,
  portalHost,
  ...props
}: ComponentProps<typeof DropdownMenuPrimitive.Content> & {
  portalHost?: string;
  children?: ReactNode;
}) {
  const safeInsets = useSafeAreaInsets();
  const enterMs = useMotionDuration(MOTION.chipSelectMs);
  const exitMs = useMotionDuration(MOTION.buttonPressMs);
  const resolvedInsets = insetsProp ?? {
    top: safeInsets.top + 8,
    bottom: safeInsets.bottom + 8,
    left: 12,
    right: 12,
  };

  return (
    <DropdownMenuPrimitive.Portal hostName={portalHost}>
      <DropdownMenuOverlay />
      <DropdownMenuPrimitive.Content
        sideOffset={sideOffset}
        avoidCollisions={avoidCollisions}
        insets={resolvedInsets}
        {...props}
      >
        <Animated.View
          entering={enterMs > 0 ? FadeIn.duration(enterMs) : undefined}
          exiting={exitMs > 0 ? FadeOut.duration(exitMs) : undefined}
          className={cn(
            "min-w-[224px] max-w-[280px] rounded-card border border-border bg-surface p-1.5 shadow-sm",
            Platform.OS === "android" && "elevation-4",
            className,
          )}
        >
          {children}
        </Animated.View>
      </DropdownMenuPrimitive.Content>
    </DropdownMenuPrimitive.Portal>
  );
}

function renderMenuLabel(children: ReactNode, destructive: boolean) {
  if (typeof children === "string" || typeof children === "number") {
    return (
      <Text variant="body-strong" className={destructive ? "text-sindoor" : "text-text"} numberOfLines={1}>
        {children}
      </Text>
    );
  }
  return children;
}

export function DropdownMenuItem({
  className,
  inset,
  variant = "default",
  disabled,
  onPress,
  icon,
  children,
  ...props
}: ComponentProps<typeof DropdownMenuPrimitive.Item> & {
  inset?: boolean;
  variant?: "default" | "destructive";
  icon?: ReactNode;
  children?: ReactNode;
}) {
  const destructive = variant === "destructive";
  return (
    <DropdownMenuPrimitive.Item
      disabled={disabled}
      onPress={(e) => {
        if (!disabled) Haptics.selectionAsync().catch(() => {});
        onPress?.(e);
      }}
      className={cn(
        "min-h-[48px] flex-row items-center gap-3 rounded-tile px-3 py-2.5",
        destructive ? "active:bg-sindoor-soft" : "active:bg-surface-muted",
        inset && "pl-9",
        disabled && "opacity-45",
        className,
      )}
      {...props}
    >
      {icon}
      <View className="flex-1">{renderMenuLabel(children, destructive)}</View>
    </DropdownMenuPrimitive.Item>
  );
}

export function DropdownMenuCheckboxItem({
  className,
  children,
  checked,
  disabled,
  onCheckedChange,
  ...props
}: ComponentProps<typeof DropdownMenuPrimitive.CheckboxItem> & {
  children?: ReactNode;
}) {
  return (
    <DropdownMenuPrimitive.CheckboxItem
      checked={checked}
      disabled={disabled}
      onCheckedChange={(next) => {
        if (!disabled) Haptics.selectionAsync().catch(() => {});
        onCheckedChange?.(next);
      }}
      className={cn(
        "min-h-[48px] flex-row items-center gap-3 rounded-tile py-2.5 pl-9 pr-3 active:bg-surface-muted",
        disabled && "opacity-45",
        className,
      )}
      {...props}
    >
      <View className="absolute left-3 h-5 w-5 items-center justify-center">
        <DropdownMenuPrimitive.ItemIndicator>
          <Check size={16} strokeWidth={2.25} className="text-neem" />
        </DropdownMenuPrimitive.ItemIndicator>
      </View>
      <View className="flex-1">{renderMenuLabel(children, false)}</View>
    </DropdownMenuPrimitive.CheckboxItem>
  );
}

export function DropdownMenuRadioItem({
  className,
  children,
  disabled,
  ...props
}: ComponentProps<typeof DropdownMenuPrimitive.RadioItem> & {
  children?: ReactNode;
}) {
  return (
    <DropdownMenuPrimitive.RadioItem
      disabled={disabled}
      className={cn(
        "min-h-[48px] flex-row items-center gap-3 rounded-tile py-2.5 pl-9 pr-3 active:bg-surface-muted",
        disabled && "opacity-45",
        className,
      )}
      {...props}
    >
      <View className="absolute left-3 h-5 w-5 items-center justify-center">
        <DropdownMenuPrimitive.ItemIndicator>
          <View className="h-2.5 w-2.5 rounded-full bg-neem" />
        </DropdownMenuPrimitive.ItemIndicator>
      </View>
      <View className="flex-1">{renderMenuLabel(children, false)}</View>
    </DropdownMenuPrimitive.RadioItem>
  );
}

export function DropdownMenuLabel({
  className,
  inset,
  children,
  ...props
}: ComponentProps<typeof DropdownMenuPrimitive.Label> & {
  inset?: boolean;
}) {
  return (
    <DropdownMenuPrimitive.Label
      className={cn("px-3 py-1.5 font-sans-semibold text-caption text-text-muted", inset && "pl-9", className)}
      {...props}
    >
      {children}
    </DropdownMenuPrimitive.Label>
  );
}

export function DropdownMenuSeparator({ className, ...props }: ComponentProps<typeof DropdownMenuPrimitive.Separator>) {
  return <DropdownMenuPrimitive.Separator className={cn("my-1 h-px bg-border", className)} {...props} />;
}

export function DropdownMenuShortcut({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <Text variant="caption" className={cn("ml-auto text-text-faint", className)}>
      {children}
    </Text>
  );
}

export function DropdownMenuSubTrigger({
  className,
  inset,
  children,
  ...props
}: ComponentProps<typeof DropdownMenuPrimitive.SubTrigger> & {
  inset?: boolean;
  children?: ReactNode;
}) {
  const { open } = DropdownMenuPrimitive.useSubContext();
  return (
    <DropdownMenuPrimitive.SubTrigger
      className={cn(
        "min-h-[48px] flex-row items-center gap-2 rounded-tile px-3 py-2.5",
        open ? "bg-surface-muted" : "active:bg-surface-muted",
        inset && "pl-9",
        className,
      )}
      {...props}
    >
      <View className="flex-1">{renderMenuLabel(children, false)}</View>
      <ChevronRight size={16} className="text-text-muted" />
    </DropdownMenuPrimitive.SubTrigger>
  );
}

export function DropdownMenuSubContent({
  className,
  children,
  ...props
}: ComponentProps<typeof DropdownMenuPrimitive.SubContent> & {
  children?: ReactNode;
}) {
  const enterMs = useMotionDuration(MOTION.chipSelectMs);
  return (
    <DropdownMenuPrimitive.SubContent {...props}>
      <Animated.View
        entering={enterMs > 0 ? FadeIn.duration(enterMs) : undefined}
        className={cn("mt-1 rounded-tile border border-border bg-surface-muted/60 p-1", className)}
      >
        {children}
      </Animated.View>
    </DropdownMenuPrimitive.SubContent>
  );
}
