import { savePaymentsCsv } from "@/lib/save-payments-csv";
import { BETA_FEATURES } from "@/lib/features";
import { useCallback, useMemo, useRef, useState } from "react";
import { Alert, AppState, Linking, ScrollView, TextInput, useWindowDimensions, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { useDb, useQuery } from "@/db/provider";
import { exportBackupSnapshot, previewBackupSnapshotCounts, replaceConfirmMessage, restoreBackupSnapshot } from "@/db/backup";
import { importBankStatementCsv } from "@/capture/statement";
import { countPayments, getSetting, setSetting } from "@/db/repo";
import { decryptBackupPayload, encryptBackupPayload, MAX_BACKUP_ENVELOPE_CHARS } from "@/lib/backup-crypto";
import { formatBackupSummary, persistBackupAndRecord, type BackupDestination } from "@/lib/backup-record";
import {
  formatBackupError,
  generateRecoveryPhrase,
  normalizeRecoveryPhrase,
  pickConfirmationIndices,
  restoreBackoffMs,
  verifyConfirmationWords,
} from "@/lib/recovery-phrase";
import { istDayKey } from "@/lib/days";
import {
  filesAvailable,
  folderBackupAvailable,
  pickBackupFolder,
  pickDocumentFile,
  saveDocumentFile,
  shareDocumentFile,
  shareFileAvailable,
  writeBackupToFolder,
} from "@/lib/files";
import { useNow } from "@/hooks/use-now";
import { usePaymentsUi } from "@/components/payments/payments-ui";
import { Button, Card, Chip, Divider, Section, SegmentedControl, Text, inputClass } from "@/components/ui/primitives";
import { IllustrationView } from "@/components/kharcha/illustrations";
import { RowLink } from "@/components/ui/RowLink";
import { Screen } from "@/components/ui/screen";
import { BACKUP_COPY, SCREEN_COPY } from "@/i18n/strings";
import { useThemeColors } from "@/components/ui/theme";

const FIND_HUB_URL = "https://www.google.com/android/find/";

export default function BackupScreen() {
  const { db, mutate } = useDb();
  const { notify } = usePaymentsUi();
  const colors = useThemeColors();
  const now = useNow();
  const lastBackupAt = useQuery((d) => Number(getSetting(d, "backup.lastAt", "0")));
  const lastDestination = useQuery((d) => getSetting(d, "backup.lastDestination", ""));
  const safTreeUri = useQuery((d) => getSetting(d, "backup.safTreeUri", ""));

  const [task, setTask] = useState<"backup" | "restore">("backup");
  const [secretMode, setSecretMode] = useState<"phrase" | "password">(() => (lastBackupAt > 0 ? "password" : "phrase"));
  const [phrase, setPhrase] = useState<string>(() => (lastBackupAt > 0 ? "" : generateRecoveryPhrase()));
  const [showPhrase, setShowPhrase] = useState(false);
  const { width, fontScale } = useWindowDimensions();
  const stackWords = width / fontScale < 360;
  const [confirmIndices, setConfirmIndices] = useState<number[]>(() => pickConfirmationIndices(3, 12));
  const [confirmAnswers, setConfirmAnswers] = useState<Record<number, string>>({});

  const [exportPw, setExportPw] = useState("");
  const [exportConfirm, setExportConfirm] = useState("");
  const [exportErr, setExportErr] = useState<string>();
  const [exportBusy, setExportBusy] = useState(false);

  const [pickedRaw, setPickedRaw] = useState<string | null>(null);
  const [importSecret, setImportSecret] = useState("");
  const [hideRestoreSecret, setHideRestoreSecret] = useState(true);
  const [mode, setMode] = useState<"merge" | "replace">("merge");
  const [importErr, setImportErr] = useState<string>();
  const [importBusy, setImportBusy] = useState(false);

  const screenSession = useRef(0);
  const restoreInFlight = useRef(false);
  const replaceConfirmationOpen = useRef(false);
  const failedRestoreAttempts = useRef(0);

  const issueFreshPhrase = useCallback(() => {
    setShowPhrase(false);
    setPhrase(generateRecoveryPhrase());
    setConfirmIndices(pickConfirmationIndices(3, 12));
    setConfirmAnswers({});
    setExportErr(undefined);
  }, []);

  useFocusEffect(
    useCallback(() => {
      screenSession.current += 1;
      const conceal = () => {
        setShowPhrase(false);
        setHideRestoreSecret(true);
      };
      const blur = AppState.addEventListener("blur", conceal);
      const change = AppState.addEventListener("change", state => {
        if (state !== "active") conceal();
      });
      return () => {
        blur.remove();
        change.remove();
        conceal();
        screenSession.current += 1;
        setPhrase("");
        setConfirmAnswers({});
        setExportPw("");
        setExportConfirm("");
        setExportBusy(false);
        setExportErr(undefined);
        setPickedRaw(null);
        setImportSecret("");
        setImportBusy(false);
        setImportErr(undefined);
      };
    }, []),
  );

  const phraseWords = useMemo(() => (phrase ? phrase.split(" ") : []), [phrase]);
  const available = filesAvailable();
  const canShare = shareFileAvailable();
  const canFolder = folderBackupAvailable();

  function validateExportSecret(): string | null {
    if (secretMode === "phrase") {
      if (phraseWords.length !== 12) {
        setExportErr("Tap New phrase to create a 12-word recovery phrase");
        return null;
      }
      if (!verifyConfirmationWords(phraseWords, confirmIndices, confirmAnswers)) {
        setExportErr("Check the 3 confirmation words against your written phrase");
        return null;
      }
      return normalizeRecoveryPhrase(phrase);
    }
    if (Array.from(exportPw).length < 8) {
      setExportErr("Choose a password of at least 8 characters");
      setExportPw("");
      setExportConfirm("");
      return null;
    }
    if (exportPw !== exportConfirm) {
      setExportErr("Passwords do not match");
      setExportPw("");
      setExportConfirm("");
      return null;
    }
    return exportPw;
  }

  async function runExport(destination: BackupDestination) {
    const session = screenSession.current;
    setExportErr(undefined);
    const secret = validateExportSecret();
    if (!secret) return;
    const filename = `kharcha-backup-${istDayKey(Date.now())}.kharcha`;

    setExportBusy(true);
    try {
      const snapshot = exportBackupSnapshot(db);
      const encrypted = await encryptBackupPayload(JSON.stringify(snapshot), secret);
      if (screenSession.current !== session) return;

      const writeFn = async () => {
        if (destination === "shared") {
          return shareDocumentFile(filename, "application/octet-stream", encrypted);
        }
        if (destination === "folder") {
          if (!safTreeUri) return false;
          return writeBackupToFolder(safTreeUri, filename, encrypted);
        }
        return saveDocumentFile(filename, "application/octet-stream", encrypted);
      };

      const saved = await persistBackupAndRecord(writeFn, (timestamp) =>
        mutate((d) => {
          setSetting(d, "backup.lastAt", String(timestamp));
          setSetting(d, "backup.lastDestination", destination);
        }),
      );
      if (screenSession.current !== session) return;

      if (saved) {
        if (destination === "shared") notify("Encrypted backup ready to share");
        else if (destination === "folder") notify("Backup copied to linked folder");
        else notify("Encrypted backup saved");
      } else {
        Alert.alert("Backup not saved", "No backup was saved. Choose a location and try again.");
      }
    } catch (e) {
      if (screenSession.current === session) {
        setExportErr(e instanceof Error ? e.message : "Could not create backup");
      }
    } finally {
      if (screenSession.current === session) {
        setExportPw("");
        setExportConfirm("");
        setExportBusy(false);
      }
    }
  }

  async function chooseSafFolder() {
    setExportErr(undefined);
    try {
      const uri = await pickBackupFolder();
      if (!uri) return;
      mutate((d) => setSetting(d, "backup.safTreeUri", uri));
      notify("Backup folder linked");
    } catch (e) {
      setExportErr(e instanceof Error ? e.message : "Could not link that folder");
    }
  }

  async function chooseFile() {
    const session = screenSession.current;
    setImportErr(undefined);
    setPickedRaw(null);
    setImportSecret("");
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
        setImportSecret("");
        setImportErr(formatBackupError(e));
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
    failedRestoreAttempts.current = 0;
    notify(
      restoreMode === "replace"
        ? `Restored ${res.insertedPayments} payments`
        : `Merged ${res.insertedPayments} payments (${res.skippedDuplicates} duplicates skipped)`,
    );
    router.replace("/");
  }

  async function decryptAndParseSelected(selectedFile: string, secret: string): Promise<unknown> {
    const delayMs = restoreBackoffMs(failedRestoreAttempts.current + 1);
    if (delayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
    const candidate =
      secret.trim().split(/\s+/).length === 12 ? normalizeRecoveryPhrase(secret) : secret;
    try {
      const plain = await decryptBackupPayload(selectedFile, candidate);
      try {
        return JSON.parse(plain) as unknown;
      } catch {
        throw new Error("Backup contents are invalid or damaged");
      }
    } catch (err) {
      if (err instanceof Error && /Wrong password/i.test(err.message)) {
        failedRestoreAttempts.current += 1;
      }
      throw err;
    }
  }

  async function runRestore(selectedFile: string | null = pickedRaw, secret = importSecret, restoreMode = mode) {
    if (restoreInFlight.current) return;
    const session = screenSession.current;
    if (!selectedFile) return;
    setImportErr(undefined);
    if (!secret.trim()) {
      setImportErr("Enter your 12-word recovery phrase or backup password");
      return;
    }
    restoreInFlight.current = true;
    setImportBusy(true);
    try {
      const parsed = await decryptAndParseSelected(selectedFile, secret);
      if (screenSession.current !== session) return;
      applyParsedRestore(parsed, restoreMode, session);
    } catch (e) {
      if (screenSession.current === session) {
        setImportErr(formatBackupError(e));
      }
    } finally {
      restoreInFlight.current = false;
      if (screenSession.current === session) {
        setImportSecret("");
        setImportBusy(false);
      }
    }
  }

  async function requestRestore() {
    const selectedFile = pickedRaw;
    const secret = importSecret;
    const restoreMode = mode;
    if (restoreMode !== "replace") {
      void runRestore(selectedFile, secret, restoreMode);
      return;
    }
    if (restoreInFlight.current || replaceConfirmationOpen.current || !selectedFile) return;
    const session = screenSession.current;
    setImportErr(undefined);
    if (!secret.trim()) {
      setImportErr("Enter your 12-word recovery phrase or backup password");
      return;
    }

    restoreInFlight.current = true;
    setImportBusy(true);
    let parsed: unknown;
    let backupPayments = 0;
    try {
      parsed = await decryptAndParseSelected(selectedFile, secret);
      if (screenSession.current !== session) return;
      backupPayments = previewBackupSnapshotCounts(parsed).payments;
    } catch (e) {
      if (screenSession.current === session) {
        setImportErr(formatBackupError(e));
        setImportSecret("");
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
            setImportSecret("");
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
                setImportErr(formatBackupError(e));
              }
            } finally {
              restoreInFlight.current = false;
              if (screenSession.current === session) {
                setPickedRaw(null);
                setImportSecret("");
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
          setImportSecret("");
        },
      },
    );
  }

  async function rebuildFromStatement() {
    if (!available) {
      router.push("/capture");
      return;
    }
    try {
      const raw = await pickDocumentFile("*/*");
      if (!raw) return;
      const stats = mutate((d) => importBankStatementCsv(d, raw));
      if (stats.seen === 0) {
        Alert.alert(
          "No statement rows found",
          "Choose a CSV bank statement with Date, Narration, and Debit/Credit columns.",
        );
        return;
      }
      notify(`Imported ${stats.imported} ${stats.imported === 1 ? "payment" : "payments"} (${stats.duplicates} skipped)`);
      router.replace("/");
    } catch {
      Alert.alert("Could not read CSV file", "Make sure the file is a valid UTF-8 bank statement CSV.");
    }
  }

  return (
    <Screen title={SCREEN_COPY.backup.title} subtitle={SCREEN_COPY.backup.subtitle} showSettings={false}>
      <ScrollView contentContainerClassName="gap-5 px-5 pt-2 pb-10">
        <Card className="gap-3">
          <View className="flex-row items-center justify-between gap-3">
            <View className="min-w-0 flex-1 gap-0.5">
              <Text variant="caption" className="text-text-muted">
                Last encrypted backup
              </Text>
              <Text variant="heading">
                {formatBackupSummary(lastBackupAt, lastDestination, now)}
              </Text>
            </View>
            <IllustrationView id="appLockVault" maxWidth={64} maxHeight={64} accessibilityMode="decorative" />
          </View>
          {lastBackupAt > 0 && now - lastBackupAt >= 14 * 86_400_000 && (
            <Text variant="caption">{Math.floor((now - lastBackupAt) / 86_400_000)} days since your last backup</Text>
          )}
        </Card>

        {!available && (
          <Section title="Android build needed">
            <Text variant="caption">
              File save and restore require the Android app build with storage access support.
            </Text>
          </Section>
        )}

        <SegmentedControl<"backup" | "restore">
          options={[{ value: "backup", label: "Back up" }, { value: "restore", label: "Restore" }]}
          value={task}
          onChange={(next) => {
            if (exportBusy || importBusy || next === task) return;
            setShowPhrase(false);
            setHideRestoreSecret(true);
            setTask(next);
          }}
        />
        {task === "backup" && <Section title="Save an encrypted backup">
          <Text variant="caption">{BACKUP_COPY.lostPhoneNote}</Text>
          <View className="flex-row flex-wrap gap-2">
            <Chip
              label="12-word recovery phrase"
              selected={secretMode === "phrase"}
              onPress={() => {
                setSecretMode("phrase");
                if (!phrase) issueFreshPhrase();
                else setExportErr(undefined);
              }}
            />
            <Chip
              label="Use my own password"
              selected={secretMode === "password"}
              onPress={() => {
                setSecretMode("password");
                setShowPhrase(false);
                setExportErr(undefined);
              }}
            />
          </View>

          {secretMode === "phrase" ? (
            <View className="gap-3">
              <Text variant="caption">Write down all 12 words in private and keep them off this phone.</Text>
              <View className="flex-row flex-wrap items-center gap-2">
                <Button size="md" variant="secondary" onPress={() => setShowPhrase(value => !value)}>
                  {showPhrase ? "Hide phrase" : "Show phrase"}
                </Button>
                {showPhrase && (
                  <Button size="md" variant="tertiary" onPress={issueFreshPhrase}>
                    New phrase
                  </Button>
                )}
              </View>
              {showPhrase && (
                <View className="flex-row flex-wrap gap-2 rounded-input border border-border bg-surface-muted p-3">
                  {phraseWords.map((word, idx) => (
                    <View key={idx} className={stackWords ? "w-full" : "w-[48%]"}>
                      <Text selectable variant="body-strong">{idx + 1}. {word}</Text>
                    </View>
                  ))}
                </View>
              )}
              <Text variant="label" className="text-text-muted">
                Confirm 3 words from your phrase
              </Text>
              <View className={stackWords ? "gap-2" : "flex-row gap-2"}>
                {confirmIndices.map((wordIdx) => (
                  <View key={wordIdx} className={stackWords ? "gap-1" : "flex-1 gap-1"}>
                    <Text variant="caption">Word {wordIdx + 1}</Text>
                    <TextInput
                      accessibilityLabel={`Confirm word ${wordIdx + 1}`}
                      secureTextEntry={!showPhrase}
                      placeholder={`#${wordIdx + 1}`}
                      placeholderTextColor={colors.textFaint}
                      autoCapitalize="none"
                      autoCorrect={false}
                      value={confirmAnswers[wordIdx] ?? ""}
                      onChangeText={(text) =>
                        setConfirmAnswers((prev) => ({ ...prev, [wordIdx]: text }))
                      }
                      className={inputClass}
                    />
                  </View>
                ))}
              </View>
            </View>
          ) : (
            <View className="gap-2.5">
              <Text variant="caption">
                Minimum 8 characters. Mix words or numbers for stronger protection.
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
            </View>
          )}

          <Text variant="caption">{BACKUP_COPY.recoveryWarning}</Text>
          {exportErr && <Text className="text-label text-sindoor">{exportErr}</Text>}

          <View className="gap-2 pt-1">
            {canShare && (
              <Button size="md" disabled={exportBusy} onPress={() => void runExport("shared")}>
                {exportBusy ? "Encrypting…" : "Back up now"}
              </Button>
            )}
            <Button
              size="md"
              variant={canShare ? "secondary" : "primary"}
              disabled={!available || exportBusy}
              onPress={() => void runExport("device")}
            >
              {exportBusy ? "Encrypting…" : "Save to device"}
            </Button>
          </View>
        </Section>}

        {task === "backup" && canFolder && (
          <Section title="Device folder copy">
            <Text variant="caption">{BACKUP_COPY.folderWarning}</Text>
            <Text variant="caption">
              {safTreeUri ? "Folder linked on this phone." : "No folder chosen yet."}
            </Text>
            <View className="flex-row flex-wrap gap-2">
              <Button size="md" variant="secondary" disabled={exportBusy} onPress={() => void chooseSafFolder()}>
                {safTreeUri ? "Change folder" : "Choose folder"}
              </Button>
              {safTreeUri ? (
                <Button size="md" disabled={exportBusy} onPress={() => void runExport("folder")}>
                  Save to linked folder
                </Button>
              ) : null}
            </View>
          </Section>
        )}

        {task === "restore" && <Section title="Restore from a backup">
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
                  ? "Merge keeps this phone’s data and imports records from the backup. Payments matching by reference or time and amount are skipped."
                  : "Replace restores the backup over this phone’s data. App-lock settings stay here; pending unreviewed captured messages are cleared."}
              </Text>
              <View className="flex-row items-center justify-between gap-2">
                <Text variant="label" className="text-text-muted">
                  Phrase or password
                </Text>
                <Chip
                  label={hideRestoreSecret ? "Show" : "Hide"}
                  selected={!hideRestoreSecret}
                  onPress={() => setHideRestoreSecret((prev) => !prev)}
                />
              </View>
              <TextInput
                accessibilityLabel="Restore phrase or password"
                placeholder="12-word recovery phrase or password"
                placeholderTextColor={colors.textFaint}
                secureTextEntry={hideRestoreSecret}
                autoCapitalize="none"
                autoCorrect={false}
                value={importSecret}
                onChangeText={setImportSecret}
                editable={!importBusy}
                className={inputClass}
              />
              <Button size="md" disabled={importBusy} onPress={() => void requestRestore()}>
                {importBusy ? "Restoring…" : "Restore now"}
              </Button>
            </View>
          )}
          {importErr && <Text className="text-label text-sindoor">{importErr}</Text>}
          <Divider />
          <RowLink
            label={BACKUP_COPY.rebuildFromStatement}
            subtitle="Import a CSV bank statement instead"
            onPress={() => void rebuildFromStatement()}
          />
        </Section>}

        {task === "backup" && BETA_FEATURES.csvExport && (
          <Section title="Export payments">
            <Card className="gap-3">
              <Text variant="caption">CSV files are unencrypted. Anyone with the file can read your payments.</Text>
              <Button variant="secondary" disabled={exportBusy} onPress={() => void savePaymentsCsv(db, notify)}>Export to CSV</Button>
            </Card>
          </Section>
        )}

        <Section title="Lost phone safety">
          <Text variant="caption">
            App lock and local database encryption protect your records if this phone goes missing. To lock or erase a lost phone remotely, use Google Find Hub.
          </Text>
          <RowLink
            label="Open Google Find Hub"
            subtitle="google.com/android/find"
            onPress={() => void Linking.openURL(FIND_HUB_URL)}
          />
        </Section>
      </ScrollView>
    </Screen>
  );
}
