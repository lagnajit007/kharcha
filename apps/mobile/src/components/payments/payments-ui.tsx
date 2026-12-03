import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Alert, Dimensions, Pressable, View } from "react-native";
import { router, useSegments } from "expo-router";
import {
  BottomSheetBackdrop,
  BottomSheetModal,
  BottomSheetScrollView,
  type BottomSheetBackgroundProps,
} from "@gorhom/bottom-sheet";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, { FadeInDown, FadeOutDown } from "react-native-reanimated";
import { Pencil } from "@/components/ui/icons";
import { MOTION, useMotionDuration } from "@/components/ui/motion";
import { useDb, useQuery } from "@/db/provider";
import {
  confirmTransferPair,
  deletePayment,
  getPayment,
  markPaidForOther,
  matchingOwedForCredit,
  setPaymentKind,
  settleOwedPayment,
  unsettleOwedPayment,
  type PaymentRow,
} from "@/db/repo";
import { formatINR } from "@/lib/money";
import { dayLabel, formatTime, istDayKey } from "@/lib/days";
import { appLabel, itemEmoji } from "@/lib/starter";
import { Money } from "@/components/ui/money";
import { Button, Card, Text } from "@/components/ui/primitives";
import { MerchantAvatar } from "@/components/kharcha/merchant-avatar";
import { OwedForm } from "@/components/kharcha/owed-form";
import { TagSheet, type TagActionOffer } from "@/components/kharcha/tag-sheet";
import { PaymentForm } from "./payment-sheet";
import { useNow } from "@/hooks/use-now";

type Ctx = {
  openAdd: (prefill?: { amountPaise?: number | null }) => void;
  openEdit: (p: PaymentRow) => void;
  openDuplicate: (p: PaymentRow) => void;
  /** Untagged spends open "What was this payment for?"; everything else opens the detail sheet. */
  openDetail: (p: PaymentRow) => void;
  openTag: (p: PaymentRow) => void;
  openTagById: (id: number) => void;
  sheetOpen: boolean;
  /** Snackbar with optional Undo (UX-PRINCIPLES §6) and optional quick action (e.g. Auto-tag). */
  notify: (message: string, undo?: () => void, action?: TagActionOffer) => void;
};
const PaymentsUiContext = createContext<Ctx>({
  openAdd: () => {},
  openEdit: () => {},
  openDuplicate: () => {},
  openDetail: () => {},
  openTag: () => {},
  openTagById: () => {},
  sheetOpen: false,
  notify: () => {},
});

/** Any screen can open quick add, a payment's detail, the tag sheet, or show a snackbar. */
export const usePaymentsUi = () => useContext(PaymentsUiContext);

const UNDO_MS = 5000;

const backdrop = (props: React.ComponentProps<typeof BottomSheetBackdrop>) => (
  <BottomSheetBackdrop {...props} appearsOnIndex={0} disappearsOnIndex={-1} />
);

/** Sheets follow DESIGN.md §4 & Redesign §10: clean white surface, 28 dp top corners, Android drag handle. */
const surfaceBackground = ({ style }: BottomSheetBackgroundProps) => (
  <View style={style} className="rounded-t-sheet bg-surface" />
);
const handle = () => (
  <View className="items-center rounded-t-sheet bg-surface py-3">
    <View className="h-1 w-10 rounded-full bg-border" />
  </View>
);
const sheetChrome = { backdropComponent: backdrop, backgroundComponent: surfaceBackground, handleComponent: handle };
const MAX_SHEET_HEIGHT = Math.round(Dimensions.get("window").height * 0.88);

const isUntaggedSpend = (p: PaymentRow) => p.status === "untagged" && p.direction === "debit" && p.kind === "spend";

