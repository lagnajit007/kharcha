import { useEffect, useMemo, useRef, useState } from "react";
import { BackHandler, Pressable, View } from "react-native";
import {
  BottomSheetBackdrop,
  BottomSheetModal,
  BottomSheetScrollView,
  BottomSheetTextInput,
  BottomSheetView,
  type BottomSheetBackdropProps,
} from "@gorhom/bottom-sheet";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Check, Search, X } from "@/components/ui/icons";
import { Text, cn } from "@/components/ui/primitives";
import { useThemeColors } from "@/components/ui/theme";
import { COMMON_COPY } from "@/i18n/strings";

export type PickerOption<T extends string = string> = {
  value: T;
  label: string;
  subtitle?: string;
  emoji?: string;
};

const SEARCH_THRESHOLD = 7;

/**
 * Shared modal bottom-sheet selector replacing all inline dropdowns and long option lists (Spec 01 §D).
 * Shows a search input only when options exceed 7.
 */
export function PickerSheet<T extends string = string>({
  open,
  title,
  value,
  options,
  onSelect,
  onClose,
  emptyText = COMMON_COPY.noMatches,
  footerAction,
}: {
  open: boolean;
  title: string;
  value?: T | null;
  options: PickerOption<T>[];
  onSelect: (value: T) => void;
  onClose: () => void;
  emptyText?: string;
  footerAction?: { label: string; onPress: () => void };
}) {
  const ref = useRef<BottomSheetModal>(null);
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState("");
  const showSearch = options.length > SEARCH_THRESHOLD;

  useEffect(() => {
    if (open) {
      ref.current?.present();
    } else {
      ref.current?.dismiss();
    }
  }, [open]);

  const handleClose = () => {
    setQuery("");
    onClose();
  };

  useEffect(() => {
    if (!open) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [open, onClose]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (o) => o.label.toLowerCase().includes(q) || o.subtitle?.toLowerCase().includes(q),
    );
  }, [options, query]);

  const renderBackdrop = (props: BottomSheetBackdropProps) => (
    <BottomSheetBackdrop
      {...props}
      appearsOnIndex={0}
      disappearsOnIndex={-1}
      pressBehavior="close"
      opacity={0.45}
      accessibilityLabel={`Close ${title}`}
    />
  );

  return (
    <BottomSheetModal
      ref={ref}
      enableDynamicSizing
      maxDynamicContentSize={640}
      enablePanDownToClose
      onDismiss={handleClose}
      keyboardBehavior="interactive"
      keyboardBlurBehavior="restore"
      backdropComponent={renderBackdrop}
      backgroundStyle={{
        backgroundColor: colors.surfaceRaised,
        borderTopLeftRadius: 28,
        borderTopRightRadius: 28,
        borderTopColor: colors.border,
        borderTopWidth: 1,
      }}
      handleIndicatorStyle={{ backgroundColor: colors.border, width: 38, height: 4 }}
    >
      <BottomSheetView style={{ paddingBottom: Math.max(insets.bottom, 16) }} accessibilityViewIsModal>
        <View className="gap-3 px-5 pb-3 pt-1">
          <Text variant="heading">{title}</Text>
          {showSearch && (
            <View className="min-h-12 flex-row items-center gap-2 rounded-input bg-surface-muted px-3">
              <Search size={18} className="text-text-muted" />
              <BottomSheetTextInput
                accessibilityLabel={`${COMMON_COPY.search} ${title}`}
                placeholder={COMMON_COPY.search}
                placeholderTextColor={colors.textFaint}
                value={query}
                onChangeText={setQuery}
                className="flex-1 font-sans text-body text-text"
                returnKeyType="search"
              />
              {query.length > 0 && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={COMMON_COPY.clearSearch}
                  hitSlop={10}
                  onPress={() => setQuery("")}
                  className="h-8 w-8 items-center justify-center rounded-full active:bg-border"
                >
                  <X size={16} className="text-text-muted" />
                </Pressable>
              )}
            </View>
          )}
        </View>
        <BottomSheetScrollView style={{ maxHeight: 420 }} keyboardShouldPersistTaps="handled">
          <View className="px-2 pb-2">
            {filtered.length === 0 ? (
              <Text variant="caption" className="px-4 py-4">
                {emptyText}
              </Text>
            ) : (
              filtered.map((opt) => {
                const selected = opt.value === value;
                return (
                  <Pressable
                    key={opt.value}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    accessibilityLabel={[title, opt.label, selected ? "selected" : null].filter(Boolean).join(", ")}
                    onPress={() => {
                      onSelect(opt.value);
                      handleClose();
                    }}
                    className={cn(
                      "min-h-14 flex-row items-center justify-between gap-3 rounded-control px-4 py-3 active:bg-surface-muted",
                      selected && "bg-lime-soft",
                    )}
                  >
                    <View className="flex-1 flex-row items-center gap-3">
                      {opt.emoji ? <Text className="text-heading">{opt.emoji}</Text> : null}
                      <View className="flex-1">
                        <Text variant="card-title">{opt.label}</Text>
                        {opt.subtitle ? <Text variant="caption">{opt.subtitle}</Text> : null}
                      </View>
                    </View>
                    {selected ? <Check size={18} strokeWidth={2.25} className="text-neem" /> : null}
                  </Pressable>
                );
              })
            )}
            {footerAction ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={footerAction.label}
                onPress={() => {
                  onClose();
                  footerAction.onPress();
                }}
                className="mt-1 min-h-14 flex-row items-center rounded-control px-4 py-3 active:bg-surface-muted"
              >
                <Text variant="body-strong" className="text-neem">
                  {footerAction.label}
                </Text>
              </Pressable>
            ) : null}
          </View>
        </BottomSheetScrollView>
      </BottomSheetView>
    </BottomSheetModal>
  );
}
