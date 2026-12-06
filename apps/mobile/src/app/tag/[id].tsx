import { useEffect } from "react";
import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { usePaymentsUi } from "@/components/payments/payments-ui";

/** Deep-link target for `kharcha://tag/<paymentId>` (notification prompt tap). */
export default function TagDeepLink() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { openTagById } = usePaymentsUi();

  useEffect(() => {
    const pid = Number(id);
    if (Number.isInteger(pid) && pid > 0) {
      openTagById(pid);
    }
    router.replace("/");
  }, [id, openTagById]);

  return <View className="flex-1 bg-canvas" />;
}
