import { Control } from "./PressableSpring";
/**
 * Shared primitives following DESIGN.md (§3 type, §4 shape, §6 components). Copy-paste components
 * on NativeWind with class-variance-authority. Colours and sizes come only from theme tokens.
 */
import { useEffect, useRef, useState, type ComponentRef, type ReactNode, type Ref } from "react";
import {
  ActivityIndicator,
  Pressable,
  Switch as RNSwitch,
  Text as RNText,
  TextInput,
  View,
  useWindowDimensions,
  type PressableProps,
  type SwitchProps,
  type TextInputProps,
  type TextProps,
  type ViewProps,
} from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import Svg, { Line } from "react-native-svg";
import { STAGE_MOTION, useMotionEnabled } from "./motion";
import { KharchaAnimatedIcon } from "@/components/ui/animated-icon";
import { cva, type VariantProps } from "class-variance-authority";
import * as Haptics from "expo-haptics";
import { cn } from "@/lib/utils";
import { useThemeColors } from "./theme";
import { Calendar, ChevronDown, ChevronRight, X } from "./icons";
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
      title: "font-sans-bold text-title",
      "screen-title": "font-sans-bold text-screen-title",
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
        ? colors.onHero
        : variant === "secondary" || variant === "tertiary"
          ? colors.neem
          : colors.onLime;

  return (
    <Control
      accessibilityRole="button"
      style={{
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
        if (haptic && onPress) Haptics.selectionAsync()?.catch?.(() => {});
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
    </Control>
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
        "min-h-12 flex-row items-center gap-2 rounded-full bg-surface-muted px-4",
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
  icon,
  emoji,
  selected,
  suggested,
  onPress,
  className,
  accessibilityHint,
}: {
  label: string;
  icon?: ReactNode;
  emoji?: string | null;
  selected?: boolean;
  suggested?: boolean;
  onPress?: () => void;
  className?: string;
  accessibilityHint?: string;
}) {

  return (
    <Control
      accessibilityRole={onPress ? "button" : "text"}
      hitSlop={{ top: 4, bottom: 4 }}
      accessibilityState={{ selected: !!selected }}
      accessibilityLabel={`${label}${suggested && !selected ? ", suggested" : ""}`}
      accessibilityHint={accessibilityHint}
      disabled={!onPress}
      onPress={() => {
        Haptics.selectionAsync()?.catch?.(() => {});
        onPress?.();
      }}
      className={cn(
        "my-1 min-h-compact min-w-12 flex-row items-center justify-center gap-1.5 rounded-full border border-transparent px-3",
        !!onPress && "active:opacity-80",
        selected ? "bg-lime" : suggested ? "bg-lime-soft" : "border-border bg-surface",
        className,
      )}
    >
      {icon}
      {emoji ? <RNText className={cn("text-label", selected ? "text-on-lime" : "text-text")}>{emoji}</RNText> : null}
      <RNText
        className={cn("shrink text-center font-sans-semibold text-label", selected ? "text-on-lime" : "text-text")}
      >
        {label}
      </RNText>
    </Control>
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
      <View className="flex-row flex-wrap items-center justify-between gap-2">
        <Text variant="heading" className="shrink">{title}</Text>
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
  const { height: windowHeight, fontScale } = useWindowDimensions();
  const compact = layout === "centered" && (windowHeight < 650 || fontScale > 1.3);
  return (
    <View
      className={cn(
        "items-center",
        compact ? "gap-2 px-5 py-2" : "gap-3 px-8",
        layout === "centered" && "grow justify-center",
        !compact && (layout === "centered" ? "py-8" : "py-12"),
      )}
    >
      {illustration ? (
        <IllustrationView key={illustration} id={illustration} maxHeight={compact ? 120 : undefined} accessibilityMode="decorative" />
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

export function AppSwitch(props: SwitchProps) {
  const colors = useThemeColors();
  return (
    <RNSwitch
      {...props}
      trackColor={{ false: colors.border, true: colors.neem }}
      thumbColor={props.value ? colors.switchThumbOn : colors.textMuted}
      ios_backgroundColor={colors.border}
    />
  );
}

/** 20 dp circular spinner (§3): used only inside buttons, pull-to-refresh, and determinate imports. */
export function Spinner({ size = 20, color }: { size?: number; color?: string }) {
  const colors = useThemeColors();
  return (
    <ActivityIndicator
      size="small"
      color={color ?? colors.textMuted}
      accessibilityLabel="Loading"
      style={{ width: size, height: size }}
    />
  );
}

// ---------------------------------------------------------------------------------------------
// Buttons (§6, §1.4–1.5): pill 52 dp primary; disabled = surface-muted + text-faint; no opacity wash.
// ---------------------------------------------------------------------------------------------


export function TextButton({
  children,
  chevron = false,
  icon,
  disabled,
  className,
  onPress,
  accessibilityLabel,
}: {
  children: string;
  chevron?: boolean;
  icon?: ReactNode;
  disabled?: boolean;
  className?: string;
  onPress?: () => void;
  accessibilityLabel?: string;
}) {

  return (
    <Control
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? children}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      hitSlop={6}
      onPress={() => {
        Haptics.selectionAsync()?.catch?.(() => {});
        onPress?.();
      }}
      className={cn("min-h-12 flex-row items-center justify-center gap-1 px-1 active:opacity-70", className)}
    >
      {icon}
      <RNText className={cn("font-sans-semibold text-label", disabled ? "text-text-faint" : "text-neem")}>
        {children}
      </RNText>
      {chevron ? <ChevronRight size={16} className={disabled ? "text-text-faint" : "text-neem"} /> : null}
    </Control>
  );
}

/** Shared 48 dp circular icon button for navigation, dismiss, reset, and row actions. */
export function IconButton({
  icon,
  children,
  label,
  variant = "ghost",
  outlined = false,
  disabled,
  className,
  onPress,
}: {
  icon?: ReactNode;
  children?: ReactNode;
  label: string;
  variant?: "ghost" | "muted" | "lime-soft" | "outlined";
  outlined?: boolean;
  disabled?: boolean;
  className?: string;
  onPress?: () => void;
}) {
  const effectiveVariant = outlined ? "outlined" : variant;
  const surfaceClass =
    effectiveVariant === "lime-soft"
      ? "bg-lime-soft active:opacity-80"
      : effectiveVariant === "muted"
        ? "bg-surface-muted active:opacity-80"
        : effectiveVariant === "outlined"
          ? "border border-border bg-surface active:bg-surface-muted"
          : "active:bg-surface-muted";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={(e) => {
        e.stopPropagation?.();
        Haptics.selectionAsync()?.catch?.(() => {});
        onPress?.();
      }}
      className={cn(
        "h-12 w-12 shrink-0 items-center justify-center rounded-full",
        disabled && "opacity-45",
        surfaceClass,
        className,
      )}
    >
      {icon ?? children}
    </Pressable>
  );
}

/** Shared 44 dp month selector pill used consistently across Home, Payments, and Items. */
export function MonthPill({
  label,
  tone = "default",
  active = false,
  accessibilityLabel,
  className,
  onPress,
}: {
  label: string;
  tone?: "default" | "on-hero";
  active?: boolean;
  accessibilityLabel?: string;
  className?: string;
  onPress?: () => void;
}) {
  const pillClass =
    tone === "on-hero"
      ? "bg-white/15"
      : active
        ? "bg-lime-soft"
        : "bg-surface-muted";
  const textClass =
    tone === "on-hero"
      ? "text-on-hero"
      : active
        ? "text-neem"
        : "text-text";
  const iconClass =
    tone === "on-hero"
      ? "text-on-hero"
      : active
        ? "text-neem"
        : "text-text-muted";

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? `Choose month, ${label}`}
      hitSlop={4}
      onPress={(e) => {
        e.stopPropagation?.();
        Haptics.selectionAsync()?.catch?.(() => {});
        onPress?.();
      }}
      className={cn(
        "min-h-11 flex-row items-center gap-1.5 rounded-full px-3.5 active:opacity-80",
        pillClass,
        className,
      )}
    >
      <Calendar size={15} className={iconClass} />
      <RNText
        numberOfLines={1}
        maxFontSizeMultiplier={1.2}
        className={cn("font-sans-semibold text-label", textClass)}
      >
        {label}
      </RNText>
      <ChevronDown size={14} className={iconClass} />
    </Pressable>
  );
}

// ---------------------------------------------------------------------------------------------
// Inputs (§6): surface-muted fill, radius 14, no border until focused (then 1.5 px neem).
// ---------------------------------------------------------------------------------------------


export function DashedDivider({ className }: { className?: string }) {
  const [width, setWidth] = useState(0);
  const colors = useThemeColors();
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      className={cn("h-px w-full overflow-hidden", className)}
    >
      {width > 0 ? (
        <Svg width={width} height={1}>
          <Line
            x1="0"
            y1="0.5"
            x2={width}
            y2="0.5"
            stroke={colors.border}
            strokeWidth={1}
            strokeDasharray="4,4"
          />
        </Svg>
      ) : null}
    </View>
  );
}

/** Pill segmented control (UI_LANGUAGE.md §5.5): single track with equal widths and 200% font support. */
export type SegmentOption<T extends string | undefined> =
  | { value: T; label: string; badgeCount?: number; weight?: number }
  | { id: T; label: string; badgeCount?: number; weight?: number };

export function SegmentedControl<T extends string | undefined>({
  options,
  value,
  onChange,
  className,
}: {
  options: readonly SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
}) {
  const { width, fontScale } = useWindowDimensions();
  const motion = useMotionEnabled();
  const wrap = options.length > 2 && width - 40 < options.length * 80 * fontScale;
  const [layouts, setLayouts] = useState<Record<number, { x: number; width: number }>>({});
  const activeIdx = options.findIndex((opt) => ("value" in opt ? opt.value : opt.id) === value);
  const activeLayout = !wrap && activeIdx >= 0 ? layouts[activeIdx] : undefined;
  const thumbX = useSharedValue(activeLayout?.x ?? 0);
  const thumbW = useSharedValue(activeLayout?.width ?? 0);
  const initializedRef = useRef(false);

  useEffect(() => {
    if (!activeLayout) return;
    if (!initializedRef.current || !motion) {
      thumbX.value = activeLayout.x;
      thumbW.value = activeLayout.width;
      initializedRef.current = true;
      return;
    }
    thumbX.value = withSpring(activeLayout.x, STAGE_MOTION.crispSpring);
    thumbW.value = withSpring(activeLayout.width, STAGE_MOTION.crispSpring);
  }, [activeLayout, motion, thumbW, thumbX]);

  const thumbStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: thumbX.value }],
    width: thumbW.value,
  }));

  return (
    <View
      accessibilityRole="tablist"
      className={cn("relative flex-row items-center bg-surface-muted p-1", wrap ? "flex-wrap rounded-card" : "rounded-full", className)}
    >
      {activeLayout ? (
        <Animated.View
          pointerEvents="none"
          className="absolute bottom-1 top-1 rounded-full border border-border bg-surface"
          style={[{ left: 0 }, thumbStyle]}
        />
      ) : null}
      {options.map((opt, idx) => {
        const optionValue = ("value" in opt ? opt.value : opt.id) as T;
        const active = optionValue === value;
        return (
          <Pressable
            key={opt.label}
            hitSlop={{ top: 2, bottom: 2 }}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={
              opt.badgeCount && opt.badgeCount > 0 ? `${opt.label}, ${opt.badgeCount}` : opt.label
            }
            style={!wrap && opt.weight ? { flex: opt.weight } : undefined}
            onLayout={(e) => {
              const { x, width: tabWidth } = e.nativeEvent.layout;
              setLayouts((prev) => {
                const existing = prev[idx];
                if (existing && existing.x === x && existing.width === tabWidth) return prev;
                return { ...prev, [idx]: { x, width: tabWidth } };
              });
            }}
            onPress={() => {
              if (active) return;
              Haptics.selectionAsync()?.catch?.(() => {});
              onChange(optionValue);
            }}
            className={cn(
              "my-0.5 min-h-11 flex-row items-center justify-center gap-1 rounded-full px-1",
              wrap ? "w-1/2" : opt.weight ? undefined : "flex-1",
              active && !activeLayout ? "border border-border bg-surface" : "border border-transparent",
            )}
          >
            <RNText
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={Math.min(1, 12 / (14 * fontScale))}
              className={cn("text-label", active ? "font-sans-bold text-neem" : "font-sans-semibold text-text-muted")}
            >
              {opt.label}
            </RNText>
            {opt.badgeCount && opt.badgeCount > 0 ? (
              <View className="min-w-[20px] items-center justify-center rounded-full bg-haldi px-1.5 py-0.5">
                <RNText className="font-sans-bold text-caption text-on-lime">{opt.badgeCount}</RNText>
              </View>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

/** Shared accessible quantity stepper for tagging and itemized receipt lines. */
export function QuantityStepper({
  label,
  value,
  max,
  onChange,
}: {
  label: string;
  value: number;
  max?: number;
  onChange: (delta: -1 | 1) => void;
}) {
  return (
    <View className="flex-row items-center rounded-full bg-surface-muted">
      <IconButton label={`Decrease quantity for ${label}`} disabled={value <= 1} onPress={() => onChange(-1)}>
        <Text variant="heading">−</Text>
      </IconButton>
      <Text
        accessibilityLiveRegion="polite"
        accessibilityLabel={`${label}, quantity ${value}`}
        variant="label"
        className="min-w-6 text-center"
        style={{ fontVariant: ["tabular-nums"] }}
      >
        {value}
      </Text>
      <IconButton
        label={`Increase quantity for ${label}`}
        disabled={max !== undefined && value >= max}
        onPress={() => onChange(1)}
      >
        <Text variant="heading">+</Text>
      </IconButton>
    </View>
  );
}
