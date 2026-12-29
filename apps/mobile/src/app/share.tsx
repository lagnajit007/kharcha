import {BETA_FEATURES} from "@/lib/features";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, TextInput, View } from "react-native";
import * as Crypto from "expo-crypto";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { Image as ExpoImage } from "expo-image";
import * as Haptics from "expo-haptics";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useDb, useQuery } from "@/db/provider";
import {
  InputError,
  attachReceiptToPayment,
  findMatchingPaymentsForReceipt,
  findPaymentByUpiRef,
  getSetting,
  savePayment,
} from "@/db/repo";
import { parseReceiptText, type ParsedReceipt } from "@/capture/parse/receipt";
import { clearCachedShareFile, listQaOcrFixtures, pickImageAndOcr, readCachedImageForAi, runOcrOnQaFixture, shareOcrAvailable, type PendingSharePayload } from "@/capture/share";
import { AI_RECEIPT_ENABLED_KEY, extractReceiptWithGemini, readGeminiApiKey } from "@/lib/ai-receipt";
import { dispatchPendingAlerts } from "@/capture/alerts";
import { formatINR, parseRupees } from "@/lib/money";
import { dayLabel, formatTime, istDayKey } from "@/lib/days";
import { useNow } from "@/hooks/use-now";
import { usePaymentsUi } from "@/components/payments/payments-ui";
import { ReceiptEdge } from "@/components/kharcha/receipt-edge";
import { Button, Card, Chip, Input, Section, Text, cn, inputClass } from "@/components/ui/primitives";
import { useThemeColors } from "@/components/ui/theme";
import { Screen } from "@/components/ui/screen";
import { Check, Plus, X } from "@/components/ui/icons";

type DraftLine = {
  key: string;
  name: string;
  qty: number;
  amountText: string;
  isFee: boolean;
};

const paiseToText = (p: number | null | undefined) => (p && p > 0 ? (p / 100).toFixed(2).replace(/\.00$/, "") : "");

function toDraftLines(parsed: ParsedReceipt): DraftLine[] {
  const all = [...parsed.lines, ...parsed.feeLines];
  return all.map((l, idx) => ({
    key: `${idx}-${l.name}`,
    name: l.name,
    qty: l.qty,
    amountText: paiseToText(l.amountPaise),
    isFee: !!l.isFee,
  }));
}

/**
 * Shared receipt / screenshot OCR screen (PRD D1–D5).
 * Runs offline OCR first, preserves extracted amounts verbatim, highlights discrepancies,
 * suggests matching ±24h payments without auto-attaching, and supports opt-in own-key Gemini fallback.
 */
