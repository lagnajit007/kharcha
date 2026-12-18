import { useState, type ComponentRef, type Ref } from "react";
import { TextInput, View } from "react-native";
import { BottomSheetTextInput } from "@gorhom/bottom-sheet";
import { cn, Text } from "@/components/ui/primitives";
import { useThemeColors } from "@/components/ui/theme";
import { parseRupees } from "@/lib/money";

type Props = {
  ref?: Ref<ComponentRef<typeof TextInput>>;
  value: string;
  onChangeText: (raw: string) => void;
  onNext?: () => void;
  inSheet?: boolean;
};

// Keep the exact native editing string, including a trailing decimal point and selection.
export function AmountInput({ ref, value, onChangeText, onNext, inSheet = false }: Props) {
  const [focused, setFocused] = useState(false);
  const colors = useThemeColors();
  const invalid = !!value.trim() && !parseRupees(value);
  const Field = inSheet ? BottomSheetTextInput : TextInput;
  return (
    <View
      className={cn(
        "gap-1 rounded-card border-[1.5px] bg-surface-muted px-4 py-3",
        invalid ? "border-sindoor" : focused ? "border-neem" : "border-transparent",
      )}
    >
      <Text variant="label" className={invalid ? "text-sindoor" : "text-text-muted"}>
        Amount
      </Text>
      <View className="flex-row items-center gap-2">
        <Text variant="title" className="text-neem">
          ₹
        </Text>
        <Field
          ref={ref as never}
          accessibilityLabel="Amount"
          returnKeyType={onNext ? "next" : "done"}
          submitBehavior={onNext ? "submit" : "blurAndSubmit"}
          onSubmitEditing={onNext}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          keyboardType="decimal-pad"
          inputMode="decimal"
          value={value}
          onChangeText={onChangeText}
          selectionColor={colors.neem}
          placeholder="0"
          placeholderTextColor={colors.textFaint}
          style={{ fontVariant: ["tabular-nums"] }}
          className="min-h-16 flex-1 py-0 font-sans-heavy text-hero text-text"
        />
      </View>
    </View>
  );
}
