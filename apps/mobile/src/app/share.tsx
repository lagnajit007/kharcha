import { useEffect, useMemo, useState } from "react";
import { ScrollView, TextInput, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import * as Haptics from "expo-haptics";
import { useDb, useQuery } from "@/db/provider";
import { attachReceiptToPayment, findMatchingPaymentForReceipt, savePayment } from "@/db/repo";
import { parseReceiptText } from "@/capture/parse/receipt";
import { formatINR } from "@/lib/money";
import { dayLabel, formatTime, istDayKey } from "@/lib/days";
import { useNow } from "@/hooks/use-now";
import { usePaymentsUi } from "@/components/payments/payments-ui";
import { Money } from "@/components/ui/money";
import { Button, Chip, Section, Text, inputClass } from "@/components/ui/primitives";
import { Screen } from "@/components/ui/screen";
import { useThemeColors } from "@/components/ui/theme";

/**
 * Shared receipt / pasted order parser (PRD D1, D3, D4).
 * Reads order summary or UPI receipt text locally, matches a recent payment by amount/time/merchant,
 * or creates a new tagged payment with quantities intact.
 */
export default function ShareReceiptScreen() {
  const { text: paramText } = useLocalSearchParams<{ text?: string }>();
  const { mutate } = useDb();
  const { notify } = usePaymentsUi();
  const colors = useThemeColors();
  const now = useNow();
  const [text, setText] = useState(paramText ?? "");
  const [shopOverride, setShopOverride] = useState("");
  const [mode, setMode] = useState<"attach" | "new">("attach");
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (!paramText) return;
    const t = setTimeout(() => setText(paramText), 0);
    return () => clearTimeout(t);
  }, [paramText]);

  const parsed = useMemo(() => parseReceiptText(text), [text]);
  const shopName = shopOverride.trim() || parsed.shopName || "";
  const match = useQuery(
    (db) =>
      parsed.totalPaise
        ? findMatchingPaymentForReceipt(db, parsed.totalPaise, shopName || null, parsed.upiRef, now)
        : null,
    [parsed.totalPaise, shopName, parsed.upiRef, now],
  );

  function apply() {
    setError(undefined);
    if (!parsed.lines.length && !parsed.totalPaise) {
      return setError("Paste an order summary with prices or a total.");
    }

    if (match && mode === "attach" && parsed.lines.length > 0) {
      mutate((db) => attachReceiptToPayment(db, match.id, parsed.lines, now));
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      notify(`Attached ${parsed.lines.length} items to ${match.shopName ?? "payment"}`);
      router.replace("/");
      return;
    }

    if (!parsed.totalPaise) return setError("Could not find a total amount in that text.");
    if (!shopName) return setError("Enter the shop or app name");
    const lines = parsed.lines.length
      ? parsed.lines.map((l) => ({ itemName: l.name, qty: l.qty, amountPaise: l.amountPaise }))
      : [];
    mutate((db) =>
      savePayment(
        db,
        {
          amountPaise: parsed.totalPaise!,
          shopName,
          upiApp: "other",
          lines,
          note: parsed.upiRef ? `UTR ${parsed.upiRef}` : undefined,
        },
        now,
      ),
    );
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    notify(`Saved ${formatINR(parsed.totalPaise)} at ${shopName}`);
    router.replace("/");
  }

  return (
    <Screen title="Read receipt text" showSettings={false}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerClassName="gap-3 px-4 pb-12">
        <Section title="Order or payment text">
          <Text variant="caption">
            Share from Zepto, Blinkit, Swiggy, Zomato or a UPI app, or paste any receipt summary below. Everything stays
            on this phone.
          </Text>
          <TextInput
            accessibilityLabel="Receipt or order text"
            placeholder={"e.g.\nZepto\n2 x Milk ₹54\nBread ₹45\nGrand Total ₹99"}
            placeholderTextColor={colors.textFaint}
            multiline
            numberOfLines={6}
            value={text}
            onChangeText={setText}
            className={`${inputClass} min-h-32 py-3`}
            textAlignVertical="top"
          />
        </Section>

        {(parsed.totalPaise !== null || parsed.lines.length > 0) && (
          <Section title="What Kharcha found">
            <View className="flex-row items-baseline justify-between">
              <Text variant="body-strong">{shopName || "Unknown shop"}</Text>
              {parsed.totalPaise ? <Money paise={parsed.totalPaise} size="title" /> : null}
            </View>
            {parsed.lines.map((l, idx) => (
              <View
                key={`${l.name}-${idx}`}
                className="flex-row items-center justify-between border-b border-border py-2"
              >
                <Text className="flex-1 pr-2" numberOfLines={1}>
                  {l.name}
                  {l.qty > 1 ? ` ×${l.qty}` : ""}
                </Text>
                <Money paise={l.amountPaise} />
              </View>
            ))}

            {!parsed.shopName && (
              <TextInput
                accessibilityLabel="Shop name"
                placeholder="Shop name (e.g. Zepto)"
                placeholderTextColor={colors.textFaint}
                value={shopOverride}
                onChangeText={setShopOverride}
                className={inputClass}
              />
            )}

            {match && parsed.lines.length > 0 && (
              <View className="gap-2 rounded-input bg-lime-soft p-3">
                <Text variant="body-strong">
                  Matches {match.shopName ?? "payment"} · {formatINR(match.amountPaise)}
                </Text>
                <Text variant="caption">
                  {dayLabel(istDayKey(match.occurredAt), now)}, {formatTime(match.occurredAt)}
                </Text>
                <View className="flex-row gap-2">
                  <Chip
                    label="Attach items to this payment"
                    selected={mode === "attach"}
                    onPress={() => setMode("attach")}
                  />
                  <Chip label="Save as new" selected={mode === "new"} onPress={() => setMode("new")} />
                </View>
              </View>
            )}
          </Section>
        )}

        {error && <Text className="text-label text-sindoor">{error}</Text>}

        <Button size="md" onPress={apply} disabled={!text.trim()}>
          {match && mode === "attach" && parsed.lines.length > 0 ? "Attach items" : "Save payment"}
        </Button>
      </ScrollView>
    </Screen>
  );
}
