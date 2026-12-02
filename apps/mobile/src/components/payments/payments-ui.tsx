import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Alert, Pressable, View } from "react-native";
import {
  BottomSheetBackdrop,
  BottomSheetModal,
  BottomSheetView,
  type BottomSheetBackgroundProps,
} from "@gorhom/bottom-sheet";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, { FadeInDown, FadeOutDown } from "react-native-reanimated";
import { Pencil } from "@/components/ui/icons";
import { useDb, useQuery } from "@/db/provider";
import { confirmTransferPair, deletePayment, getPayment, setPaymentKind, type PaymentRow } from "@/db/repo";
import { formatINR } from "@/lib/money";
import { dayLabel, formatTime, istDayKey } from "@/lib/days";
import { appLabel, itemEmoji } from "@/lib/starter";
import { Money } from "@/components/ui/money";
import { Button, Card, Text } from "@/components/ui/primitives";
import { MerchantAvatar } from "@/components/kharcha/merchant-avatar";
import { ReceiptEdge } from "@/components/kharcha/receipt-edge";
import { TagSheet } from "@/components/kharcha/tag-sheet";
import { PaymentForm } from "./payment-sheet";
import { useNow } from "@/hooks/use-now";

type Ctx = {
  openAdd: (prefill?: { amountPaise?: number | null }) => void;
  /** Untagged spends open "What was it?"; everything else opens the detail sheet. */
  openDetail: (p: PaymentRow) => void;
  openTag: (p: PaymentRow) => void;
  /** Snackbar with an optional Undo (UX-PRINCIPLES §6). */
  notify: (message: string, undo?: () => void) => void;
};
const PaymentsUiContext = createContext<Ctx>({
  openAdd: () => {},
  openDetail: () => {},
  openTag: () => {},
  notify: () => {},
});

/** Any screen can open quick add, a payment's detail, the tag sheet, or show a snackbar. */
export const usePaymentsUi = () => useContext(PaymentsUiContext);

const UNDO_MS = 5000;

const backdrop = (props: React.ComponentProps<typeof BottomSheetBackdrop>) => (
  <BottomSheetBackdrop {...props} appearsOnIndex={0} disappearsOnIndex={-1} />
);

/** Sheets follow DESIGN.md §4: surface, 28 px top corners, soft shadow only on sheets. */
const surfaceBackground = ({ style }: BottomSheetBackgroundProps) => (
  <View style={style} className="rounded-t-sheet bg-surface" />
);
/** Receipt sheets draw their own surface so the torn edge can show the backdrop between its teeth. */
const clearBackground = ({ style }: BottomSheetBackgroundProps) => <View style={style} />;
const handle = () => (
  <View className="items-center rounded-t-sheet bg-surface py-3">
    <View className="h-1 w-10 rounded-full bg-border" />
  </View>
);
const formChrome = { backdropComponent: backdrop, backgroundComponent: surfaceBackground, handleComponent: handle };
const receiptChrome = { backdropComponent: backdrop, backgroundComponent: clearBackground, handleComponent: handle };

const isUntaggedSpend = (p: PaymentRow) => p.status === "untagged" && p.direction === "debit" && p.kind === "spend";

