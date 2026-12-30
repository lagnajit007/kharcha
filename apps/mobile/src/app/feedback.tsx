import { useRef, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Linking, Platform, ScrollView, Share, View } from "react-native";
import Constants from "expo-constants";
import * as Crypto from "expo-crypto";
import * as Device from "expo-device";
import { router } from "expo-router";
import { useDb } from "@/db/provider";
import {
  buildFeedbackPayload,
  buildGitHubIssueUrl,
  categoryNeedsSteps,
  clearFeedbackDraft,
  configuredFeedbackEndpoint,
  FEEDBACK_CATEGORIES,
  FEEDBACK_MAX_CONTACT,
  FEEDBACK_MAX_MESSAGE,
  FEEDBACK_MAX_STEPS,
  FEEDBACK_MAX_SUBJECT,
  formatFeedbackShareText,
  getOrCreateInstallId,
  loadFeedbackDraft,
  saveFeedbackDraft,
  submitFeedback,
  validateFeedbackDraft,
  type FeedbackCategory,
  type FeedbackDraft,
  type FeedbackMetadata,
} from "@/lib/feedback";
import { usePaymentsUi } from "@/components/payments/payments-ui";
import { Button, Card, Chip, Input, Section, Text } from "@/components/ui/primitives";
import { Screen } from "@/components/ui/screen";
import { SCREEN_COPY } from "@/i18n/strings";
import { useThemeColors } from "@/components/ui/theme";

function makeUuid() {
  return Crypto.randomUUID();
}

