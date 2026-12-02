/**
 * Shared primitives following DESIGN.md (§3 type, §4 shape, §6 components). Copy-paste components
 * on NativeWind with class-variance-authority. Colours and sizes come only from theme tokens.
 */
import { useState, type ComponentRef, type ReactNode, type Ref } from "react";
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
import { extendTailwindMerge } from "tailwind-merge";
import * as Haptics from "expo-haptics";
import { useThemeColors } from "./theme";
import { Search, X } from "./icons";

// tailwind-merge must know DESIGN.md's size names, or it treats `text-heading` and `text-text` as two
// colours and drops one of them.
const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      "font-size": [{ text: ["hero", "title", "heading", "card-title", "body", "label", "caption"] }],
      "font-family": [{ font: ["sans", "sans-semibold", "sans-bold", "sans-heavy"] }],
    },
  },
});

export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));

// ---------------------------------------------------------------------------------------------
// Text (§3): hero 44/800 · title 28/800 · heading 20/700 · card-title 17/600 · body 16/500 ·
// label 14/600 · caption 12/500. Amounts use <Money> for tabular numbers.
// ---------------------------------------------------------------------------------------------

const textVariants = cva("font-sans text-body text-text", {
  variants: {
    variant: {
      hero: "font-sans-heavy text-hero",
      title: "font-sans-heavy text-title",
      heading: "font-sans-bold text-heading",
      "card-title": "font-sans-semibold text-card-title",
      "body-strong": "font-sans-semibold text-body",
      body: "font-sans text-body",
      label: "font-sans-semibold text-label",
      caption: "font-sans text-caption text-text-muted",
    },
  },
  defaultVariants: { variant: "body" },
});

export type TextVariant = NonNullable<VariantProps<typeof textVariants>["variant"]>;

export function Text({ className, variant, ...props }: TextProps & VariantProps<typeof textVariants>) {
  return <RNText className={cn(textVariants({ variant }), className)} {...props} />;
}

// ---------------------------------------------------------------------------------------------
// Buttons (§6): pill, 52 dp primary. One primary per screen.
// ---------------------------------------------------------------------------------------------

const buttonVariants = cva("flex-row items-center justify-center gap-2 rounded-control px-5", {
  variants: {
    variant: {
      primary: "bg-lime active:scale-[0.98] active:bg-lime-strong",
      secondary: "border-[1.5px] border-neem active:bg-surface-muted",
      tertiary: "px-2 active:opacity-70",
      destructive: "px-2 active:opacity-70",
      "destructive-filled": "bg-sindoor active:opacity-90",
    },
    size: { md: "min-h-12", lg: "min-h-[52px]" },
  },
  defaultVariants: { variant: "primary", size: "lg" },
});

