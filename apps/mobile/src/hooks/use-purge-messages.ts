import { Alert } from "react-native";
import { useDb } from "@/db/provider";
import { purgeMessageText } from "@/db/repo";
import { usePaymentsUi } from "@/components/payments/payments-ui";

export function usePurgeMessages() {
  const { mutate } = useDb();
  const { notify } = usePaymentsUi();
  return () => {
    Alert.alert(
      "Delete stored messages?",
      "Payments stay. Kharcha will permanently delete saved message text and won’t be able to read those messages again after an update. Messages in your SMS app stay there.",
      [
        { text: "Keep them", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => {
            try {
              mutate(purgeMessageText);
              notify("Saved message text deleted");
            } catch {
              Alert.alert("Could not delete message text", "Try again after reopening Kharcha.");
            }
          },
        },
      ],
    );
  };
}