export function PaymentsUiProvider({ children }: { children: ReactNode }) {
  const formRef = useRef<BottomSheetModal>(null);
  const detailRef = useRef<BottomSheetModal>(null);
  const tagRef = useRef<BottomSheetModal>(null);
  const [editing, setEditing] = useState<PaymentRow | null>(null);
  const [prefill, setPrefill] = useState<number | null>(null);
  const [formKey, setFormKey] = useState(0);
  const [detailId, setDetailId] = useState<number | null>(null);
  const [tagId, setTagId] = useState<number | null>(null);
  const [toast, setToast] = useState<{ message: string; undo?: () => void; key: number } | null>(null);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), UNDO_MS);
    return () => clearTimeout(t);
  }, [toast]);

  const notify = useCallback((message: string, undo?: () => void) => setToast({ message, undo, key: Date.now() }), []);

  const openAdd = useCallback((opts?: { amountPaise?: number | null }) => {
    setEditing(null);
    setPrefill(opts?.amountPaise ?? null);
    setFormKey((k) => k + 1);
    formRef.current?.present();
  }, []);

  const openTag = useCallback((p: PaymentRow) => {
    setTagId(p.id);
    tagRef.current?.present();
  }, []);

  const openDetail = useCallback(
    (p: PaymentRow) => {
      if (isUntaggedSpend(p)) return openTag(p);
      setDetailId(p.id);
      detailRef.current?.present();
    },
    [openTag],
  );

  const startEdit = (p: PaymentRow) => {
    detailRef.current?.dismiss();
    tagRef.current?.dismiss();
    setEditing(p);
    setFormKey((k) => k + 1);
    formRef.current?.present();
  };

  return (
    <PaymentsUiContext.Provider value={{ openAdd, openDetail, openTag, notify }}>
      {children}

      <BottomSheetModal
        ref={formRef}
        snapPoints={["92%"]}
        enableDynamicSizing={false}
        {...formChrome}
        keyboardBehavior="interactive"
        android_keyboardInputMode="adjustResize"
      >
        <PaymentForm
          key={formKey}
          editing={editing}
          prefillAmountPaise={prefill}
          onDone={(message) => {
            formRef.current?.dismiss();
            notify(message);
          }}
        />
      </BottomSheetModal>

      <BottomSheetModal
        ref={tagRef}
        {...receiptChrome}
        keyboardBehavior="interactive"
        android_keyboardInputMode="adjustResize"
        onDismiss={() => setTagId(null)}
      >
        <TagSheetHost
          paymentId={tagId}
          onTagged={(message, undo) => {
            tagRef.current?.dismiss();
            notify(message, undo);
          }}
          onDetails={(p) => startEdit(p)}
        />
      </BottomSheetModal>

      <BottomSheetModal ref={detailRef} {...receiptChrome} onDismiss={() => setDetailId(null)}>
        <BottomSheetView>
          {detailId !== null && (
            <PaymentDetail
              id={detailId}
              onEdit={startEdit}
              onDeleted={(message) => {
                detailRef.current?.dismiss();
                notify(message);
              }}
            />
          )}
        </BottomSheetView>
      </BottomSheetModal>

      {toast && (
        <Animated.View
          key={toast.key}
          entering={FadeInDown}
          exiting={FadeOutDown}
          accessibilityLiveRegion="polite"
          className="absolute bottom-48 left-5 right-5 min-h-12 flex-row items-center gap-3 rounded-input bg-hero px-4 py-3"
        >
          <Text className="flex-1 text-on-hero">{toast.message}</Text>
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
  onTagged: (message: string, undo: () => void) => void;
  onDetails: (p: PaymentRow) => void;
}) {
  const p = useQuery((db) => (paymentId ? getPayment(db, paymentId) : undefined), [paymentId]);
  if (!paymentId || !p) return null;
  return <TagSheet paymentId={paymentId} onTagged={onTagged} onDetails={() => onDetails(p)} />;
}

function PaymentDetail({
  id,
  onEdit,
  onDeleted,
}: {
  id: number;
  onEdit: (p: PaymentRow) => void;
  onDeleted: (message: string) => void;
}) {
  const { mutate } = useDb();
  const insets = useSafeAreaInsets();
  const now = useNow();
  const p = useQuery((db) => getPayment(db, id), [id]);
  const linked = useQuery(
    (db) => (p?.linkedPaymentId ? getPayment(db, p.linkedPaymentId) : undefined),
    [p?.linkedPaymentId],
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
    <View style={{ paddingBottom: insets.bottom + 12 }}>
      <View className="gap-5 bg-surface px-5 pb-6">
        <View className="flex-row items-center gap-3">
          <MerchantAvatar merchant={p.merchant} shopId={p.shopId} displayName={p.shopName} size={44} />
          <View className="flex-1 gap-0.5">
            <Text variant="caption" numberOfLines={2}>
              {p.shopName ?? "Payment"} · {dayLabel(istDayKey(p.occurredAt), now)}, {formatTime(p.occurredAt)} ·{" "}
              {p.upiApp ? appLabel(p.upiApp) : (p.accountLabel ?? appLabel(null))}
              {p.source === "sms" ? " · from bank SMS" : ""}
            </Text>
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
      </View>
      <ReceiptEdge />
    </View>
  );
}
