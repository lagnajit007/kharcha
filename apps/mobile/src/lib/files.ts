import { Platform } from "react-native";
import { requireOptionalNativeModule } from "expo";

type NativeFiles = {
  saveTextFile?: (filename: string, mimeType: string, content: string) => Promise<boolean>;
  pickTextFile?: (mimeType: string) => Promise<string | null>;
};

const native = Platform.OS === "android" ? requireOptionalNativeModule<NativeFiles>("KharchaSms") : null;

export const filesAvailable = () =>
  typeof native?.saveTextFile === "function" && typeof native?.pickTextFile === "function";

export async function saveDocumentFile(filename: string, mimeType: string, content: string): Promise<boolean> {
  if (!native?.saveTextFile) throw new Error("Saving files requires the Android native build");
  return native.saveTextFile(filename, mimeType, content);
}

export async function pickDocumentFile(mimeType = "*/*"): Promise<string | null> {
  if (!native?.pickTextFile) throw new Error("Picking files requires the Android native build");
  return native.pickTextFile(mimeType);
}
