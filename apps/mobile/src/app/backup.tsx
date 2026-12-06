import { useCallback, useRef, useState } from "react";
import { Alert, ScrollView, TextInput, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { useDb, useQuery } from "@/db/provider";
import { exportBackupSnapshot, previewBackupSnapshotCounts, replaceConfirmMessage, restoreBackupSnapshot } from "@/db/backup";
import { countPayments, getSetting, setSetting } from "@/db/repo";
import { decryptBackupPayload, encryptBackupPayload, MAX_BACKUP_ENVELOPE_CHARS } from "@/lib/backup-crypto";
import { dayLabel, formatTime, istDayKey } from "@/lib/days";
import { filesAvailable, pickDocumentFile, saveDocumentFile } from "@/lib/files";
import { persistBackupAndRecord } from "@/lib/backup-record";
import { useNow } from "@/hooks/use-now";
import { usePaymentsUi } from "@/components/payments/payments-ui";
import { Button, Card, Chip, Section, Text, inputClass } from "@/components/ui/primitives";
import { Screen } from "@/components/ui/screen";
import { SCREEN_COPY } from "@/i18n/strings";
import { useThemeColors } from "@/components/ui/theme";

export default function BackupScreen() {
  const { db, mutate } = useDb();
  const { notify } = usePaymentsUi();
  const colors = useThemeColors();
  const now = useNow();
  const lastBackupAt = useQuery((d) => Number(getSetting(d, "backup.lastAt", "0")));

  const [exportPw, setExportPw] = useState("");
  const [exportConfirm, setExportConfirm] = useState("");
  const [exportErr, setExportErr] = useState<string>();
  const [exportBusy, setExportBusy] = useState(false);

  const [pickedRaw, setPickedRaw] = useState<string | null>(null);
  const [importPw, setImportPw] = useState("");
  const [mode, setMode] = useState<"merge" | "replace">("merge");
  const [importErr, setImportErr] = useState<string>();
  const [importBusy, setImportBusy] = useState(false);
  const screenSession = useRef(0);
  const restoreInFlight = useRef(false);
  const replaceConfirmationOpen = useRef(false);

  useFocusEffect(
    useCallback(() => {
      screenSession.current += 1;
      return () => {
        screenSession.current += 1;
        setExportPw("");
        setExportConfirm("");
        setExportBusy(false);
        setExportErr(undefined);
        setPickedRaw(null);
        setImportPw("");
        setImportBusy(false);
        setImportErr(undefined);
      };
    }, []),
  );

  async function runBackup() {
    const session = screenSession.current;
    setExportErr(undefined);
    if (Array.from(exportPw).length < 8) {
      setExportErr("Choose a password of at least 8 characters");
      setExportPw("");
      setExportConfirm("");
      return;
    }
    if (exportPw !== exportConfirm) {
      setExportErr("Passwords do not match");
      setExportPw("");
      setExportConfirm("");
      return;
    }
    setExportBusy(true);
    try {
      const snapshot = exportBackupSnapshot(db);
      const encrypted = await encryptBackupPayload(JSON.stringify(snapshot), exportPw);
      if (screenSession.current !== session) return;
      const saved = await persistBackupAndRecord(
        () => saveDocumentFile(`kharcha-backup-${istDayKey(Date.now())}.kharcha`, "application/octet-stream", encrypted),
        (timestamp) => mutate((d) => setSetting(d, "backup.lastAt", String(timestamp))),
      );
      if (screenSession.current !== session) return;
      if (saved) {
        notify("Encrypted backup saved");
      } else {
        Alert.alert("Backup not saved", "No backup was saved. The save may have been cancelled; choose a location and try again.");
      }
    } catch (e) {
      if (screenSession.current === session) {
        setExportErr(e instanceof Error ? e.message : "Could not save backup");
      }
    } finally {
      if (screenSession.current === session) {
        setExportPw("");
        setExportConfirm("");
        setExportBusy(false);
      }
    }
  }

  async function chooseFile() {
    const session = screenSession.current;
    setImportErr(undefined);
    setPickedRaw(null);
    setImportPw("");
    try {
      const raw = await pickDocumentFile("*/*");
      if (screenSession.current !== session) return;
      if (raw !== null && raw.length > MAX_BACKUP_ENVELOPE_CHARS) {
        throw new Error("Backup file is too large");
      }
      setPickedRaw(raw);
    } catch (e) {
      if (screenSession.current === session) {
        setPickedRaw(null);
        setImportPw("");
        setImportErr(e instanceof Error ? e.message : "Could not read that file");
      }
    }
  }

  function applyParsedRestore(
    parsed: unknown,
    restoreMode: "merge" | "replace",
    session: number,
  ) {
    const res = mutate((d) => restoreBackupSnapshot(d, parsed, restoreMode));
    if (screenSession.current !== session) return;
    notify(
      restoreMode === "replace"
        ? `Restored ${res.insertedPayments} payments`
        : `Merged ${res.insertedPayments} payments (${res.skippedDuplicates} duplicates skipped)`,
    );
    router.replace("/");
  }

  async function decryptAndParseSelected(selectedFile: string, password: string): Promise<unknown> {
    const plain = await decryptBackupPayload(selectedFile, password);
    try {
      return JSON.parse(plain) as unknown;
    } catch {
      throw new Error("Backup contents are invalid or damaged");
    }
  }

  async function runRestore(selectedFile: string | null = pickedRaw, password = importPw, restoreMode = mode) {
    if (restoreInFlight.current) return;
    const session = screenSession.current;
    if (!selectedFile) return;
    setImportErr(undefined);
    if (!password) {
      setImportErr("Enter the backup password");
      setPickedRaw(null);
      return;
    }
    restoreInFlight.current = true;
    setImportBusy(true);
    try {
      const parsed = await decryptAndParseSelected(selectedFile, password);
      if (screenSession.current !== session) return;
      applyParsedRestore(parsed, restoreMode, session);
    } catch (e) {
      if (screenSession.current === session) {
        setImportErr(e instanceof Error ? e.message : "Could not restore backup");
      }
    } finally {
      restoreInFlight.current = false;
      if (screenSession.current === session) {
        setPickedRaw(null);
        setImportPw("");
        setImportBusy(false);
      }
    }
  }

  async function requestRestore() {
    const selectedFile = pickedRaw;
    const password = importPw;
    const restoreMode = mode;
    if (restoreMode !== "replace") {
      void runRestore(selectedFile, password, restoreMode);
      return;
    }
    if (restoreInFlight.current || replaceConfirmationOpen.current || !selectedFile) return;
    const session = screenSession.current;
    setImportErr(undefined);
    if (!password) {
      setImportErr("Enter the backup password");
      setPickedRaw(null);
      return;
    }

    restoreInFlight.current = true;
    setImportBusy(true);
    let parsed: unknown;
    let backupPayments = 0;
    try {
      parsed = await decryptAndParseSelected(selectedFile, password);
      if (screenSession.current !== session) return;
      backupPayments = previewBackupSnapshotCounts(parsed).payments;
    } catch (e) {
      if (screenSession.current === session) {
        setImportErr(e instanceof Error ? e.message : "Could not restore backup");
        setPickedRaw(null);
        setImportPw("");
      }
      return;
    } finally {
      restoreInFlight.current = false;
      if (screenSession.current === session) setImportBusy(false);
    }

    const currentPayments = countPayments(db);
    replaceConfirmationOpen.current = true;
    Alert.alert(
      "Replace all Kharcha data?",
      replaceConfirmMessage(currentPayments, backupPayments),
      [
        {
          text: "Keep current data",
          style: "cancel",
          onPress: () => {
            replaceConfirmationOpen.current = false;
            setPickedRaw(null);
            setImportPw("");
          },
        },
        {
          text: "Replace data",
          style: "destructive",
          onPress: () => {
            replaceConfirmationOpen.current = false;
            if (screenSession.current !== session) return;
            restoreInFlight.current = true;
            setImportBusy(true);
            try {
              applyParsedRestore(parsed, "replace", session);
            } catch (e) {
              if (screenSession.current === session) {
                setImportErr(e instanceof Error ? e.message : "Could not restore backup");
              }
            } finally {
              restoreInFlight.current = false;
              if (screenSession.current === session) {
                setPickedRaw(null);
                setImportPw("");
                setImportBusy(false);
              }
            }
          },
        },
      ],
      {
        cancelable: true,
        onDismiss: () => {
          replaceConfirmationOpen.current = false;
          setPickedRaw(null);
          setImportPw("");
        },
      },
    );
  }

  const available = filesAvailable();

  return (
    <Screen title={SCREEN_COPY.backup.title} subtitle={SCREEN_COPY.backup.subtitle} showSettings={false}>
      <ScrollView contentContainerClassName="gap-3 px-5 pb-10">
        <Card className="gap-1 bg-haldi-soft">
          <Text variant="label">Last backup</Text>
          <Text variant="caption">
            {lastBackupAt > 0
              ? `Saved ${dayLabel(istDayKey(lastBackupAt), now)}, ${formatTime(lastBackupAt)}`
              : "No backup saved yet — save a password-locked copy before switching phones."}
          </Text>
        </Card>

        {!available && (
          <Section title="Android build needed">
            <Text variant="caption">
              File save and restore require the Android app build with storage access support.
            </Text>
          </Section>
        )}

        <Section title="Save an encrypted backup">
          <Text variant="caption">
            Backups include payments, items, shops and settings. They do not include SMS or capture review history, shop logos, or your app-lock settings.
          </Text>
          <Text variant="caption">
            Choose a password to encrypt the file. If you forget it, the backup cannot be opened — Kharcha cannot recover it.
          </Text>
          <TextInput
            accessibilityLabel="Backup password"
            placeholder="Password (at least 8 characters)"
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
            Bring back payments, shops, items, auto-tag rules, and goals from an earlier .kharcha file.
          </Text>
          <Button variant="secondary" size="md" disabled={!available || importBusy} onPress={chooseFile}>
            {pickedRaw ? "Backup file selected · Pick another" : "Choose backup file"}
          </Button>
          {pickedRaw && (
            <View className="gap-3 pt-1">
              <View className="flex-row flex-wrap gap-2">
                <Chip
                  label="Merge with existing"
                  selected={mode === "merge"}
                  onPress={() => !importBusy && setMode("merge")}
                />
                <Chip
                  label="Replace everything"
                  selected={mode === "replace"}
                  onPress={() => !importBusy && setMode("replace")}
                />
              </View>
              <Text variant="caption">
                {mode === "merge"
                  ? "Merge keeps this phone’s data and imports records from the backup. Payments that match by reference or by time, amount, and direction may be skipped. This is a one-time import, not sync."
                  : "Replace restores the backup over this phone’s data. Your app-lock settings stay here; pending unreviewed captured messages are cleared."}
              </Text>
              <TextInput
                accessibilityLabel="Restore password"
                placeholder="Enter backup password"
                placeholderTextColor={colors.textFaint}
                secureTextEntry
                value={importPw}
                onChangeText={setImportPw}
                editable={!importBusy}
                className={inputClass}
              />
              <Button size="md" disabled={importBusy} onPress={() => void requestRestore()}>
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