const buttonText = cva("font-sans-semibold text-body", {
  variants: {
    variant: {
      primary: "text-on-lime",
      secondary: "text-neem",
      tertiary: "text-neem",
      destructive: "text-sindoor",
      "destructive-filled": "text-on-hero",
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
  const [pressed, setPressed] = useState(false);
  const colors = useThemeColors();
  const spinnerColor =
    variant === "destructive"
      ? colors.sindoor
      : variant === "destructive-filled"
        ? "#FFFFFF"
        : variant === "secondary" || variant === "tertiary"
          ? colors.neem
          : colors.onLime;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      disabled={off}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      onPress={(e) => {
        Haptics.selectionAsync().catch(() => {});
        onPress?.(e);
      }}
      className={cn(buttonVariants({ variant, size }), off && "opacity-50", className)}
      {...props}
    >
      {loading ? <ActivityIndicator size="small" color={spinnerColor} /> : icon}
      {typeof children === "string" ? (
        <RNText className={cn(buttonText({ variant }), pressed && variant === "tertiary" && "underline")}>
          {children}
        </RNText>
      ) : (
        children
      )}
    </Pressable>
  );
}

// ---------------------------------------------------------------------------------------------
// Inputs (§6): surface-muted fill, radius 14, no border until focused (then 1.5 px neem).
// ---------------------------------------------------------------------------------------------

export const inputClass = "min-h-12 rounded-input bg-surface-muted px-4 font-sans text-body text-text";

export function Input({
  label,
  error,
  className,
  ref,
  onFocus,
  onBlur,
  ...props
}: TextInputProps & { label?: string; error?: string; className?: string; ref?: Ref<ComponentRef<typeof TextInput>> }) {
  const [focused, setFocused] = useState(false);
  const colors = useThemeColors();
  return (
    <View className="gap-2">
      {label && <Text variant="label">{label}</Text>}
      <TextInput
        ref={ref}
        accessibilityLabel={label ?? props.placeholder}
        placeholderTextColor={colors.textFaint}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        className={cn(
          inputClass,
          "border-[1.5px] border-transparent",
          focused && "border-neem",
          error && "border-sindoor",
          className,
        )}
        {...props}
      />
      {error && <Text className="text-label text-sindoor">{error}</Text>}
    </View>
  );
}

export function SearchField({
  value,
  onChangeText,
  placeholder = "Search",
  accessibilityLabel = placeholder,
  className,
}: {
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  accessibilityLabel?: string;
  className?: string;
}) {
  const [focused, setFocused] = useState(false);
  const colors = useThemeColors();
  return (
    <View
      className={cn(
        "min-h-12 flex-row items-center gap-2 rounded-input border-[1.5px] bg-surface-muted px-3",
        focused ? "border-neem" : "border-transparent",
        className,
      )}
    >
      <Search size={18} className="text-text-muted" />
      <TextInput
        accessibilityLabel={accessibilityLabel}
        placeholder={placeholder}
        placeholderTextColor={colors.textFaint}
        value={value}
        onChangeText={onChangeText}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        className="flex-1 font-sans text-body text-text"
        returnKeyType="search"
      />
      {value.length > 0 && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Clear search"
          hitSlop={10}
          onPress={() => onChangeText("")}
          className="h-8 w-8 items-center justify-center rounded-full active:bg-border"
        >
          <X size={16} className="text-text-muted" />
        </Pressable>
      )}
    </View>
  );
}

// ---------------------------------------------------------------------------------------------
// Item chips (§5.3): selected = lime + neem text; suggested = lime-soft; otherwise surface-muted.
// Always a word, optionally an emoji (UX §4: never an icon alone).
// ---------------------------------------------------------------------------------------------

export function Chip({
  label,
  emoji,
  selected,
  suggested,
  onPress,
  className,
  accessibilityHint,
}: {
  label: string;
  emoji?: string | null;
  selected?: boolean;
  suggested?: boolean;
  onPress?: () => void;
  className?: string;
  accessibilityHint?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      accessibilityLabel={`${label}${suggested && !selected ? ", suggested" : ""}`}
      accessibilityHint={accessibilityHint}
      hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}
      onPress={() => {
        Haptics.selectionAsync().catch(() => {});
        onPress?.();
      }}
      className={cn(
        "min-h-10 flex-row items-center justify-center gap-2 rounded-full px-4 active:opacity-85",
        selected ? "bg-lime" : suggested ? "bg-lime-soft" : "bg-surface-muted",
        className,
      )}
    >
      {emoji ? <RNText className={cn("text-label", selected ? "text-on-lime" : "text-text")}>{emoji}</RNText> : null}
      <RNText className={cn("font-sans-semibold text-label", selected ? "text-on-lime" : "text-text")}>{label}</RNText>
    </Pressable>
  );
}

/** Same item chip under its DESIGN.md name. */
export const ItemChip = Chip;

// ---------------------------------------------------------------------------------------------
// Cards and sections (§4): flat surface + 1 px border, radius 20, no shadow.
// ---------------------------------------------------------------------------------------------

export function Card({ className, ...props }: ViewProps) {
  return <View className={cn("rounded-card border border-border bg-surface p-4", className)} {...props} />;
}

export function Divider({ className }: { className?: string }) {
  return <View className={cn("h-px bg-border", className)} />;
}

export function ListGroup({ className, ...props }: ViewProps) {
  return <View className={cn("overflow-hidden rounded-card border border-border bg-surface", className)} {...props} />;
}

export function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <Card className="gap-3">
      <View className="flex-row items-center justify-between">
        <Text variant="heading">{title}</Text>
        {action}
      </View>
      {children}
    </Card>
  );
}

/** Empty state (§6): one heading line, one body line in text-muted, one action. */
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
      {icon && <View className="h-12 w-12 items-center justify-center rounded-tile bg-surface-muted">{icon}</View>}
      <Text variant="heading" className="text-center">
        {title}
      </Text>
      <Text className="text-center text-text-muted">{body}</Text>
      {action}
    </View>
  );
}