function ShareReceiptDevelopmentScreen() {
  const params = useLocalSearchParams<{
    text?: string;
    imagePath?: string;
    hadImage?: string;
    ocrError?: string;
    shareSeq?: string;
    qaFixture?: string;
  }>();
  const { db, mutate } = useDb();
  const { notify, openAdd } = usePaymentsUi();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const now = useNow();

  const aiEnabled = useQuery((d) => getSetting(d, AI_RECEIPT_ENABLED_KEY, "0") === "1");
  const [hasGeminiKey, setHasGeminiKey] = useState(false);

  const [rawText, setRawText] = useState(params.text ?? "");
  const [imagePath, setImagePath] = useState(params.imagePath ?? "");
  const [ocrError, setOcrError] = useState(params.ocrError === "1");
  const [sourceBadge, setSourceBadge] = useState<"none" | "ocr" | "ai" | "manual">(
    params.hadImage === "1" ? "ocr" : "none",
  );
  const [scanning, setScanning] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState<string>();
  const [qaFixtures, setQaFixtures] = useState<string[]>([]);

  const [shopDraft, setShopDraft] = useState("");
  const [templateVersion, setTemplateVersion] = useState("generic-v1");
  const [upiRef, setUpiRef] = useState<string | null>(null);
  const [draftLines, setDraftLines] = useState<DraftLine[]>([]);
  const [discountText, setDiscountText] = useState("");
  const [refundText, setRefundText] = useState("");
  const [grandTotalText, setGrandTotalText] = useState("");
  const [selectedPaymentId, setSelectedPaymentId] = useState<number | null>(null);
  const [manualEdited, setManualEdited] = useState(false);
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);
  const [submissionKey, setSubmissionKey] = useState(() => Crypto.randomUUID());
  const submissionTimestampRef = useRef<number | null>(null);
  const savingRef = useRef(false);
  const imagePathRef = useRef(imagePath);

  useEffect(() => {
    const prev = imagePathRef.current;
    if (prev && prev !== imagePath) clearCachedShareFile(prev);
    imagePathRef.current = imagePath;
  }, [imagePath]);

  useEffect(() => {
    return () => {
      if (imagePathRef.current) clearCachedShareFile(imagePathRef.current);
    };
  }, []);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      readGeminiApiKey()
        .then((k) => {
          if (active) setHasGeminiKey(Boolean(k));
        })
        .catch(() => {});
      return () => {
        active = false;
      };
    }, []),
  );

  const applyParsed = useCallback((parsed: ParsedReceipt) => {
    setShopDraft(parsed.shopName ?? "");
    setTemplateVersion(parsed.templateVersion);
    setUpiRef(parsed.upiRef);
    setDraftLines(toDraftLines(parsed));
    setDiscountText(paiseToText(parsed.discountPaise));
    setRefundText(paiseToText(parsed.refundPaise));
    setGrandTotalText(paiseToText(parsed.grandTotalPaise));
    setSelectedPaymentId(null);
    setManualEdited(false);
    setError(undefined);
  }, []);

  const applyOcrPayload = useCallback(
    (res: PendingSharePayload) => {
      if (imagePathRef.current && imagePathRef.current !== res.imagePath) {
        clearCachedShareFile(imagePathRef.current);
      }
      setImagePath(res.imagePath ?? "");
      setOcrError(Boolean(res.ocrError));
      setSourceBadge("ocr");
      setRawText(res.text);
      setSubmissionKey(Crypto.randomUUID());
      submissionTimestampRef.current = null;
      applyParsed(parseReceiptText(res.text));
    },
    [applyParsed],
  );

  useEffect(() => {
    let active = true;
    listQaOcrFixtures()
      .then((list) => {
        if (active && list.length > 0) setQaFixtures(list);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const runQaFixture = useCallback(
    async (filename: string) => {
      setScanning(true);
      setError(undefined);
      try {
        const res = await runOcrOnQaFixture(filename);
        if (!res) {
          setOcrError(true);
          setError(`QA fixture not found: ${filename}`);
          return;
        }
        applyOcrPayload(res);
      } catch {
        setOcrError(true);
        setError(`Couldn't run OCR on QA fixture ${filename}`);
      } finally {
        setScanning(false);
      }
    },
    [applyOcrPayload],
  );

  // Sync incoming share parameters cleanly
  useEffect(() => {
    const t = setTimeout(() => {
      if (params.qaFixture) {
        void runQaFixture(params.qaFixture);
        return;
      }
      const incoming = params.text ?? "";
      setRawText(incoming);
      setImagePath(params.imagePath ?? "");
      setOcrError(params.ocrError === "1");
      setSourceBadge(params.hadImage === "1" ? "ocr" : "none");
      setSubmissionKey(Crypto.randomUUID());
      submissionTimestampRef.current = null;
      savingRef.current = false;
      setSaving(false);
      applyParsed(parseReceiptText(incoming));
    }, 0);
    return () => {
      clearTimeout(t);
    };
  }, [params.text, params.imagePath, params.hadImage, params.ocrError, params.shareSeq, params.qaFixture, applyParsed, runQaFixture]);

  const handleTextChange = (nextText: string) => {
    setRawText(nextText);
    setSourceBadge("manual");
    if (!manualEdited) applyParsed(parseReceiptText(nextText));
  };

  const itemsSubtotalPaise = useMemo(
    () => draftLines.filter((l) => !l.isFee).reduce((s, l) => s + (parseRupees(l.amountText) ?? 0), 0),
    [draftLines],
  );
  const feesPaise = useMemo(
    () => draftLines.filter((l) => l.isFee).reduce((s, l) => s + (parseRupees(l.amountText) ?? 0), 0),
    [draftLines],
  );
  const discountPaise = parseRupees(discountText) ?? 0;
  const refundPaise = parseRupees(refundText) ?? 0;
  const totalDeductionsPaise = discountPaise + refundPaise;
  const lineSumPaise = itemsSubtotalPaise + feesPaise;
  const netCalculatedPaise = Math.max(0, lineSumPaise - totalDeductionsPaise);
  const grandTotalPaise = parseRupees(grandTotalText) ?? null;
  const discrepancyPaise = grandTotalPaise !== null && draftLines.length > 0 ? grandTotalPaise - netCalculatedPaise : 0;

  const candidates = useQuery(
    (d) =>
      grandTotalPaise || upiRef
        ? findMatchingPaymentsForReceipt(d, grandTotalPaise ?? 0, shopDraft.trim() || null, upiRef, now)
        : [],
    [grandTotalPaise, shopDraft, upiRef, now],
  );

  const selectedCandidate = candidates.find((c) => c.id === selectedPaymentId) ?? null;

  async function pickScreenshot() {
    setError(undefined);
    setAiError(undefined);
    setScanning(true);
    try {
      const res = await pickImageAndOcr();
      if (!res) return;
      applyOcrPayload(res);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    } catch {
      setOcrError(true);
      setError("Couldn't open that image. Paste the order text or enter by hand.");
    } finally {
      setScanning(false);
    }
  }

  async function runGeminiFallback() {
    if (aiBusy) return;
    setAiError(undefined);
    setAiBusy(true);
    try {
      const key = await readGeminiApiKey();
      if (!key) throw new Error("Add your Gemini API key in Settings first.");
      const imgPayload = imagePath ? await readCachedImageForAi(imagePath) : null;
      const aiParsed = await extractReceiptWithGemini({
        apiKey: key,
        ocrText: rawText,
        imageBase64: imgPayload?.base64 ?? null,
        imageMimeType: imgPayload?.mimeType ?? null,
      });
      setSourceBadge("ai");
      applyParsed(aiParsed);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    } catch (e) {
      // Preserve existing local OCR draft on any failure
      setAiError(e instanceof Error ? e.message : "Gemini couldn't read that receipt. Your local draft is kept.");
    } finally {
      setAiBusy(false);
    }
  }

  function clearImage() {
    clearCachedShareFile(imagePath);
    setImagePath("");
    setOcrError(false);
  }

  function markManual() {
    setManualEdited(true);
    setSourceBadge("manual");
  }

  function updateLineName(key: string, name: string) {
    markManual();
    setDraftLines((prev) => prev.map((l) => (l.key === key ? { ...l, name } : l)));
  }

  function updateLineQty(key: string, delta: number) {
    markManual();
    setDraftLines((prev) => prev.map((l) => (l.key === key ? { ...l, qty: Math.max(1, l.qty + delta) } : l)));
  }

  function updateLineAmount(key: string, amountText: string) {
    markManual();
    setDraftLines((prev) => prev.map((l) => (l.key === key ? { ...l, amountText } : l)));
  }

  function removeLine(key: string) {
    markManual();
    setDraftLines((prev) => prev.filter((l) => l.key !== key));
  }

  function addCustomLine(name = "", amountText = "") {
    markManual();
    setDraftLines((prev) => [
      ...prev,
      {
        key: `extra-${Date.now()}-${prev.length}`,
        name,
        qty: 1,
        amountText,
        isFee: false,
      },
    ]);
  }

  function addRemainingAsOther() {
    if (discrepancyPaise <= 0) return;
    addCustomLine("Other", paiseToText(discrepancyPaise));
  }

  function save() {
    if (savingRef.current) return;
    setError(undefined);

    const parsedLines = draftLines.map((l) => ({
      name: l.name.trim(),
      qty: l.qty,
      amountPaise: parseRupees(l.amountText) ?? 0,
    }));

    if (parsedLines.some((l) => !l.name || l.amountPaise <= 0)) {
      return setError("Every listed item must have a name and amount above zero.");
    }

    const writeNow = Date.now();

    if (selectedCandidate) {
      if (!parsedLines.length) {
        return setError("Add or scan at least one item line to attach to this payment.");
      }
      if (netCalculatedPaise !== selectedCandidate.amountPaise) {
        return setError(
          `Items minus discounts and refunds equal ${formatINR(netCalculatedPaise)}, which differs from the ${formatINR(selectedCandidate.amountPaise)} payment. Edit amounts before attaching.`,
        );
      }
      savingRef.current = true;
      setSaving(true);
      try {
        mutate((d) => {
          attachReceiptToPayment(d, selectedCandidate.id, parsedLines, writeNow, {
            discountPaise: totalDeductionsPaise,
            upiRef,
          });
          dispatchPendingAlerts(d, writeNow);
        });
        clearCachedShareFile(imagePathRef.current);
        imagePathRef.current = "";
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        notify(`Attached ${parsedLines.length} items to ${selectedCandidate.shopName ?? "payment"}`);
        router.replace("/");
      } catch (e) {
        setError(e instanceof InputError ? e.message : "Could not attach items to that payment.");
      } finally {
        savingRef.current = false;
        setSaving(false);
      }
      return;
    }

    if (candidates.some(c => (upiRef && c.upiRef === upiRef) ||
      (!upiRef && c.shopName?.trim().toLowerCase() === shopDraft.trim().toLowerCase() &&
       Math.abs(c.occurredAt - now) <= 600_000))) {
      return setError("A matching payment exists. Select it above to attach the order.");
    }
    if (!grandTotalPaise) {
      return setError("Enter the grand total paid, or tap 'Enter by hand'.");
    }
    if (!shopDraft.trim()) {
      return setError("Enter the shop or app name.");
    }
    if (parsedLines.length === 0 && refundPaise > 0) {
      return setError("Refund receipts can be matched to a payment above or logged via Enter by hand.");
    }
    if (parsedLines.length > 0 && netCalculatedPaise !== grandTotalPaise) {
      return setError(
        `Items minus discounts and refunds equal ${formatINR(netCalculatedPaise)} vs ${formatINR(grandTotalPaise)} grand total. Correct the amounts before saving.`,
      );
    }

    savingRef.current = true;
    setSaving(true);
    try {
      const existingByRef = upiRef ? findPaymentByUpiRef(db, upiRef) : null;
      if (existingByRef) {
        setError(`A payment with UPI Ref ${upiRef} is already recorded. Select it above to attach items instead.`);
        savingRef.current = false;
        setSaving(false);
        return;
      }

      const submittedAt = (submissionTimestampRef.current ??= writeNow);
      const noteParts = [
        upiRef ? `UTR ${upiRef}` : null,
        refundPaise > 0 ? `Refund ${formatINR(refundPaise)}` : null,
      ].filter(Boolean);
      mutate((d) => {
        savePayment(
          d,
          {
            amountPaise: grandTotalPaise,
            discountPaise: totalDeductionsPaise,
            upiRef,
            idempotencyKey: submissionKey,
            source: "share",
            shopName: shopDraft.trim(),
            upiApp: "other",
            occurredAt: submittedAt,
            lines: parsedLines.map((l) => ({ itemName: l.name, qty: l.qty, amountPaise: l.amountPaise })),
            note: noteParts.length ? noteParts.join(" · ") : undefined,
          },
          writeNow,
        );
        dispatchPendingAlerts(d, writeNow);
      });
      clearCachedShareFile(imagePathRef.current);
      imagePathRef.current = "";
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      notify(`Saved ${formatINR(grandTotalPaise)} at ${shopDraft.trim()}`);
      router.replace("/");
    } catch (e) {
      savingRef.current = false;
      setSaving(false);
      setError(e instanceof InputError ? e.message : "Could not save this receipt.");
    }
  }

  const unreadableScreenshot = ocrError || (Boolean(imagePath) && !rawText.trim());
  const showGemini = aiEnabled && hasGeminiKey && (Boolean(imagePath) || Boolean(rawText.trim()));

  return (
    <Screen title="Read receipt" showSettings={false} bottomInset={false}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerClassName="gap-4 px-5 pt-2 pb-8">
        <Section title="Screenshot or order text">
          <View className="flex-row items-center justify-between gap-2">
            {shareOcrAvailable() ? (
              <Button variant="secondary" size="md" loading={scanning} onPress={pickScreenshot} className="flex-1">
                {scanning ? "Reading screenshot…" : imagePath ? "Pick another screenshot" : "Pick a screenshot"}
              </Button>
            ) : (
              <Text variant="caption" className="flex-1">
                Paste text from Zepto, Blinkit, Swiggy, Zomato, or a UPI app.
              </Text>
            )}
            {sourceBadge !== "none" && (
              <View className="rounded-pill bg-lime-soft px-3 py-1.5">
                <Text variant="label" className="text-neem">
                  {sourceBadge === "ocr" ? "Scanned on phone" : sourceBadge === "ai" ? "Gemini draft" : "Edited"}
                </Text>
              </View>
            )}
          </View>

          {qaFixtures.length > 0 && (
            <View className="flex-row flex-wrap gap-2">
              {qaFixtures.map((name) => (
                <Chip key={name} label={name} onPress={() => void runQaFixture(name)} />
              ))}
            </View>
          )}

          {Boolean(imagePath) && (
            <View className="gap-2">
              <View className="overflow-hidden rounded-input border border-border bg-surface-muted">
                <ExpoImage
                  source={{ uri: `file://${imagePath}` }}
                  contentFit="contain"
                  style={{ width: "100%", height: 150 }}
                  accessibilityLabel="Shared receipt screenshot"
                />
              </View>
              <Button variant="tertiary" size="md" className="self-start" onPress={clearImage}>
                Remove image
              </Button>
            </View>
          )}

          {unreadableScreenshot && (
            <Card className="gap-2 bg-haldi-soft">
              <Text variant="body-strong">
                {ocrError ? "On-device text reader failed for that image" : "Couldn't read text from that screenshot"}
              </Text>
              <Text variant="caption">
                Your screenshot is still shown above. Type the summary below, try Gemini fallback if enabled, or enter
                by hand.
              </Text>
            </Card>
          )}

          <TextInput
            accessibilityLabel="Receipt or order text"
            placeholder={"e.g.\nZepto\n2 x Milk ₹54\nBread ₹45\nDelivery fee ₹25\nDiscount -₹15\nGrand Total ₹109"}
            placeholderTextColor={colors.textFaint}
            multiline
            numberOfLines={5}
            value={rawText}
            onChangeText={handleTextChange}
            className={cn(inputClass, "min-h-28 py-3")}
            textAlignVertical="top"
          />

          {manualEdited && Boolean(rawText.trim()) && (
            <Button
              variant="tertiary"
              size="md"
              className="self-start"
              onPress={() => applyParsed(parseReceiptText(rawText))}
            >
              Re-read edited text
            </Button>
          )}

          {showGemini && (
            <View className="gap-1.5">
              <Button variant="secondary" size="md" loading={aiBusy} onPress={runGeminiFallback}>
                {aiBusy ? "Reading with Gemini…" : "Improve with Gemini"}
              </Button>
              <Text variant="caption">Uses your saved key. Only this receipt is sent to Google.</Text>
              {aiError && <Text className="text-label text-sindoor">{aiError}</Text>}
            </View>
          )}
        </Section>

        <View>
          <View className="gap-4 rounded-t-card bg-surface p-5">
            <View className="flex-row items-center justify-between gap-2">
              <Text variant="heading">Receipt breakdown</Text>
              <Text variant="caption">{templateVersion}</Text>
            </View>

            <View className="flex-row gap-3">
              <View className="flex-1">
                <Input
                  label="Shop or app"
                  placeholder="e.g. Zepto"
                  value={shopDraft}
                  onChangeText={(t) => {
                    markManual();
                    setShopDraft(t);
                  }}
                  maxLength={120}
                />
              </View>
              <View className="w-32">
                <Input
                  label="Grand total (₹)"
                  placeholder="0"
                  keyboardType="decimal-pad"
                  value={grandTotalText}
                  onChangeText={(t) => {
                    markManual();
                    setGrandTotalText(t);
                  }}
                />
              </View>
            </View>

            <View className="flex-row items-end gap-3">
              <View className="flex-1">
                <Input
                  label="Discount (₹)"
                  placeholder="0"
                  keyboardType="decimal-pad"
                  value={discountText}
                  onChangeText={(t) => {
                    markManual();
                    setDiscountText(t);
                  }}
                />
              </View>
              <View className="flex-1">
                <Input
                  label="Refund (₹)"
                  placeholder="0"
                  keyboardType="decimal-pad"
                  value={refundText}
                  onChangeText={(t) => {
                    markManual();
                    setRefundText(t);
                  }}
                />
              </View>
            </View>
            {upiRef ? <Text variant="caption">UPI Ref: {upiRef}</Text> : null}

            <View className="gap-2">
              <View className="flex-row items-center justify-between">
                <Text variant="label" className="text-text-muted">
                  Extracted items &amp; fees
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Add receipt item"
                  hitSlop={8}
                  onPress={() => addCustomLine()}
                  className="rounded-pill flex-row items-center gap-1 px-2.5 py-1.5 active:bg-surface-muted"
                >
                  <Plus size={14} className="text-neem" />
                  <Text variant="label" className="text-neem">
                    Add item
                  </Text>
                </Pressable>
              </View>

              {draftLines.map((l) => (
                <View key={l.key} className="gap-2 border-b border-border py-2">
                  <View className="flex-row items-center gap-2">
                    <TextInput
                      accessibilityLabel={`Item name ${l.name || "row"}`}
                      placeholder="Item name"
                      placeholderTextColor={colors.textFaint}
                      value={l.name}
                      onChangeText={(t) => updateLineName(l.key, t)}
                      className={cn(inputClass, "min-h-11 flex-1 px-3")}
                      maxLength={60}
                    />
                    <TextInput
                      accessibilityLabel={`Amount for ${l.name || "item"}`}
                      placeholder="0"
                      placeholderTextColor={colors.textFaint}
                      keyboardType="decimal-pad"
                      value={l.amountText}
                      onChangeText={(t) => updateLineAmount(l.key, t)}
                      className={cn(inputClass, "min-h-11 w-24 px-3 text-right")}
                    />
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Remove ${l.name || "item"}`}
                      hitSlop={8}
                      onPress={() => removeLine(l.key)}
                      className="h-11 w-11 items-center justify-center rounded-full active:bg-surface-muted"
                    >
                      <X size={16} className="text-text-muted" />
                    </Pressable>
                  </View>
                  <View className="flex-row items-center justify-between">
                    <Text variant="caption">{l.isFee ? "Fee / charge" : "Item"}</Text>
                    <View className="flex-row items-center gap-2">
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Decrease quantity for ${l.name || "item"}`}
                        hitSlop={6}
                        onPress={() => updateLineQty(l.key, -1)}
                        className="h-8 w-8 items-center justify-center rounded-full border border-border active:bg-surface-muted"
                      >
                        <Text variant="body-strong">-</Text>
                      </Pressable>
                      <Text variant="label" style={{ fontVariant: ["tabular-nums"] }}>
                        Qty {l.qty}
                      </Text>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`Increase quantity for ${l.name || "item"}`}
                        hitSlop={6}
                        onPress={() => updateLineQty(l.key, 1)}
                        className="h-8 w-8 items-center justify-center rounded-full border border-border active:bg-surface-muted"
                      >
                        <Text variant="body-strong">+</Text>
                      </Pressable>
                    </View>
                  </View>
                </View>
              ))}
            </View>

            <View className="gap-1.5 rounded-input bg-surface-muted p-3">
              <SummaryLine label="Items subtotal" paise={itemsSubtotalPaise} />
              <SummaryLine label="Fees & charges" paise={feesPaise} />
              <SummaryLine label="Discounts" paise={discountPaise} negative />
              {refundPaise > 0 && <SummaryLine label="Refunds" paise={refundPaise} negative />}
              <View className="mt-1 border-t border-border pt-2">
                <SummaryLine label="Grand total" paise={grandTotalPaise ?? 0} strong />
              </View>
            </View>

            {discrepancyPaise !== 0 && (
              <Card className="gap-2 bg-haldi-soft">
                <Text variant="body-strong">
                  {discrepancyPaise > 0
                    ? `${formatINR(discrepancyPaise)} unaccounted vs grand total`
                    : `${formatINR(Math.abs(discrepancyPaise))} higher than grand total`}
                </Text>
                <Text variant="caption">
                  Extracted item prices were kept exact. Edit an item amount, update the grand total, or balance it
                  explicitly.
                </Text>
                {discrepancyPaise > 0 && (
                  <Button variant="secondary" size="md" onPress={addRemainingAsOther}>
                    Add {formatINR(discrepancyPaise)} as Other
                  </Button>
                )}
              </Card>
            )}

            {candidates.length > 0 && (
              <View className="gap-2" accessibilityRole="radiogroup">
                <Text variant="label" className="text-text-muted">
                  Matching payments (last 24h · optional)
                </Text>
                {candidates.map((c) => {
                  const chosen = selectedPaymentId === c.id;
                  const exactRef = Boolean(upiRef && c.upiRef === upiRef);
                  return (
                    <Pressable
                      key={c.id}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: chosen }}
                      onPress={() => {
                        markManual();
                        setSelectedPaymentId(chosen ? null : c.id);
                      }}
                      className={cn(
                        "min-h-14 flex-row items-center gap-3 rounded-input border px-3 py-2.5",
                        chosen ? "border-neem bg-lime-soft" : "border-border bg-surface",
                      )}
                    >
                      <View className="flex-1 gap-0.5">
                        <Text variant="body-strong" numberOfLines={1}>
                          {c.shopName ?? "Payment"} · {formatINR(c.amountPaise)}
                        </Text>
                        <Text variant="caption">
                          {dayLabel(istDayKey(c.occurredAt), now)}, {formatTime(c.occurredAt)}
                          {exactRef ? " · Exact UPI ref match" : c.status === "untagged" ? " · Untagged" : " · Tagged"}
                        </Text>
                      </View>
                      {chosen && <Check size={18} className="text-neem" />}
                    </Pressable>
                  );
                })}
              </View>
            )}
          </View>
          <ReceiptEdge />
        </View>
      </ScrollView>

      <View className="gap-2 border-t border-border bg-canvas px-5 pt-3" style={{ paddingBottom: insets.bottom + 12 }}>
        {error && (
          <Text className="text-label text-sindoor" accessibilityRole="alert">
            {error}
          </Text>
        )}
        <Button size="lg" loading={saving} disabled={saving || (!grandTotalPaise && !selectedCandidate)} onPress={save}>
          {selectedCandidate ? "Attach to selected payment" : "Save new payment"}
        </Button>
        <Button
          variant="tertiary"
          size="md"
          onPress={() => {
            clearCachedShareFile(imagePathRef.current);
            imagePathRef.current = "";
            router.replace("/");
            openAdd({ amountPaise: grandTotalPaise });
          }}
        >
          Enter by hand
        </Button>
      </View>
    </Screen>
  );
}

function SummaryLine({
  label,
  paise,
  strong = false,
  negative = false,
}: {
  label: string;
  paise: number;
  strong?: boolean;
  negative?: boolean;
}) {
  return (
    <View className="flex-row items-center justify-between">
      <Text variant={strong ? "body-strong" : "caption"}>{label}</Text>
      <Text
        variant={strong ? "body-strong" : "label"}
        style={{ fontVariant: ["tabular-nums"] }}
        className={negative && paise > 0 ? "text-credit" : undefined}
      >
        {negative && paise > 0 ? `-${formatINR(paise)}` : formatINR(paise)}
      </Text>
    </View>
  );
}

export default function ShareReceiptScreen() {
  if (BETA_FEATURES.receiptShareOcr) return <ShareReceiptDevelopmentScreen />;

  return (
    <Screen title="Receipt import" showSettings={false}>
      <View className="gap-3 px-5">
        <Text>
          Receipt screenshots and order-text parsing aren&apos;t included in this Kharcha release. You can add the
          payment by hand from Home.
        </Text>
        <Button variant="secondary" onPress={() => router.replace("/")}>
          Go to Home
        </Button>
      </View>
    </Screen>
  );
}
