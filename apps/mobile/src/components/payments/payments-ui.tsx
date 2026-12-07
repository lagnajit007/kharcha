import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AppState, Dimensions, Linking, Pressable, View } from "react-native";
import * as Haptics from "expo-haptics";
import { router, useSegments } from "expo-router";
import { BottomSheetScrollView } from "@gorhom/bottom-sheet";
import type { BottomSheetModal } from "@gorhom/bottom-sheet";
import { AppBottomSheetModal } from "@/components/ui/bottom-sheet";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, { FadeInDown, FadeOutDown } from "react-native-reanimated";
import { Pencil } from "@/components/ui/icons";
import { MOTION, useMotionDuration } from "@/components/ui/motion";
import { useDb, useQuery } from "@/db/provider";
import {
  confirmTransferPair,
  deletePayment,
  getPayment,
  InputError,
  markPaidForOther,
  matchingOwedForCredit,
  setPaymentKind,
  settleOwedPayment,
  undoPaidForOtherSplit,
  unsettleOwedPayment,
  untagPayment,
  type PaymentRow,
} from "@/db/repo";
import { formatINR } from "@/lib/money";
import { dayLabel, formatTime, istDayKey } from "@/lib/days";
import { appLabel, itemEmoji } from "@/lib/starter";
import { Money } from "@/components/ui/money";
import { Button, Card, Text } from "@/components/ui/primitives";
import { MerchantAvatar } from "@/components/kharcha/merchant-avatar";
import { ItemSplitTree } from "@/components/kharcha/ItemSplitTree";
import { OwedForm } from "@/components/kharcha/owed-form";
import { ReceiptEdge } from "@/components/kharcha/receipt-edge";
import { TagSheet, type TagActionOffer } from "@/components/kharcha/tag-sheet";
import { PaymentForm } from "./payment-sheet";
import { useNow } from "@/hooks/use-now";
import { toastBottomOffset } from "@/lib/toast-position";

type Ctx = {
  openAdd: (prefill?: { amountPaise?: number | null }) => void;
  openEdit: (p: PaymentRow) => void;
  openDuplicate: (p: PaymentRow) => void;
  /** Untagged spends open "What was this payment for?"; everything else opens the detail sheet. */
  openDetail: (p: PaymentRow) => void;
  openTag: (p: PaymentRow) => void;
  openTagById: (id: number) => void;
  /** Soft-deletes a payment with a 5 s Undo window; commits to SQLite when expired or backgrounded. */
  scheduleDelete: (p: PaymentRow, onScheduled?: () => void) => void;
  isPendingDelete: (id: number) => boolean;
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
  scheduleDelete: () => {},
  isPendingDelete: () => false,
  sheetOpen: false,
  notify: () => {},
});

/** Any screen can open quick add, a payment's detail, the tag sheet, or show a snackbar. */
export const usePaymentsUi = () => useContext(PaymentsUiContext);

const UNDO_MS = 5000;

/** Sheets follow DESIGN.md §4 & Redesign §10: clean white surface, 28 dp top corners, Android drag handle. */
const MAX_SHEET_HEIGHT = Math.round(Dimensions.get("window").height * 0.88);

const isUntaggedSpend = (p: PaymentRow) => p.status === "untagged" && p.direction === "debit" && p.kind === "spend";

