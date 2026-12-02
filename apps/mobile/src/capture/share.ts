import { Platform } from "react-native";
import { requireOptionalNativeModule } from "expo";

type NativeShare = {
  consumePendingShareText?: () => string | null;
  addListener(event: "onShareText", listener: (e: { text: string }) => void): { remove(): void };
};

const native = Platform.OS === "android" ? requireOptionalNativeModule<NativeShare>("KharchaSms") : null;

export const consumePendingShareText = (): string | null => native?.consumePendingShareText?.() ?? null;

export const onShareText = (listener: (e: { text: string }) => void) =>
  native ? native.addListener("onShareText", listener) : { remove() {} };
