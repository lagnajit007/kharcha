import { Platform } from "react-native";
import { requireOptionalNativeModule } from "expo";

type NativeFiles = {
  saveTextFile?: (filename: string, mimeType: string, content: string) => Promise<boolean>;
  pickTextFile?: (mimeType: string) => Promise<string | null>;
  shareTextFile?: (filename: string, mimeType: string, content: string) => Promise<boolean>;
  shareRecapImage?: (payloadJson: string) => Promise<boolean>;
  pickBackupFolder?: () => Promise<string | null>;
  writeBackupToFolder?: (treeUriStr: string, filename: string, content: string) => Promise<boolean>;
};

const native = Platform.OS === "android" ? requireOptionalNativeModule<NativeFiles>("KharchaSms") : null;

export const filesAvailable = () =>
  typeof native?.saveTextFile === "function" && typeof native?.pickTextFile === "function";

export const shareFileAvailable = () => typeof native?.shareTextFile === "function";

export const shareRecapImageAvailable = () => typeof native?.shareRecapImage === "function";

export const folderBackupAvailable = () =>
  typeof native?.pickBackupFolder === "function" && typeof native?.writeBackupToFolder === "function";

export async function saveDocumentFile(filename: string, mimeType: string, content: string): Promise<boolean> {
  if (!native?.saveTextFile) throw new Error("Saving files requires the Android native build");
  return native.saveTextFile(filename, mimeType, content);
}

export async function shareDocumentFile(filename: string, mimeType: string, content: string): Promise<boolean> {
  if (!native?.shareTextFile) throw new Error("Sharing files requires the Android native build");
  return native.shareTextFile(filename, mimeType, content);
}

export async function shareRecapImage(payloadJson: string): Promise<boolean> {
  if (!native?.shareRecapImage) return false;
  return native.shareRecapImage(payloadJson);
}

export async function pickDocumentFile(mimeType = "*/*"): Promise<string | null> {
  if (!native?.pickTextFile) throw new Error("Picking files requires the Android native build");
  return native.pickTextFile(mimeType);
}

export async function pickBackupFolder(): Promise<string | null> {
  if (!native?.pickBackupFolder) throw new Error("Choosing a folder requires the Android native build");
  return native.pickBackupFolder();
}

export async function writeBackupToFolder(treeUri: string, filename: string, content: string): Promise<boolean> {
  if (!native?.writeBackupToFolder) throw new Error("Writing to a backup folder requires the Android native build");
  return native.writeBackupToFolder(treeUri, filename, content);
}