export function PaymentsUiProvider({ children }: { children: ReactNode }) {
  const { mutate } = useDb();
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
  const [pendingDeleteIds, setPendingDeleteIds] = useState<number[]>([]);
  const deleteTimersRef = useRef<Map<number, ReturnType<typeof setTimeout>>>(new Map());
  const pendingDeleteSet = useMemo(() => new Set(pendingDeleteIds), [pendingDeleteIds]);
  const [toast, setToast] = useState<{
    message: string;
    undo?: () => void;
    action?: TagActionOffer;
    key: number;
  } | null>(null);
  const sheetOpen = formOpen || detailId !== null || tagId !== null;
  const inTabs = segments[0] === "(tabs)";
  const toastBottom = toastBottomOffset(inTabs, insets.bottom);

  const flushPendingDeletes = useCallback(() => {
    const ids = [...deleteTimersRef.current.keys()];
    if (!ids.length) return;
    for (const [id, timer] of deleteTimersRef.current.entries()) {
      clearTimeout(timer);
      deleteTimersRef.current.delete(id);
    }
    setPendingDeleteIds([]);
    mutate((db) => {
      for (const id of ids) deletePayment(db, id);
    });
  }, [mutate]);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (state !== "active") flushPendingDeletes();
    });
    return () => {
      sub.remove();
      flushPendingDeletes();
    };
  }, [flushPendingDeletes]);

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

  const scheduleDelete = useCallback(
    (p: PaymentRow, onScheduled?: () => void) => {
      if (deleteTimersRef.current.has(p.id)) return;
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      setPendingDeleteIds((prev) => (prev.includes(p.id) ? prev : [...prev, p.id]));
      const timer = setTimeout(() => {
        deleteTimersRef.current.delete(p.id);
        setPendingDeleteIds((prev) => prev.filter((id) => id !== p.id));
        mutate((db) => deletePayment(db, p.id));
      }, UNDO_MS);
      deleteTimersRef.current.set(p.id, timer);
      onScheduled?.();
      notify(`Deleted ${formatINR(p.amountPaise)} at ${p.shopName ?? "payee"}`, () => {
        const pending = deleteTimersRef.current.get(p.id);
        if (pending) {
          clearTimeout(pending);
          deleteTimersRef.current.delete(p.id);
        }
        setPendingDeleteIds((prev) => prev.filter((id) => id !== p.id));
      });
    },
    [mutate, notify],
  );

  const isPendingDelete = useCallback((id: number) => pendingDeleteSet.has(id), [pendingDeleteSet]);

  const openAdd = useCallback((opts?: { amountPaise?: number | null }) => {
    setEditing(null);
    setDuplicate(null);
    setPrefill(opts?.amountPaise ?? null);
    setFormKey((k) => k + 1);
    formRef.current?.present();
  }, []);

  useEffect(() => {
    const handleUrl = (url?: string | null) => {
      if (!url) return;
      if (url.startsWith("kharcha://add") || url.includes("action=add")) {
        openAdd();
      }
    };
    Linking.getInitialURL().then(handleUrl).catch(() => {});
    const sub = Linking.addEventListener("url", (event) => handleUrl(event.url));
    return () => sub.remove();
  }, [openAdd]);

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
      value={{
        openAdd,
        openEdit: startEdit,
        openDuplicate,
        openDetail,
        openTag,
        openTagById,
        scheduleDelete,
        isPendingDelete,
        sheetOpen,
        notify,
      }}
    >
      {children}

      <AppBottomSheetModal
        ref={formRef}
        snapPoints={["92%"]}
        enableDynamicSizing={false}
        onChange={(idx) => setFormOpen(idx >= 0)}
        keyboardBehavior="interactive"
        android_keyboardInputMode="adjustResize"
      >
        <PaymentForm
          key={formKey}
          editing={editing}
          duplicate={duplicate}
          prefillAmountPaise={prefill}
          onDone={(message, undo) => {
            formRef.current?.dismiss();
            notify(message, undo);
          }}
          onCancel={() => formRef.current?.dismiss()}
          onPasteReceipt={() => {
            formRef.current?.dismiss();
            router.push("/share");
          }}
        />
      </AppBottomSheetModal>

      <AppBottomSheetModal
        ref={tagRef}
        enableDynamicSizing
        maxDynamicContentSize={MAX_SHEET_HEIGHT}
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
      </AppBottomSheetModal>

      <AppBottomSheetModal
        ref={detailRef}
        enableDynamicSizing
        maxDynamicContentSize={MAX_SHEET_HEIGHT}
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
            onDeleted={(target) => {
              detailRef.current?.dismiss();
              scheduleDelete(target);
            }}
          />
        )}
      </AppBottomSheetModal>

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

export function PaymentDetail({
  id,
  onEdit,
  onNotify,
  onDeleted,
}: {
  id: number;
  onEdit: (p: PaymentRow) => void;
  onNotify: (message: string, undo?: () => void) => void;
  onDeleted: (target: PaymentRow) => void;
}) {
  const { mutate } = useDb();
  const insets = useSafeAreaInsets();
  const now = useNow();
  const [owedMode, setOwedMode] = useState(false);
  const [splitError, setSplitError] = useState<string>();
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

  return (
    <BottomSheetScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 12) + 12 }}
      contentContainerClassName="gap-5 bg-surface px-5 pb-6"
    >
      <View className="overflow-hidden rounded-card bg-surface-muted/70">
        <View className="flex-row items-center gap-3 p-4">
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
            <Money paise={p.amountPaise} size="hero" credit={p.direction === "credit"} />
          </View>
        </View>
        <ReceiptEdge className="fill-surface-muted" />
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
            shopName={p.shopName}
            hasItems={p.lines.length > 0}
            onClearItems={() => mutate((db) => untagPayment(db, p.id))}
            onCancel={() => {
              setSplitError(undefined);
              setOwedMode(false);
            }}
            onSave={(opts) => {
              try {
                const res = mutate((db) => markPaidForOther(db, p.id, opts));
                setSplitError(undefined);
                setOwedMode(false);
                onNotify(
                  opts.personName ? `Tracked as owed by ${opts.personName}` : "Tracked as owed to you",
                  () => mutate((db) => undoPaidForOtherSplit(db, p.id, res.previousState, res.createdIds)),
                );
              } catch (error) {
                setSplitError(error instanceof InputError ? error.message : "Couldn't split this payment. Try again.");
              }
            }}
          />
        ) : (
          <>
            <View className="gap-1">
              <Text variant="label" className="text-text-muted">
                What it bought
              </Text>
              {p.lines.length >= 2 ? (
                <ItemSplitTree
                  shopLabel={p.shopName ?? "Payment"}
                  totalPaise={p.amountPaise}
                  rows={p.lines.map((l) => ({
                    key: String(l.id),
                    label: `${itemEmoji(l.itemName ?? "")} ${l.itemName ?? "Item"}`,
                    qty: l.qty,
                    amountPaise: l.amountPaise,
                  }))}
                />
              ) : p.lines.length === 1 ? (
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
              <Button
                variant="tertiary"
                size="md"
                className="self-start"
                onPress={() => {
                  setSplitError(undefined);
                  setOwedMode(true);
                }}
              >
                Paid for someone else
              </Button>
            )}

            <View className="flex-row items-center justify-between">
              <Button variant="destructive" size="md" onPress={() => onDeleted(p)}>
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
        {splitError && <Text className="text-label text-sindoor">{splitError}</Text>}
    </BottomSheetScrollView>
  );
}