export function PaymentsUiProvider({ children }: { children: ReactNode }) {
  const formRef = useRef<BottomSheetModal>(null);
  const detailRef = useRef<BottomSheetModal>(null);
  const tagRef = useRef<BottomSheetModal>(null);
  const insets = useSafeAreaInsets();
  const segments = useSegments();
  const toastMs = useMotionDuration(MOTION.dismissMs);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<PaymentRow | null>(null);
  const [duplicate, setDuplicate] = useState<PaymentRow | null>(null);
  const [prefill, setPrefill] = useState<number | null>(null);
  const [formKey, setFormKey] = useState(0);
  const [detailId, setDetailId] = useState<number | null>(null);
  const [tagId, setTagId] = useState<number | null>(null);
  const [toast, setToast] = useState<{
    message: string;
    undo?: () => void;
    action?: TagActionOffer;
    key: number;
  } | null>(null);
  const sheetOpen = formOpen || detailId !== null || tagId !== null;
  const inTabs = segments[0] === "(tabs)";
  const toastBottom = inTabs ? Math.max(insets.bottom, 6) + 80 : Math.max(insets.bottom, 12) + 12;

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), UNDO_MS);
    return () => clearTimeout(t);
  }, [toast]);

  const notify = useCallback(
    (message: string, undo?: () => void, action?: TagActionOffer) =>
      setToast({ message, undo, action, key: Date.now() }),
    [],
  );

  const openAdd = useCallback((opts?: { amountPaise?: number | null }) => {
    setEditing(null);
    setDuplicate(null);
    setPrefill(opts?.amountPaise ?? null);
    setFormKey((k) => k + 1);
    formRef.current?.present();
  }, []);

  const openTagById = useCallback((id: number) => {
    setTagId(id);
    tagRef.current?.present();
  }, []);

  const openTag = useCallback((p: PaymentRow) => openTagById(p.id), [openTagById]);

  const openDetail = useCallback(
    (p: PaymentRow) => {
      if (isUntaggedSpend(p)) return openTag(p);
      setDetailId(p.id);
      detailRef.current?.present();
    },
    [openTag],
  );

  const startEdit = useCallback((p: PaymentRow) => {
    detailRef.current?.dismiss();
    tagRef.current?.dismiss();
    setDuplicate(null);
    setEditing(p);
    setFormKey((k) => k + 1);
    formRef.current?.present();
  }, []);

  const openDuplicate = useCallback((p: PaymentRow) => {
    detailRef.current?.dismiss();
    tagRef.current?.dismiss();
    setEditing(null);
    setPrefill(null);
    setDuplicate(p);
    setFormKey((k) => k + 1);
    formRef.current?.present();
  }, []);

  return (
    <PaymentsUiContext.Provider
      value={{ openAdd, openEdit: startEdit, openDuplicate, openDetail, openTag, openTagById, sheetOpen, notify }}
    >
      {children}

      <BottomSheetModal
        ref={formRef}
        snapPoints={["92%"]}
        enableDynamicSizing={false}
        {...sheetChrome}
        onChange={(idx) => setFormOpen(idx >= 0)}
        keyboardBehavior="interactive"
        android_keyboardInputMode="adjustResize"
      >
        <PaymentForm
          key={formKey}
          editing={editing}
          duplicate={duplicate}
          prefillAmountPaise={prefill}
          onDone={(message) => {
            formRef.current?.dismiss();
            notify(message);
          }}
          onPasteReceipt={() => {
            formRef.current?.dismiss();
            router.push("/share");
          }}
        />
      </BottomSheetModal>

      <BottomSheetModal
        ref={tagRef}
        enableDynamicSizing
        maxDynamicContentSize={MAX_SHEET_HEIGHT}
        {...sheetChrome}
        keyboardBehavior="interactive"
        android_keyboardInputMode="adjustResize"
        onDismiss={() => setTagId(null)}
      >
        <TagSheetHost
          paymentId={tagId}
          onTagged={(message, undo, action) => {
            tagRef.current?.dismiss();
            notify(message, undo, action);
          }}
          onDetails={(p) => startEdit(p)}
        />
      </BottomSheetModal>

      <BottomSheetModal
        ref={detailRef}
        enableDynamicSizing
        maxDynamicContentSize={MAX_SHEET_HEIGHT}
        {...sheetChrome}
        onDismiss={() => setDetailId(null)}
      >
        {detailId !== null && (
          <PaymentDetail
            id={detailId}
            onEdit={startEdit}
            onNotify={(message, undo) => {
              detailRef.current?.dismiss();
              notify(message, undo);
            }}
            onDeleted={(message) => {
              detailRef.current?.dismiss();
              notify(message);
            }}
          />
        )}
      </BottomSheetModal>

      {toast && (
        <Animated.View
          key={toast.key}
          entering={toastMs > 0 ? FadeInDown.duration(toastMs) : undefined}
          exiting={toastMs > 0 ? FadeOutDown.duration(toastMs) : undefined}
          accessibilityLiveRegion="polite"
          style={{ bottom: toastBottom }}
          className="absolute left-5 right-5 min-h-12 flex-row items-center gap-3 rounded-input bg-hero px-4 py-3"
        >
          <Text className="flex-1 text-on-hero">{toast.message}</Text>
          {toast.action && (
            <Pressable
              accessibilityRole="button"
              hitSlop={12}
              onPress={() => {
                toast.action?.onPress();
                setToast(null);
              }}
            >
              <Text variant="label" className="text-lime">
                {toast.action.label}
              </Text>
            </Pressable>
          )}
          {toast.undo && (
            <Pressable
              accessibilityRole="button"
              hitSlop={12}
              onPress={() => {
                toast.undo?.();
                setToast(null);
              }}
            >
              <Text variant="label" className="text-lime">
                Undo
              </Text>
            </Pressable>
          )}
        </Animated.View>
      )}
    </PaymentsUiContext.Provider>
  );
}

