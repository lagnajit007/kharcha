import { Pressable, TextInput, View } from "react-native";
import { BottomSheetTextInput } from "@gorhom/bottom-sheet";
import { SplitProgress } from "@/components/payments/split-progress";
import { Money } from "@/components/ui/money";
import { X } from "@/components/ui/icons";
import { Text, cn, inputClass } from "@/components/ui/primitives";
import { useThemeColors } from "@/components/ui/theme";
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
  onRemoveItem,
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
  onRemoveItem?: (key: string) => void;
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
          <View key={row.key} className="min-h-12 flex-row flex-wrap items-center justify-between gap-2">
            {editable && onSwapItem ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Change item ${row.label}`}
                onPress={() => onSwapItem(row.key)}
                className="min-h-12 min-w-[120px] flex-1 justify-center py-1 active:opacity-75"
              >
                <Text variant="body" className="text-text" numberOfLines={2}>
                  {row.label}
                </Text>
              </Pressable>
            ) : (
              <Text variant="body" className="min-w-[120px] flex-1 text-text" numberOfLines={2}>
                {row.label}
                {row.qty > 1 ? ` ×${row.qty}` : ""}
              </Text>
            )}

            <View className="ml-auto flex-row items-center gap-2">
              {editable && onChangeQty ? (
                <View className="flex-row items-center gap-1 rounded-full bg-surface-muted p-0.5">
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Decrease quantity for ${row.label}`}
                    onPress={() => onChangeQty(row.key, -1)}
                    className="h-11 w-11 items-center justify-center rounded-full active:bg-border"
                  >
                    <Text variant="body-strong">−</Text>
                  </Pressable>
                  <Text variant="label" className="min-w-6 text-center" style={{ fontVariant: ["tabular-nums"] }}>
                    {row.qty}
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Increase quantity for ${row.label}`}
                    onPress={() => onChangeQty(row.key, 1)}
                    className="h-11 w-11 items-center justify-center rounded-full active:bg-border"
                  >
                    <Text variant="body-strong">+</Text>
                  </Pressable>
                </View>
              ) : null}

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
                  className={cn(inputClass, "w-28 min-w-[96px] text-right")}
                />
              ) : (
                <Money paise={row.amountPaise ?? 0} />
              )}

              {editable && onRemoveItem && rows.length >= 2 ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Remove ${row.label}`}
                  hitSlop={6}
                  onPress={() => onRemoveItem(row.key)}
                  className="h-11 w-11 items-center justify-center rounded-full active:bg-surface-muted"
                >
                  <X size={16} className="text-text-muted" />
                </Pressable>
              ) : null}
            </View>
          </View>
        ))}

        {editable && onAddItem ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Add item to split"
            onPress={onAddItem}
            className="min-h-12 justify-center py-1 active:opacity-75"
          >
            <Text variant="label" className="text-neem">
              + Add item
            </Text>
          </Pressable>
        ) : null}
      </View>

      {editable ? (
        <View className="gap-2 pt-1">
          <View className="gap-2">
            <View className="flex-row flex-wrap items-center gap-x-4">
              {onSplitEqually ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Split equally"
                  onPress={onSplitEqually}
                  className="min-h-12 justify-center active:opacity-75"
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
                  className="min-h-12 justify-center active:opacity-75"
                >
                  <Text variant="label" className="text-neem">
                    Fill last with remainder
                  </Text>
                </Pressable>
              ) : null}
            </View>

            {status && totalPaise > 0 ? (
              <SplitProgress target={totalPaise} status={status} />
            ) : (
              <Text variant="label" accessibilityLiveRegion="polite">Enter the amount first</Text>
            )}
          </View>
        </View>
      ) : null}
    </View>
  );
}
