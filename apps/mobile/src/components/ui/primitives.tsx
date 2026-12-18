import { MOTION, useMotionEnabled } from "./motion";
import { KharchaAnimatedIcon } from "@/components/ui/animated-icon";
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
  useWindowDimensions,
  type PressableProps,
  type TextInputProps,
  type TextProps,
  type ViewProps,
} from "react-native";
import { cva, type VariantProps } from "class-variance-authority";
import * as Haptics from "expo-haptics";
import { cn } from "@/lib/utils";
import { useThemeColors } from "./theme";
import { X } from "./icons";
import { IllustrationView, type IllustrationId } from "@/components/kharcha/illustrations";

export { cn };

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
  return <RNText className={cn(textVariants({ variant }), "tabular-nums", className)} {...props} />;
}

// ---------------------------------------------------------------------------------------------
// Buttons (§6): pill, 52 dp primary. One primary per screen.
// ---------------------------------------------------------------------------------------------

const buttonVariants = cva("flex-row items-center justify-center gap-2 rounded-full px-5", {
  variants: {
    variant: {
      primary: "bg-lime active:bg-lime-strong",
      secondary: "border-[1.5px] border-neem active:bg-surface-muted",
      tertiary: "px-2 active:opacity-70",
      destructive: "px-2 active:opacity-70",
      "destructive-filled": "bg-sindoor-filled active:opacity-90",
    },
    size: { md: "my-1 min-h-compact min-w-12", lg: "min-h-button" },
  },
  defaultVariants: { variant: "primary", size: "lg" },
});

const buttonText = cva("shrink text-center font-sans-semibold text-body", {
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

export function FieldMessage({ children, error = false }: { children: ReactNode; error?: boolean }) {
  return (
    <Text
      accessibilityRole={error ? "alert" : undefined}
      accessibilityLiveRegion="polite"
      className={error ? "text-label text-sindoor" : "text-label text-text-muted"}
    >
      {children}
    </Text>
  );
}

function isTextualChildren(children: ReactNode): boolean {
  if (typeof children === "string" || typeof children === "number") return true;
  if (!Array.isArray(children) || children.length === 0) return false;
  return children.every((c) => typeof c === "string" || typeof c === "number");
}

export function Button({
  children,
  variant,
  size,
  loading,
  disabled,
  className,
  onPress,
  icon,
  haptic = true,
  onPressIn,
  onPressOut,
  ...props
}: PressableProps &
  VariantProps<typeof buttonVariants> & {
    children?: ReactNode;
    loading?: boolean;
    icon?: ReactNode;
    haptic?: boolean;
    className?: string;
  }) {
  const motion = useMotionEnabled();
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
      style={{
        transitionProperty: "transform",
        transitionDuration: motion ? MOTION.buttonPressMs : 0,
        transform: [{ scale: pressed && motion ? 0.98 : 1 }],
      }}
      hitSlop={size === "md" ? { top: 4, bottom: 4 } : undefined}
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      disabled={off}
      onPressIn={(event) => {
        setPressed(true);
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        setPressed(false);
        onPressOut?.(event);
      }}
      onPress={(e) => {
        if (haptic && onPress) Haptics.selectionAsync().catch(() => {});
        onPress?.(e);
      }}
      className={cn(buttonVariants({ variant, size }), off && "opacity-50", className)}
      {...props}
    >
      {loading ? <ActivityIndicator size="small" color={spinnerColor} /> : icon}
      {isTextualChildren(children) ? (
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
// Inputs (§6): surface-muted fill, radius 16, no border until focused (then 1.5 px neem).
// ---------------------------------------------------------------------------------------------

export function fieldBorder(focused: boolean, error = false) {
  return cn("border-[1.5px]", error ? "border-sindoor" : focused ? "border-neem" : "border-transparent");
}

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
        className={cn(inputClass, fieldBorder(focused, !!error), className)}
        {...props}
      />
      {error && <FieldMessage error>{error}</FieldMessage>}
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
        "min-h-12 flex-row items-center gap-2 rounded-input bg-surface-muted px-3",
        fieldBorder(focused),
        className,
      )}
    >
      <KharchaAnimatedIcon name="Search" size={20} active={focused} color={colors.textMuted} />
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
  const motion = useMotionEnabled();
  return (
    <Pressable
      style={{ transitionProperty: "backgroundColor", transitionDuration: motion ? MOTION.chipSelectMs : 0 }}
      accessibilityRole={onPress ? "button" : "text"}
      hitSlop={{ top: 4, bottom: 4 }}
      accessibilityState={{ selected: !!selected }}
      accessibilityLabel={`${label}${suggested && !selected ? ", suggested" : ""}`}
      accessibilityHint={accessibilityHint}
      disabled={!onPress}
      onPress={() => {
        Haptics.selectionAsync().catch(() => {});
        onPress?.();
      }}
      className={cn(
        "my-1 min-h-compact min-w-12 flex-row items-center justify-center gap-2 rounded-full border border-transparent px-3",
        !!onPress && "active:opacity-80",
        selected ? "bg-lime" : suggested ? "bg-lime-soft" : "border-border bg-surface",
        className,
      )}
    >
      {emoji ? <RNText className={cn("text-label", selected ? "text-on-lime" : "text-text")}>{emoji}</RNText> : null}
      <RNText
        className={cn("shrink text-center font-sans-semibold text-label", selected ? "text-on-lime" : "text-text")}
      >
        {label}
      </RNText>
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
  illustration,
  title,
  body,
  action,
  layout = "compact",
}: {
  icon?: ReactNode;
  illustration?: IllustrationId;
  title: string;
  body: string;
  action?: ReactNode;
  layout?: "compact" | "centered";
}) {
  const { height: windowHeight } = useWindowDimensions();
  const compact = layout === "centered" && windowHeight < 650;
  return (
    <View
      className={cn(
        "items-center",
        compact ? "gap-2 px-5 py-2" : "gap-3 px-8",
        layout === "centered" && "flex-1 justify-center",
        !compact && (layout === "centered" ? "py-8" : "py-12"),
      )}
    >
      {illustration ? (
        <IllustrationView id={illustration} />
      ) : (
        icon && <View className="h-12 w-12 items-center justify-center rounded-tile bg-surface-muted">{icon}</View>
      )}
      <Text variant="heading" className="text-center">
        {title}
      </Text>
      <Text className="text-center text-text-muted">{body}</Text>
      {action}
    </View>
  );
}