function TagSheetHost({
  paymentId,
  onTagged,
  onDetails,
}: {
  paymentId: number | null;
  onTagged: (message: string, undo?: () => void, action?: TagActionOffer) => void;
  onDetails: (p: PaymentRow) => void;
}) {
  const p = useQuery((db) => (paymentId ? getPayment(db, paymentId) : undefined), [paymentId]);
  if (!paymentId || !p) return null;
  return <TagSheet paymentId={paymentId} onTagged={onTagged} onDetails={() => onDetails(p)} />;
}

function PaymentDetail({
  id,
  onEdit,
  onNotify,
  onDeleted,
}: {
  id: number;
  onEdit: (p: PaymentRow) => void;
  onNotify: (message: string, undo?: () => void) => void;
  onDeleted: (message: string) => void;
}) {
  const { mutate } = useDb();
  const insets = useSafeAreaInsets();
  const now = useNow();
  const [owedMode, setOwedMode] = useState(false);
  const p = useQuery((db) => getPayment(db, id), [id]);
  const linked = useQuery(
    (db) => (p?.linkedPaymentId ? getPayment(db, p.linkedPaymentId) : undefined),
    [p?.linkedPaymentId],
  );
  const owedMatches = useQuery(
    (db) => (p?.direction === "credit" ? matchingOwedForCredit(db, p.id) : []),
    [p?.id, p?.direction],
  );
  if (!p) return null;

  // Deleting can't be undone yet (the captured SMS link would be lost), so it keeps a dialog.
  const confirmDelete = () =>
    Alert.alert(
      "Delete this payment?",
      `${formatINR(p.amountPaise)} at ${p.shopName ?? "this payee"} will be removed with its items.`,
      [
        { text: "Keep it", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => {
            mutate((db) => deletePayment(db, p.id));
            onDeleted(`Deleted ${formatINR(p.amountPaise)} at ${p.shopName ?? "payee"}`);
          },
        },
      ],
    );

  return (
    <BottomSheetScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 12) + 12 }}
      contentContainerClassName="gap-5 bg-surface px-5 pb-6"
    >
      <View className="flex-row items-center gap-3">
        <MerchantAvatar merchant={p.merchant} shopId={p.shopId} displayName={p.shopName} size={44} />
        <View className="flex-1 gap-0.5">
          <Text variant="caption" numberOfLines={2}>
            {p.shopName ?? "Payment"} · {dayLabel(istDayKey(p.occurredAt), now)}, {formatTime(p.occurredAt)} ·{" "}
            {p.upiApp ? appLabel(p.upiApp) : (p.accountLabel ?? appLabel(null))}
            {p.source === "sms"
              ? " · from bank SMS"
              : p.source === "notification"
                ? " · from UPI alert"
                : p.source === "share"
                  ? " · from receipt"
                  : ""}
          </Text>
          {p.merchant && (
            <Text variant="caption" numberOfLines={1}>
              {p.merchant.logoUri || p.merchant.bundledKey
                ? [p.merchant.domain, "Logo found"].filter(Boolean).join(" · ")
                : "Local merchant · No logo"}
            </Text>
          )}
          <Money paise={p.amountPaise} size="hero" credit={p.direction === "credit"} />
        </View>
      </View>

        {p.transferPeerId && p.kind === "spend" && (
          <Card className="gap-3">
            <Text variant="body-strong">Moved between your own accounts?</Text>
            <Text variant="caption">
              The same amount left one of your accounts and reached another minutes apart. Transfers aren&apos;t counted
              as spending. Kharcha remembers your answer for these two accounts.
            </Text>
            <View className="flex-row gap-3">
              <Button className="flex-1" size="md" onPress={() => mutate((db) => confirmTransferPair(db, p.id, true))}>
                Yes, a transfer
              </Button>
              <Button
                variant="secondary"
                size="md"
                className="flex-1"
                onPress={() => mutate((db) => confirmTransferPair(db, p.id, false))}
              >
                No
              </Button>
            </View>
          </Card>
        )}
        {p.kind === "self_transfer" && (
          <View className="flex-row items-center justify-between gap-3">
            <Text variant="caption" className="flex-1">
              Transfer between your accounts, not counted as spending.
            </Text>
            <Button variant="tertiary" size="md" onPress={() => mutate((db) => setPaymentKind(db, p.id, "spend"))}>
              Count it
            </Button>
          </View>
        )}
        {p.kind === "refund" && (
          <Text variant="caption">
            {linked
              ? `Refund of ${formatINR(linked.amountPaise)} paid to ${linked.shopName ?? "a payee"}, ${dayLabel(istDayKey(linked.occurredAt), now)}`
              : "Refund"}
          </Text>
        )}
        {(p.kind === "paid_for_other" || p.kind === "reimbursable") && (
          <Card className="flex-row items-center justify-between gap-3 bg-haldi-soft">
            <View className="flex-1 gap-0.5">
              <Text variant="body-strong">
                {p.kind === "reimbursable" ? "Reimbursable" : "Paid for someone else"}
                {p.paidForName ? ` · ${p.paidForName}` : ""}
              </Text>
              <Text variant="caption">
                {p.settledAt ? `Settled ${dayLabel(istDayKey(p.settledAt), now)}` : "Waiting to get paid back"}
              </Text>
            </View>
            <Button
              variant={p.settledAt ? "tertiary" : "secondary"}
              size="md"
              onPress={() => {
                if (p.settledAt) {
                  mutate((db) => unsettleOwedPayment(db, p.id));
                } else {
                  mutate((db) => settleOwedPayment(db, p.id));
                  onNotify("Marked settled", () => mutate((db) => unsettleOwedPayment(db, p.id)));
                }
              }}
            >
              {p.settledAt ? "Reopen" : "Got paid"}
            </Button>
          </Card>
        )}
        {owedMatches.length > 0 && (
          <Card className="gap-2 bg-haldi-soft">
            <Text variant="body-strong">Settling something owed to you?</Text>
            {owedMatches.slice(0, 2).map((o) => (
              <View key={o.id} className="flex-row items-center justify-between gap-2">
                <Text variant="caption" className="flex-1" numberOfLines={1}>
                  {o.paidForName ?? o.shopName ?? "Owed"} · {formatINR(o.amountPaise)}
                </Text>
                <Button
                  variant="secondary"
                  size="md"
                  onPress={() => {
                    mutate((db) => settleOwedPayment(db, o.id));
                    onNotify(`Marked ${formatINR(o.amountPaise)} settled`, () =>
                      mutate((db) => unsettleOwedPayment(db, o.id)),
                    );
                  }}
                >
                  Mark settled
                </Button>
              </View>
            ))}
          </Card>
        )}

        {owedMode ? (
          <OwedForm
            amountPaise={p.amountPaise}
            onCancel={() => setOwedMode(false)}
            onSave={(opts) => {
              mutate((db) => markPaidForOther(db, p.id, opts));
              setOwedMode(false);
              onNotify(opts.personName ? `Tracked as owed by ${opts.personName}` : "Tracked as owed to you");
            }}
          />
        ) : (
          <>
            <View className="gap-1">
              <Text variant="label" className="text-text-muted">
                What it bought
              </Text>
              {p.lines.length ? (
                p.lines.map((l) => (
                  <View key={l.id} className="min-h-12 flex-row items-center justify-between border-b border-border">
                    <Text>
                      {itemEmoji(l.itemName ?? "")} {l.itemName ?? "Item"}
                      {l.qty > 1 ? ` ×${l.qty}` : ""}
                    </Text>
                    <Money paise={l.amountPaise} />
                  </View>
                ))
              ) : (
                <Text variant="caption">No items yet. Tap Edit to add what you bought.</Text>
              )}
              {p.autoRuleId !== null && (
                <Text variant="caption" className="pt-1">
                  Auto-tagged by a rule
                </Text>
              )}
            </View>

            {p.note && (
              <View className="gap-1">
                <Text variant="label" className="text-text-muted">
                  Note
                </Text>
                <Text>{p.note}</Text>
              </View>
            )}

            {(p.rawPayee && p.rawPayee !== p.shopName) || p.rawUpiId ? (
              <View className="gap-1">
                <Text variant="label" className="text-text-muted">
                  From bank message
                </Text>
                <Text variant="caption">{[p.rawPayee, p.rawUpiId].filter(Boolean).join(" · ")}</Text>
              </View>
            ) : null}

            {p.kind === "spend" && p.direction === "debit" && (
              <Button variant="tertiary" size="md" className="self-start" onPress={() => setOwedMode(true)}>
                Paid for someone else
              </Button>
            )}

            <View className="flex-row items-center justify-between">
              <Button variant="destructive" size="md" onPress={confirmDelete}>
                Delete
              </Button>
              <Button
                variant="secondary"
                size="md"
                onPress={() => onEdit(p)}
                icon={<Pencil size={18} className="text-neem" />}
              >
                Edit
              </Button>
            </View>
          </>
        )}
    </BottomSheetScrollView>
  );
}
