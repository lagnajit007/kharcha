import { useRef } from "react";
import { Modal, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Trash2 } from "@/components/ui/icons";
import { Button, Text } from "@/components/ui/primitives";

export function DeleteDataSheet({ onCancel, onConfirm }: { onCancel: () => void; onConfirm: () => void }) {
  const confirmed = useRef(false);
  return (
    <Modal transparent visible onRequestClose={onCancel}>
      <View className="flex-1 justify-end bg-black/50">
        <SafeAreaView edges={["bottom"]} className="max-h-[90%] rounded-t-sheet bg-surface-raised">
          <ScrollView contentContainerClassName="gap-4 px-5 py-6" accessibilityViewIsModal>
            <View className="self-center rounded-full bg-surface-muted p-4">
              <Trash2 size={26} className="text-sindoor" />
            </View>
            <Text variant="title" className="text-center">
              Delete all local data?
            </Text>
            <Text className="text-center">
              All Kharcha payments, shops, rules, goals, and captured messages on this phone will be erased. This cannot
              be undone.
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
            <Button variant="secondary" onPress={onCancel}>
              Cancel
            </Button>
          </ScrollView>
        </SafeAreaView>
      </View>
    </Modal>
  );
}
