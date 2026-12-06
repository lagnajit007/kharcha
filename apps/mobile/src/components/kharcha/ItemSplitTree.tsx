import { Pressable, TextInput, View } from "react-native";
import { BottomSheetTextInput } from "@gorhom/bottom-sheet";
import { Check } from "@/components/ui/icons";
import { Money } from "@/components/ui/money";
import { Text, cn, inputClass } from "@/components/ui/primitives";
import { useThemeColors } from "@/components/ui/theme";
import { formatINR } from "@/lib/money";
import { sanitizeDecimalInput, type SplitState } from "@/lib/split";

export type ItemTreeRow = {
  key: string;
  label: string;
  qty: number;
  amountText?: string;
  amountPaise?: number;
};

/**
 * Spec 04 Linear-style vertical 1px tree for item splits (editable or read-only).
 * Parent row at top -> 16dp indented plain child rows under a 1px vertical trunk -> no per-child card borders.
 */
export function ItemSplitTree({
  shopLabel,
  totalPaise,
  rows,
  editable = false,
  status,
  useBottomSheetInputs = false,
  onChangeAmount,
  onSwapItem,
  onChangeQty,
  onSplitEqually,
  onFillRemainder,
  onAddItem,
}: {
  shopLabel: string;
  totalPaise: number;
  rows: ItemTreeRow[];
  editable?: boolean;
  status?: SplitState | null;
  useBottomSheetInputs?: boolean;
  onChangeAmount?: (key: string, next: string) => void;
  onSwapItem?: (key: string) => void;
  onChangeQty?: (key: string, delta: number) => void;
  onSplitEqually?: () => void;
  onFillRemainder?: () => void;
  onAddItem?: () => void;
}) {
  const colors = useThemeColors();
  const InputComp = useBottomSheetInputs ? BottomSheetTextInput : TextInput;

  return (
    <View className="gap-2">
      <View className="flex-row items-center justify-between py-1">
        <Text variant="card-title" numberOfLines={1} className="flex-1 pr-3">
          {shopLabel || "Payment"}
        </Text>
        <Money paise={totalPaise} size="row" />
      </View>

      <View className="ml-2 gap-2.5 border-l border-border pl-4">
        {rows.map((row) => (
          <View key={row.key} className="min-h-11 flex-row items-center justify-between gap-2">
            <View className="min-w-0 flex-1 flex-row items-center gap-2">
              {editable && onSwapItem ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Change item ${row.label}`}
                  onPress={() => onSwapItem(row.key)}
                  className="min-h-10 flex-1 justify-center py-1 active:opacity-75"
                >
                  <Text variant="body" className="text-text" numberOfLines={1}>
                    {row.label}
                  </Text>
                </Pressable>
              ) : (
                <Text variant="body" className="flex-1 text-text" numberOfLines={1}>
                  {row.label}
                  {row.qty > 1 ? ` ×${row.qty}` : ""}
                </Text>
              )}
              {editable && onChangeQty ? (
                <View className="flex-row items-center gap-1">
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Decrease quantity for ${row.label}`}
                    hitSlop={6}
                    onPress={() => onChangeQty(row.key, -1)}
                    className="h-8 w-8 items-center justify-center rounded-full bg-surface-muted active:opacity-80"
                  >
                    <Text variant="label">−</Text>
                  </Pressable>
                  <Text variant="label" className="w-5 text-center" style={{ fontVariant: ["tabular-nums"] }}>
                    {row.qty}
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Increase quantity for ${row.label}`}
                    hitSlop={6}
                    onPress={() => onChangeQty(row.key, 1)}
                    className="h-8 w-8 items-center justify-center rounded-full bg-surface-muted active:opacity-80"
                  >
                    <Text variant="label">+</Text>
                  </Pressable>
                </View>
              ) : null}
            </View>

            {editable && onChangeAmount ? (
              <InputComp
                accessibilityLabel={`Amount for ${row.label}`}
                keyboardType="decimal-pad"
                inputMode="decimal"
                value={row.amountText ?? ""}
                placeholder="0"
                placeholderTextColor={colors.textFaint}
                onChangeText={(t) => onChangeAmount(row.key, sanitizeDecimalInput(t))}
                style={{ fontVariant: ["tabular-nums"] }}
                className={cn(inputClass, "min-h-11 w-28 text-right")}
              />
            ) : (
              <Money paise={row.amountPaise ?? 0} />
            )}
          </View>
        ))}

        {editable && onAddItem ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Add item to split"
            onPress={onAddItem}
            className="min-h-11 justify-center py-1 active:opacity-75"
          >
            <Text variant="label" className="text-neem">
              + Add item
            </Text>
          </Pressable>
        ) : null}
      </View>

      {editable ? (
        <View className="gap-2 pt-1">
          <View className="flex-row flex-wrap items-center justify-between gap-3">
            <View className="flex-row items-center gap-4">
              {onSplitEqually ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Split equally"
                  onPress={onSplitEqually}
                  className="min-h-10 justify-center active:opacity-75"
                >
                  <Text variant="label" className="text-neem">
                    Split equally
                  </Text>
                </Pressable>
              ) : null}
              {onFillRemainder ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Fill last with remainder"
                  onPress={onFillRemainder}
                  className="min-h-10 justify-center active:opacity-75"
                >
                  <Text variant="label" className="text-neem">
                    Fill last with remainder
                  </Text>
                </Pressable>
              ) : null}
            </View>

            <View className="flex-row items-center gap-1.5" accessibilityLiveRegion="polite">
              {status?.state === "ok" ? <Check size={16} className="text-neem" /> : null}
              <Text
                variant="label"
                className={cn(status?.state === "ok" ? "text-neem" : "text-sindoor")}
                style={{ fontVariant: ["tabular-nums"] }}
              >
                {!status
                  ? "Enter the amount first"
                  : status.state === "ok"
                    ? "Left to assign ₹0"
                    : status.state === "left"
                      ? `Left to assign ${formatINR(status.diff)}`
                      : `Over by ${formatINR(status.diff)}`}
              </Text>
            </View>
          </View>
        </View>
      ) : null}
    </View>
  );
}
