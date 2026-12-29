import { useMemo, useState } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Check, Search, X } from "@/components/ui/icons";
import { Text, cn } from "@/components/ui/primitives";
import { useMotionEnabled } from "@/components/ui/motion";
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
  const motion = useMotionEnabled();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState("");
  const showSearch = options.length > SEARCH_THRESHOLD;

  const handleClose = () => {
    setQuery("");
    onClose();
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (o) => o.label.toLowerCase().includes(q) || o.subtitle?.toLowerCase().includes(q),
    );
  }, [options, query]);

  // A native modal stays above the payment sheet without suspending its draft.
  if (!open) return null;
  return (
    <Modal transparent visible animationType={motion ? "fade" : "none"} onRequestClose={handleClose}>
      <KeyboardAvoidingView style={{ flex: 1, justifyContent: "flex-end" }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <Pressable
          className="absolute inset-0 bg-black/50"
          accessibilityLabel={`Dismiss ${title}`}
          accessibilityRole="button"
          onPress={handleClose}
        />
        <View
          className="max-h-[85%] rounded-t-sheet border border-border bg-surface-raised"
          style={{ paddingBottom: Math.max(insets.bottom, 16) }}
          accessibilityViewIsModal
        >
          <View className="gap-3 px-5 pb-3 pt-3">
            <View className="flex-row items-center gap-2">
              <Text variant="heading" accessibilityRole="header" className="flex-1">{title}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel={`Close ${title}`}
                onPress={handleClose} className="h-12 w-12 items-center justify-center rounded-full bg-surface-muted active:opacity-70">
                <X size={20} className="text-text" />
              </Pressable>
            </View>
            {showSearch && (
              <View className="min-h-12 flex-row items-center gap-2 rounded-full bg-surface-muted px-4">
                <Search size={18} className="text-text-muted" />
                <TextInput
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
                    onPress={() => setQuery("")}
                    className="h-12 w-12 items-center justify-center rounded-full active:bg-border"
                  >
                    <X size={16} className="text-text-muted" />
                  </Pressable>
                )}
              </View>
            )}
          </View>
          <ScrollView className="shrink" keyboardShouldPersistTaps="handled">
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
                    handleClose();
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
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
