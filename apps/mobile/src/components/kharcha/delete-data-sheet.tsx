import { useEffect, useRef } from "react";
import { View } from "react-native";
import { BottomSheetScrollView, type BottomSheetModal } from "@gorhom/bottom-sheet";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppBottomSheetModal } from "@/components/ui/bottom-sheet";
import { Trash2 } from "@/components/ui/icons";
import { Button, Text } from "@/components/ui/primitives";

export function DeleteDataSheet({ onCancel, onConfirm }: { onCancel: () => void; onConfirm: () => void }) {
  const ref = useRef<BottomSheetModal>(null);
  const confirmed = useRef(false);
  const cancelled = useRef(false);
  const insets = useSafeAreaInsets();

  useEffect(() => {
    const sheet = ref.current;
    sheet?.present();
    return () => {
      sheet?.dismiss();
    };
  }, []);

  const handleCancel = () => {
    if (confirmed.current || cancelled.current) return;
    cancelled.current = true;
    onCancel();
  };

  return (
    <AppBottomSheetModal
      ref={ref}
      enableDynamicSizing
      enablePanDownToClose
      stackBehavior="push"
      onDismiss={handleCancel}
    >
      <BottomSheetScrollView
        contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 16) + 8 }}
        contentContainerClassName="gap-4 px-5 pt-3"
        accessibilityViewIsModal
      >
        <View className="self-center rounded-full bg-surface-muted p-4">
          <Trash2 size={26} className="text-sindoor" />
        </View>
        <Text variant="title" className="text-center">
          Delete all local data?
        </Text>
        <Text className="text-center">
          All Kharcha payments, shops, rules, goals, and captured messages on this phone will be erased. This cannot be
          undone.
        </Text>
        <Text variant="caption" className="text-center">
          Save an encrypted backup first if you want a copy. Files you exported separately will not be deleted.
        </Text>
        <Button
          variant="destructive-filled"
          onPress={() => {
            if (confirmed.current) return;
            confirmed.current = true;
            onConfirm();
          }}
        >
          Delete everything
        </Button>
        <Button variant="secondary" onPress={handleCancel}>
          Cancel
        </Button>
      </BottomSheetScrollView>
    </AppBottomSheetModal>
  );
}