export default function FeedbackScreen() {
  const { db, mutate } = useDb();
  const { notify } = usePaymentsUi();
  const colors = useThemeColors();

  const [draft, setDraft] = useState<FeedbackDraft>(() => loadFeedbackDraft(db, makeUuid));
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [fieldError, setFieldError] = useState<{ field: string; message: string } | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const endpointConfigured = Boolean(configuredFeedbackEndpoint());
  const [showShareFallback, setShowShareFallback] = useState(!endpointConfigured);
  const sendingRef = useRef(false);

  const metadata: FeedbackMetadata = {
    appVersion: Constants.expoConfig?.version ?? "1.0.0",
    buildNumber: Constants.nativeBuildVersion ?? String(Constants.expoConfig?.android?.versionCode ?? "2"),
    androidVersion: String(Platform.Version),
    deviceModel: Device.modelName ?? Device.deviceName ?? "Android",
  };

  function updateDraft(patch: Partial<FeedbackDraft>) {
    const next = { ...draft, ...patch };
    setDraft(next);
    setFieldError(null);
    setStatusMessage(null);
    mutate((d) => saveFeedbackDraft(d, next));
  }

  async function handleShareFallback() {
    try {
      await Share.share({
        title: "Kharcha Beta feedback",
        message: formatFeedbackShareText(draft, metadata),
      });
    } catch {
      notify("Couldn't open share sheet");
    }
  }

  async function handleSend() {
    if (sendingRef.current) return;
    const check = validateFeedbackDraft(draft);
    if (!check.ok) {
      setFieldError({ field: check.field, message: check.message });
      return;
    }

    if (!endpointConfigured) {
      sendingRef.current = true;
      setSending(true);
      try {
        await Linking.openURL(buildGitHubIssueUrl(draft, metadata));
        mutate((d) => clearFeedbackDraft(d));
        setSent(true);
      } catch {
        setStatusMessage("Couldn't open GitHub Issues. Use Share note below to send your feedback.");
        setShowShareFallback(true);
      } finally {
        sendingRef.current = false;
        setSending(false);
      }
      return;
    }

    sendingRef.current = true;
    setSending(true);
    setFieldError(null);
    setStatusMessage(null);
    try {
      const installId = mutate((d) => getOrCreateInstallId(d, makeUuid));
      const payload = buildFeedbackPayload(draft, installId, metadata);
      const result = await submitFeedback(payload);

      if (result.status === "sent") {
        mutate((d) => clearFeedbackDraft(d));
        setSent(true);
        setShowShareFallback(false);
        return;
      }

      setStatusMessage(result.message);
      setShowShareFallback(true);
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  }

  if (sent) {
    return (
      <Screen title={SCREEN_COPY.feedback.title} subtitle={SCREEN_COPY.feedback.subtitle} showSettings={false}>
        <View className="flex-1 justify-center gap-4 px-5 pb-10">
          <Card className="gap-2">
            <Text variant="heading">
              {endpointConfigured ? "Thanks. We got it." : "Opened GitHub Issues"}
            </Text>
            <Text variant="caption">
              {endpointConfigured
                ? "Your message was sent without any payment or balance data."
                : "Review and tap Submit on GitHub to send your report. No payment or balance data was included."}
            </Text>
          </Card>
          <Button onPress={() => router.back()}>Done</Button>
        </View>
      </Screen>
    );
  }

  const showSteps = categoryNeedsSteps(draft.category);

  return (
    <Screen title="Send feedback" showSettings={false}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} className="flex-1">
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerClassName="gap-5 px-5 pt-2 pb-10">
          <View className="gap-2">
            <Text variant="label">Category</Text>
            <View className="flex-row flex-wrap gap-2">
              {FEEDBACK_CATEGORIES.map((c) => (
                <Chip
                  key={c.value}
                  label={c.label}
                  selected={draft.category === c.value}
                  onPress={() => updateDraft({ category: c.value as FeedbackCategory })}
                />
              ))}
            </View>
          </View>

          <Input
            label="Subject"
            placeholder="Short summary"
            value={draft.subject}
            onChangeText={(subject) => updateDraft({ subject })}
            maxLength={FEEDBACK_MAX_SUBJECT}
            error={fieldError?.field === "subject" ? fieldError.message : undefined}
          />

          <View className="gap-1.5">
            <Input
              label="Message"
              placeholder="What happened or what would help"
              value={draft.message}
              onChangeText={(message) => updateDraft({ message })}
              maxLength={FEEDBACK_MAX_MESSAGE}
              multiline
              textAlignVertical="top"
              className="min-h-28 py-3"
              error={fieldError?.field === "message" ? fieldError.message : undefined}
            />
            <Text variant="caption" className="self-end">
              {draft.message.length} / {FEEDBACK_MAX_MESSAGE}
            </Text>
          </View>

          {showSteps && (
            <Input
              label="Steps to reproduce (optional)"
              placeholder="Tap Payments, open Filters"
              value={draft.steps}
              onChangeText={(steps) => updateDraft({ steps })}
              maxLength={FEEDBACK_MAX_STEPS}
              multiline
              textAlignVertical="top"
              className="min-h-20 py-3"
              error={fieldError?.field === "steps" ? fieldError.message : undefined}
            />
          )}

          <View className="gap-1">
            <Input
              label="Contact (optional)"
              placeholder="Email or phone"
              value={draft.contact}
              onChangeText={(contact) => updateDraft({ contact })}
              maxLength={FEEDBACK_MAX_CONTACT}
              error={fieldError?.field === "contact" ? fieldError.message : undefined}
            />
            <Text variant="caption">Only used to reply to you.</Text>
          </View>

          <Section title="Included device info">
            <Text variant="caption">
              App {metadata.appVersion} (build {metadata.buildNumber}) · Android {metadata.androidVersion} ·{" "}
              {metadata.deviceModel}
            </Text>
            <Text variant="caption">
              Payments, amounts, shops, backups and keys are never sent.
            </Text>
          </Section>

          {statusMessage && (
            <Card className="gap-2 bg-haldi-soft">
              <Text className="text-label text-text">{statusMessage}</Text>
            </Card>
          )}

          <Button
            disabled={sending}
            onPress={() => void handleSend()}
            icon={sending ? <ActivityIndicator size="small" color={colors.onLime} /> : undefined}
          >
            {sending
              ? "Opening…"
              : endpointConfigured
                ? "Send feedback"
                : "Open on GitHub Issues"}
          </Button>

          {showShareFallback && (
            <Button variant="secondary" onPress={() => void handleShareFallback()}>
              Share note via app
            </Button>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
