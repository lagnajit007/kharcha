import { Platform } from "react-native";
import { requireOptionalNativeModule } from "expo";
import type { Db } from "@/db/types";
import { collectAllAlerts } from "@/lib/alerts";
import { hasPostNotificationPermission } from "./tag-prompts";

type NativeAlerts = {
  showAlertNotification?: (
    notificationId: number,
    channelKey: string,
    title: string,
    body: string,
    deepLink: string,
  ) => void;
};

const native = Platform.OS === "android" ? requireOptionalNativeModule<NativeAlerts>("KharchaSms") : null;

export function dispatchPendingAlerts(db: Db, now = Date.now()): number {
  if (!native?.showAlertNotification || !hasPostNotificationPermission()) return 0;
  const alerts = collectAllAlerts(db, now);
  for (const a of alerts) {
    native.showAlertNotification(a.id, a.channelKey, a.title, a.body, a.deepLink);
  }
  return alerts.length;
}
