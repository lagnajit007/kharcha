import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Alert, View } from "react-native";
import {
  BottomSheetBackdrop,
  BottomSheetModal,
  BottomSheetView,
  type BottomSheetBackgroundProps,
} from "@gorhom/bottom-sheet";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, { FadeInDown, FadeOutDown } from "react-native-reanimated";
import { CircleCheck, Pencil, Trash2 } from "@/components/ui/icons";
import { useDb, useQuery } from "@/db/provider";
import { confirmTransferPair, deletePayment, getPayment, setPaymentKind, type PaymentRow } from "@/db/repo";
import { formatINR } from "@/lib/money";
import { dayLabel, formatTime, istDayKey } from "@/lib/days";
import { appLabel } from "@/lib/starter";
import { Button, Card, Text } from "@/components/ui/primitives";
import { PaymentForm } from "./payment-sheet";
import { useNow } from "@/hooks/use-now";

type Ctx = { openAdd: (prefill?: { amountPaise?: number | null }) => void; openDetail: (p: PaymentRow) => void };
const PaymentsUiContext = createContext<Ctx>({ openAdd: () => {}, openDetail: () => {} });

/** Any screen can open quick add or a payment's detail sheet. */
export const usePaymentsUi = () => useContext(PaymentsUiContext);

const backdrop = (props: React.ComponentProps<typeof BottomSheetBackdrop>) => (
  <BottomSheetBackdrop {...props} appearsOnIndex={0} disappearsOnIndex={-1} />
);

/** Sheet chrome from theme tokens; the library's defaults are white in dark mode too. */
const sheetBackground = ({ style }: BottomSheetBackgroundProps) => (
  <View style={style} className="rounded-t-panel bg-surface" />
);
const sheetHandle = () => (
  <View className="items-center py-3">
    <View className="h-1 w-10 rounded-full bg-border" />
  </View>
);
const sheetChrome = { backdropComponent: backdrop, backgroundComponent: sheetBackground, handleComponent: sheetHandle };

export function PaymentsUiProvider({ children }: { children: ReactNode }) {
  const formRef = useRef<BottomSheetModal>(null);
  const detailRef = useRef<BottomSheetModal>(null);
  const [editing, setEditing] = useState<PaymentRow | null>(null);
  const [prefill, setPrefill] = useState<number | null>(null);
  const [formKey, setFormKey] = useState(0);
  const [detailId, setDetailId] = useState<number | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3000);
    return () => clearTimeout(t);
  }, [toast]);

  const openAdd = useCallback((opts?: { amountPaise?: number | null }) => {
    setEditing(null);
    setPrefill(opts?.amountPaise ?? null);
    setFormKey((k) => k + 1);
    formRef.current?.present();
  }, []);

  const openDetail = useCallback((p: PaymentRow) => {
    setDetailId(p.id);
    detailRef.current?.present();
  }, []);

  const startEdit = (p: PaymentRow) => {
    detailRef.current?.dismiss();
    setEditing(p);
    setFormKey((k) => k + 1);
    formRef.current?.present();
  };

  return (
    <PaymentsUiContext.Provider value={{ openAdd, openDetail }}>
      {children}

      <BottomSheetModal
        ref={formRef}
        snapPoints={["92%"]}
        enableDynamicSizing={false}
        {...sheetChrome}
        keyboardBehavior="interactive"
        android_keyboardInputMode="adjustResize"
      >
        <PaymentForm
          key={formKey}
          editing={editing}
          prefillAmountPaise={prefill}
          onDone={(message) => {
            formRef.current?.dismiss();
            setToast(message);
          }}
        />
      </BottomSheetModal>

      <BottomSheetModal ref={detailRef} {...sheetChrome} onDismiss={() => setDetailId(null)}>
        <BottomSheetView>
          {detailId !== null && (
            <PaymentDetail
              id={detailId}
              onEdit={startEdit}
              onDeleted={(message) => {
                detailRef.current?.dismiss();
                setToast(message);
              }}
            />
          )}
        </BottomSheetView>
      </BottomSheetModal>

      {toast && (
        <Animated.View
          entering={FadeInDown}
          exiting={FadeOutDown}
          accessibilityLiveRegion="polite"
          className="absolute bottom-48 left-4 right-4 flex-row items-center gap-3 rounded-control bg-foreground px-4 py-3"
        >
          <CircleCheck size={20} className="text-background" />
          <Text className="flex-1 text-background">{toast}</Text>
        </Animated.View>
      )}
    </PaymentsUiContext.Provider>
  );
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
    <View className="gap-5 px-5" style={{ paddingBottom: insets.bottom + 16 }}>
      <View className="gap-1">
        <Text variant="heading">{p.shopName ?? "Payment"}</Text>
        <Text variant="small">
          {dayLabel(istDayKey(p.occurredAt), now)}, {formatTime(p.occurredAt)} ·{" "}
          {p.upiApp ? appLabel(p.upiApp) : (p.accountLabel ?? appLabel(null))}
          {p.source === "sms" ? " · from bank SMS" : ""}
        </Text>
      </View>
      <Text variant="display" className={p.direction === "credit" ? "text-success" : undefined}>
        {p.direction === "credit" ? "+" : ""}
        {formatINR(p.amountPaise)}
      </Text>

      {p.transferPeerId && p.kind === "spend" && (
        <Card className="gap-3">
          <Text className="font-semibold">Moved between your own accounts?</Text>
          <Text variant="small">
            The same amount left one of your accounts and reached another minutes apart. Transfers aren&apos;t counted
            as spending. Kharcha remembers your answer for these two accounts.
          </Text>
          <View className="flex-row gap-3">
            <Button className="flex-1" onPress={() => mutate((db) => confirmTransferPair(db, p.id, true))}>
              Yes, a transfer
            </Button>
            <Button
              variant="secondary"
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
          <Text variant="small" className="flex-1">
            Transfer between your accounts, not counted as spending.
          </Text>
          <Button variant="ghost" onPress={() => mutate((db) => setPaymentKind(db, p.id, "spend"))}>
            Count it
          </Button>
        </View>
      )}
      {p.kind === "refund" && (
        <Text variant="small">
          {linked
            ? `Refund of ${formatINR(linked.amountPaise)} paid to ${linked.shopName ?? "a payee"}, ${dayLabel(istDayKey(linked.occurredAt), now)}`
            : "Refund"}
        </Text>
      )}

      <View className="gap-1">
        <Text variant="label" className="text-secondary">
          What it bought
        </Text>
        {p.lines.length ? (
          p.lines.map((l) => (
            <View key={l.id} className="flex-row justify-between border-b border-border py-2">
              <Text>
                {l.itemName ?? "Item"}
                {l.qty > 1 ? ` × ${l.qty}` : ""}
              </Text>
              <Text>{formatINR(l.amountPaise)}</Text>
            </View>
          ))
        ) : (
          <Text variant="small">No items yet. Tap Edit to add what you bought.</Text>
        )}
      </View>

      {p.note && (
        <View className="gap-1">
          <Text variant="label" className="text-secondary">
            Note
          </Text>
          <Text>{p.note}</Text>
        </View>
      )}

      <View className="flex-row gap-3">
        <Button
          variant="secondary"
          className="flex-1"
          onPress={() => onEdit(p)}
          icon={<Pencil size={16} className="text-foreground" />}
        >
          Edit
        </Button>
        <Button
          variant="danger"
          className="flex-1"
          onPress={confirmDelete}
          icon={<Trash2 size={16} className="text-accent-foreground" />}
        >
          Delete
        </Button>
      </View>
    </View>
  );
}
