/**
 * Small UI primitives in the React Native Reusables style (copy-paste components on NativeWind,
 * variants with class-variance-authority). Colours come only from theme tokens.
 */
import type { ComponentRef, ReactNode, Ref } from "react";
import {
  ActivityIndicator,
  Pressable,
  Text as RNText,
  TextInput,
  View,
  type PressableProps,
  type TextInputProps,
  type TextProps,
  type ViewProps,
} from "react-native";
import { cva, type VariantProps } from "class-variance-authority";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import * as Haptics from "expo-haptics";

export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));

const textVariants = cva("text-foreground", {
  variants: {
    variant: {
      body: "text-base",
      small: "text-sm text-secondary",
      label: "text-sm font-semibold",
      title: "text-2xl font-semibold tracking-tight",
      display: "text-5xl font-semibold tracking-tight",
      heading: "text-base font-semibold",
    },
  },
  defaultVariants: { variant: "body" },
});

export function Text({ className, variant, ...props }: TextProps & VariantProps<typeof textVariants>) {
  return <RNText className={cn(textVariants({ variant }), className)} {...props} />;
}

const buttonVariants = cva("flex-row items-center justify-center gap-2 rounded-control px-4", {
  variants: {
    variant: {
      primary: "bg-accent active:opacity-80",
      secondary: "border border-border bg-surface active:bg-muted",
      ghost: "active:bg-muted",
      danger: "bg-danger active:opacity-80",
    },
    size: { md: "h-11", lg: "h-14" },
  },
  defaultVariants: { variant: "primary", size: "md" },
});

const buttonText = cva("text-base font-semibold", {
  variants: {
    variant: {
      primary: "text-accent-foreground",
      secondary: "text-foreground",
      ghost: "text-accent",
      danger: "text-accent-foreground",
    },
  },
  defaultVariants: { variant: "primary" },
});

export function Button({
  children,
  variant,
  size,
  loading,
  disabled,
  className,
  onPress,
  icon,
  ...props
}: PressableProps &
  VariantProps<typeof buttonVariants> & {
    children?: ReactNode;
    loading?: boolean;
    icon?: ReactNode;
    className?: string;
  }) {
  const off = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      disabled={off}
      onPress={(e) => {
        Haptics.selectionAsync().catch(() => {});
        onPress?.(e);
      }}
      className={cn(buttonVariants({ variant, size }), off && "opacity-50", className)}
      {...props}
    >
      {loading ? <ActivityIndicator /> : icon}
      {typeof children === "string" ? <RNText className={buttonText({ variant })}>{children}</RNText> : children}
    </Pressable>
  );
}

export function Input({
  label,
  error,
  className,
  ref,
  ...props
}: TextInputProps & { label?: string; error?: string; className?: string; ref?: Ref<ComponentRef<typeof TextInput>> }) {
  return (
    <View className="gap-2">
      {label && <Text variant="label">{label}</Text>}
      <TextInput
        ref={ref}
        accessibilityLabel={label ?? props.placeholder}
        placeholderClassName="text-secondary"
        className={cn(
          "h-12 rounded-control border border-border bg-surface px-3 text-base text-foreground",
          error && "border-danger",
          className,
        )}
        {...props}
      />
      {error && <Text className="text-sm text-danger">{error}</Text>}
    </View>
  );
}

export function Chip({
  label,
  selected,
  onPress,
  className,
}: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  className?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      onPress={() => {
        Haptics.selectionAsync().catch(() => {});
        onPress?.();
      }}
      className={cn(
        "min-h-10 justify-center rounded-full border px-4",
        selected ? "border-accent bg-accent-subtle" : "border-border bg-surface",
        className,
      )}
    >
      <RNText className={cn("text-sm font-semibold", selected ? "text-accent" : "text-foreground")}>{label}</RNText>
    </Pressable>
  );
}

export function Card({ className, ...props }: ViewProps) {
  return <View className={cn("rounded-panel border border-border bg-surface p-4", className)} {...props} />;
}

export function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <Card className="gap-2">
      <View className="flex-row items-center justify-between">
        <Text variant="heading">{title}</Text>
        {action}
      </View>
      {children}
    </Card>
  );
}

/** Empty state: icon, title, one line of help, optional action. */
export function Empty({
  icon,
  title,
  body,
  action,
}: {
  icon?: ReactNode;
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <View className="items-center gap-3 px-8 py-12">
      {icon && (
        <View className="h-12 w-12 items-center justify-center rounded-panel border border-border bg-muted">
          {icon}
        </View>
      )}
      <Text variant="heading" className="text-center">
        {title}
      </Text>
      <Text variant="small" className="text-center">
        {body}
      </Text>
      {action}
    </View>
  );
}
