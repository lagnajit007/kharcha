import { useState } from "react";
import { ScrollView, TextInput, View } from "react-native";
import * as Crypto from "expo-crypto";
import { router } from "expo-router";
import { useDb } from "@/db/provider";
import { exportBackupSnapshot, restoreBackupSnapshot } from "@/db/backup";
import { decryptBackupPayload, encryptBackupPayload } from "@/lib/backup-crypto";
import { istDayKey } from "@/lib/days";
import { filesAvailable, pickDocumentFile, saveDocumentFile } from "@/lib/files";
import { usePaymentsUi } from "@/components/payments/payments-ui";
import { Button, Chip, Section, Text, inputClass } from "@/components/ui/primitives";
import { Screen } from "@/components/ui/screen";
import { useThemeColors } from "@/components/ui/theme";

export default function BackupScreen() {
  const { db, mutate } = useDb();
  const { notify } = usePaymentsUi();
  const colors = useThemeColors();

  const [exportPw, setExportPw] = useState("");
  const [exportConfirm, setExportConfirm] = useState("");
  const [exportErr, setExportErr] = useState<string>();
  const [exportBusy, setExportBusy] = useState(false);

  const [pickedRaw, setPickedRaw] = useState<string | null>(null);
  const [importPw, setImportPw] = useState("");
  const [mode, setMode] = useState<"merge" | "replace">("merge");
  const [importErr, setImportErr] = useState<string>();
  const [importBusy, setImportBusy] = useState(false);

  async function runBackup() {
    setExportErr(undefined);
    if (exportPw.length < 4) return setExportErr("Choose a password of at least 4 characters");
    if (exportPw !== exportConfirm) return setExportErr("Passwords do not match");
    setExportBusy(true);
    try {
      const snapshot = exportBackupSnapshot(db);
      const salt = await Crypto.getRandomBytesAsync(16);
      const iv = await Crypto.getRandomBytesAsync(16);
      const encrypted = encryptBackupPayload(JSON.stringify(snapshot), exportPw, salt, iv);
      const saved = await saveDocumentFile(
        `kharcha-backup-${istDayKey(Date.now())}.kharcha`,
        "application/octet-stream",
        encrypted,
      );
      if (saved) {
        setExportPw("");
        setExportConfirm("");
        notify("Encrypted backup saved");
      }
    } catch (e) {
      setExportErr(e instanceof Error ? e.message : "Could not save backup");
    } finally {
      setExportBusy(false);
    }
  }

  async function chooseFile() {
    setImportErr(undefined);
    try {
      const raw = await pickDocumentFile("*/*");
      if (raw !== null) setPickedRaw(raw);
    } catch (e) {
      setImportErr(e instanceof Error ? e.message : "Could not read that file");
    }
  }

  function runRestore() {
    if (!pickedRaw) return;
    setImportErr(undefined);
    if (!importPw) return setImportErr("Enter the backup password");
    setImportBusy(true);
    try {
      const plain = decryptBackupPayload(pickedRaw, importPw);
      const parsed = JSON.parse(plain) as unknown;
      const res = mutate((d) => restoreBackupSnapshot(d, parsed, mode));
      setPickedRaw(null);
      setImportPw("");
      notify(
        mode === "replace"
          ? `Restored ${res.insertedPayments} payments`
          : `Merged ${res.insertedPayments} payments (${res.skippedDuplicates} duplicates skipped)`,
      );
      router.replace("/");
    } catch (e) {
      setImportErr(e instanceof Error ? e.message : "Could not restore backup");
    } finally {
      setImportBusy(false);
    }
  }

  const available = filesAvailable();

  return (
    <Screen title="Backup & restore" showSettings={false}>
      <ScrollView contentContainerClassName="gap-3 px-4 pb-10">
        {!available && (
          <Section title="Android build needed">
            <Text variant="caption">
              File save and restore require the Android app build with storage access support.
            </Text>
          </Section>
        )}

        <Section title="Save an encrypted backup">
          <Text variant="caption">
            Choose a password to lock your backup file. Without this password, nobody can read it — not even Kharcha.
          </Text>
          <TextInput
            accessibilityLabel="Backup password"
            placeholder="Password (at least 4 characters)"
            placeholderTextColor={colors.textFaint}
            secureTextEntry
            value={exportPw}
            onChangeText={setExportPw}
            className={inputClass}
          />
          <TextInput
            accessibilityLabel="Confirm backup password"
            placeholder="Confirm password"
            placeholderTextColor={colors.textFaint}
            secureTextEntry
            value={exportConfirm}
            onChangeText={setExportConfirm}
            className={inputClass}
          />
          {exportErr && <Text className="text-label text-sindoor">{exportErr}</Text>}
          <Button size="md" disabled={!available || exportBusy} onPress={runBackup}>
            {exportBusy ? "Encrypting…" : "Save encrypted backup"}
          </Button>
        </Section>

        <Section title="Restore from a backup">
          <Text variant="caption">
            Bring back payments, shops, items, auto-tag rules, and goals from an earlier `.kharcha` file.
          </Text>
          <Button variant="secondary" size="md" disabled={!available} onPress={chooseFile}>
            {pickedRaw ? "Backup file selected · Pick another" : "Choose backup file"}
          </Button>
          {pickedRaw && (
            <View className="gap-3 pt-1">
              <View className="flex-row flex-wrap gap-2">
                <Chip label="Merge with existing" selected={mode === "merge"} onPress={() => setMode("merge")} />
                <Chip label="Replace everything" selected={mode === "replace"} onPress={() => setMode("replace")} />
              </View>
              <TextInput
                accessibilityLabel="Restore password"
                placeholder="Enter backup password"
                placeholderTextColor={colors.textFaint}
                secureTextEntry
                value={importPw}
                onChangeText={setImportPw}
                className={inputClass}
              />
              <Button size="md" disabled={importBusy} onPress={runRestore}>
                {importBusy ? "Restoring…" : "Restore now"}
              </Button>
            </View>
          )}
          {importErr && <Text className="text-label text-sindoor">{importErr}</Text>}
        </Section>
      </ScrollView>
    </Screen>
  );
}
