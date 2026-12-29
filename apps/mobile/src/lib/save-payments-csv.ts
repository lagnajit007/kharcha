import { Alert } from "react-native";
import { exportPaymentsCsv } from "@/db/backup";
import { istDayKey } from "@/lib/days";
import { filesAvailable, saveDocumentFile } from "@/lib/files";
export async function savePaymentsCsv(db: Parameters<typeof exportPaymentsCsv>[0], notify: (message: string) => void) {
  if (!filesAvailable()) {
    Alert.alert("Unavailable here", "CSV export requires the Android native build.");
    return;
  }
  try {
    const csv = exportPaymentsCsv(db);
    const saved = await saveDocumentFile(`kharcha-payments-${istDayKey(Date.now())}.csv`, "text/csv", csv);
    if (saved) notify("Saved CSV export");
    else
      Alert.alert(
        "CSV not saved",
        "No CSV file was saved. The save may have been cancelled; choose a location and try again.",
      );
  } catch {
    Alert.alert("Could not save CSV", "Check storage permissions or free space and try again.");
  }
}
