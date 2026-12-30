import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AppState, Dimensions, Linking, Pressable, View } from "react-native";
import * as Haptics from "expo-haptics";
import { router, useSegments } from "expo-router";
import { BottomSheetScrollView, BottomSheetTextInput } from "@gorhom/bottom-sheet";
import type { BottomSheetModal } from "@gorhom/bottom-sheet";
import { AppBottomSheetModal } from "@/components/ui/bottom-sheet";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, { FadeInDown, FadeOutDown } from "react-native-reanimated";
import { ChevronDown, ChevronRight, ChevronUp, MessageSquareText, Pencil, Trash2, Wallet } from "@/components/ui/icons";
import { MOTION, useMotionDuration } from "@/components/ui/motion";
import { useDb, useQuery } from "@/db/provider";
import {
  confirmTransferPair,
  deletePayment,
  dismissDuplicatePair,
  findPossibleDuplicatePayments,
  getPayment,
  InputError,
  listItems,
  listShops,
  markPaidForOther,
  matchingOwedForCredit,
  mergeDuplicatePayments,
  setPaymentKind,
  settleOwedPayment,
  undoPaidForOtherSplit,
  unsettleOwedPayment,
  untagPayment,
  updatePayment,
  type PaymentRow,
} from "@/db/repo";
import { formatINR, parseRupees } from "@/lib/money";
import { fillLastWithRemainder } from "@/lib/split";
import { dayLabel, formatTime, istDayKey } from "@/lib/days";
import { appLabel, itemEmoji } from "@/lib/starter";
import { useHideAmounts } from "@/components/ui/hide-amounts";
import { Money } from "@/components/ui/money";
import { Button, Card, DashedDivider, Divider, ListGroup, Text, TextButton, cn, inputClass } from "@/components/ui/primitives";
import { PickerSheet, type PickerOption } from "@/components/ui/PickerSheet";
import { RowLink } from "@/components/ui/RowLink";
import { MerchantAvatar } from "@/components/kharcha/merchant-avatar";
import { ItemSplitTree } from "@/components/kharcha/ItemSplitTree";
import { OwedForm } from "@/components/kharcha/owed-form";
import { TagSheet, type TagActionOffer } from "@/components/kharcha/tag-sheet";
import { PaymentForm } from "./payment-sheet";
import {
  buildInput,
  evenSplit,
  formStatus,
  hydrateEditingLines,
  keyForItem,
  keyForNew,
  updateSplitForSelection,
} from "./payment-form";
import { useNow } from "@/hooks/use-now";
import {useDockPadding} from "@/components/navigation/dock";
import {KharchaAnimatedIcon} from "@/components/ui/animated-icon";
import {THEME_COLORS} from "@/components/ui/theme";

type Ctx = {
  openAdd: (prefill?: {
    amountPaise?: number | null;
    unrecognisedId?: number | null;
    occurredAt?: number | null;
    rawText?: string | null;
  }) => void;
  openEdit: (p: PaymentRow) => void;
  openDuplicate: (p: PaymentRow) => void;
  /** Untagged spends open "What was this payment for?"; everything else opens the detail sheet. */
  openDetail: (p: PaymentRow) => void;
  openOwed: (p: PaymentRow) => void;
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
  openOwed: () => {},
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
  const { db, mutate } = useDb();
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
  const [prefillUnrecognisedId, setPrefillUnrecognisedId] = useState<number | null>(null);
  const [prefillOccurredAt, setPrefillOccurredAt] = useState<number | null>(null);
  const [prefillRawText, setPrefillRawText] = useState<string | null>(null);
  const [formKey, setFormKey] = useState(0);
  const [detailId, setDetailId] = useState<number | null>(null);
  const [detailInitialOwed, setDetailInitialOwed] = useState(false);
  const [tagId, setTagId] = useState<number | null>(null);
  const [pendingDeleteIds, setPendingDeleteIds] = useState<number[]>([]);
  const deleteTimersRef = useRef<Map<number, ReturnType<typeof setTimeout>>>(new Map());
  const pendingDeleteSet = useMemo(() => new Set(pendingDeleteIds), [pendingDeleteIds]);
  const [toast, setToast] = useState<{
    message: string;
    undo?: () => void;
    action?: TagActionOffer;
    saved?:boolean; key: number;
  } | null>(null);
  const sheetOpen = formOpen || detailId !== null || tagId !== null;
  const inTabs = segments[0] === "(tabs)";
  const dockPadding=useDockPadding(); const toastBottom=inTabs?dockPadding:Math.max(12,insets.bottom)+12;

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

  const clearPrefills = useCallback(() => {
    setPrefill(null);
    setPrefillUnrecognisedId(null);
    setPrefillOccurredAt(null);
    setPrefillRawText(null);
  }, []);

  const openAdd = useCallback(
    (opts?: {
      amountPaise?: number | null;
      unrecognisedId?: number | null;
      occurredAt?: number | null;
      rawText?: string | null;
    }) => {
      setEditing(null);
      setDuplicate(null);
      setPrefill(opts?.amountPaise ?? null);
      setPrefillUnrecognisedId(opts?.unrecognisedId ?? null);
      setPrefillOccurredAt(opts?.occurredAt ?? null);
      setPrefillRawText(opts?.rawText ?? null);
      setFormKey((k) => k + 1);
      formRef.current?.present();
    },
    [],
  );

  const openTagById = useCallback(
    (id: number) => {
      if (!Number.isInteger(id) || id <= 0) return;
      if (!getPayment(db, id)) return;
      setTagId(id);
      tagRef.current?.present();
    },
    [db],
  );

  useEffect(() => {
    const handleUrl = (url?: string | null) => {
      if (!url) return;
      if (url.startsWith("kharcha://add") || url.includes("action=add")) {
        openAdd();
        return;
      }
      const tagMatch = /^kharcha:\/\/tag\/(\d+)/.exec(url);
      if (tagMatch) {
        openTagById(Number(tagMatch[1]));
      }
    };
    Linking.getInitialURL().then(handleUrl).catch(() => {});
    const sub = Linking.addEventListener("url", (event) => handleUrl(event.url));
    return () => sub.remove();
  }, [openAdd, openTagById]);

  const openTag = useCallback((p: PaymentRow) => openTagById(p.id), [openTagById]);

  const openDetail = useCallback(
    (p: PaymentRow) => {
      if (isUntaggedSpend(p)) return openTag(p);
      setDetailInitialOwed(false);
      setDetailId(p.id);
      detailRef.current?.present();
    },
    [openTag],
  );

  const openOwed = useCallback((p: PaymentRow) => {
    setDetailInitialOwed(true);
    setDetailId(p.id);
    detailRef.current?.present();
  }, []);

  const startEdit = useCallback(
    (p: PaymentRow) => {
      detailRef.current?.dismiss();
      tagRef.current?.dismiss();
      setDuplicate(null);
      clearPrefills();
      setEditing(p);
      setFormKey((k) => k + 1);
      formRef.current?.present();
    },
    [clearPrefills],
  );

  const openDuplicate = useCallback(
    (p: PaymentRow) => {
      detailRef.current?.dismiss();
      tagRef.current?.dismiss();
      setEditing(null);
      clearPrefills();
      setDuplicate(p);
      setFormKey((k) => k + 1);
      formRef.current?.present();
    },
    [clearPrefills],
  );

  return (
    <PaymentsUiContext.Provider
      value={{
        openAdd,
        openEdit: startEdit,
        openDuplicate,
        openDetail,
        openOwed,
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
        surfaceClassName="bg-canvas"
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
          prefillUnrecognisedId={prefillUnrecognisedId}
          prefillOccurredAt={prefillOccurredAt}
          prefillRawText={prefillRawText}
          onDone={(message, undo) => {
            clearPrefills();
            formRef.current?.dismiss();
            setToast({message,undo,saved:true,key:Date.now()});
          }}
          onCancel={() => {
            clearPrefills();
            formRef.current?.dismiss();
          }}
          onPasteReceipt={() => {
            formRef.current?.dismiss();
            router.push("/share");
          }}
          onOpenOwed={(savedPayment) => {
            formRef.current?.dismiss();
            openOwed(savedPayment);
          }}
        />
      </AppBottomSheetModal>

      <AppBottomSheetModal
        ref={tagRef}
        surfaceClassName="bg-surface"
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
        surfaceClassName="bg-surface"
        enableDynamicSizing
        maxDynamicContentSize={MAX_SHEET_HEIGHT}
        onDismiss={() => {
          setDetailId(null);
          setDetailInitialOwed(false);
        }}
      >
        {detailId !== null && (
          <PaymentDetail
            id={detailId}
            initialOwedMode={detailInitialOwed}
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
          {toast.saved&&<KharchaAnimatedIcon name="CircleCheck" color={THEME_COLORS.light.lime}/>}<Text className="flex-1 text-on-hero">{toast.message}</Text>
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
  initialOwedMode = false,
  onEdit,
  onNotify,
  onDeleted,
}: {
  id: number;
  initialOwedMode?: boolean;
  onEdit: (p: PaymentRow) => void;
  onNotify: (message: string, undo?: () => void) => void;
  onDeleted: (target: PaymentRow) => void;
}) {
  const { mutate } = useDb();
  const insets = useSafeAreaInsets();
  const now = useNow();
  const { hidden } = useHideAmounts();
  const [owedMode, setOwedMode] = useState(initialOwedMode);
  const [splitMode, setSplitMode] = useState(false);
  const [splitSelected, setSplitSelected] = useState<string[]>([]);
  const [splitText, setSplitText] = useState<Record<string, string>>({});
  const [splitQty, setSplitQty] = useState<Record<string, number>>({});
  const [splitUnlinkedKeys, setSplitUnlinkedKeys] = useState<string[]>([]);
  const [splitPickerOpen, setSplitPickerOpen] = useState(false);
  const [splitSwapKey, setSplitSwapKey] = useState<string | null>(null);
  const [showSplitNewItem, setShowSplitNewItem] = useState(false);
  const [splitNewItemDraft, setSplitNewItemDraft] = useState("");
  const [smsExpanded, setSmsExpanded] = useState(false);
  const [splitError, setSplitError] = useState<string>();
  const p = useQuery((db) => getPayment(db, id), [id]);
  const shops = useQuery(listShops);
  const allItems = useQuery((db) => (splitMode ? listItems(db, { includeArchived: false }) : []), [splitMode]);
  const recentPeople = useMemo(
    () => (shops ?? []).map((s) => s.displayName),
    [shops],
  );
  const splitPickerOptions = useMemo<PickerOption[]>(
    () =>
      (allItems ?? []).map((it) => ({
        value: keyForItem(it.id),
        label: it.name,
        subtitle: it.categoryName ?? undefined,
        emoji: itemEmoji(it.name, it.categoryName),
      })),
    [allItems],
  );
  const linked = useQuery(
    (db) => (p?.linkedPaymentId ? getPayment(db, p.linkedPaymentId) : undefined),
    [p?.linkedPaymentId],
  );
  const owedMatches = useQuery(
    (db) => (p?.direction === "credit" ? matchingOwedForCredit(db, p.id) : []),
    [p?.id, p?.direction],
  );
  const possibleDups =
    useQuery((db) => (p ? findPossibleDuplicatePayments(db, p.id) : []), [p?.id]) ?? [];
  if (!p) return null;

  const sourceLabel =
    p.source === "sms"
      ? "SMS"
      : p.source === "notification"
        ? "UPI alert"
        : p.source === "share"
          ? "Share"
          : "Manual";

  const statusLabel =
    p.kind === "paid_for_other"
      ? p.settledAt
        ? "Settled"
        : "Owed to me"
      : p.kind === "reimbursable"
        ? p.settledAt
          ? "Settled"
          : "Reimbursable"
        : p.kind === "self_transfer"
          ? "Transfer"
          : p.kind === "refund"
            ? "Refund"
            : p.status === "tagged"
              ? "Tagged"
              : p.status === "ignored"
                ? "Ignored"
                : "Untagged";

  const beginInlineSplit = () => {
    const hydrated = hydrateEditingLines(p.lines, p.discountPaise ?? 0);
    setSplitSelected(hydrated.selected);
    setSplitText(hydrated.splitText);
    setSplitQty(hydrated.qtyByKey);
    setSplitUnlinkedKeys(hydrated.unlinkedKeys);
    setShowSplitNewItem(false);
    setSplitNewItemDraft("");
    setSplitError(undefined);
    setSplitMode(true);
  };

  const addSplitNewItem = () => {
    const name = splitNewItemDraft.trim().replace(/\s+/g, " ");
    if (!name) return;
    const existing = (allItems ?? []).find((it) => it.name.trim().toLowerCase() === name.toLowerCase());
    const key = existing ? keyForItem(existing.id) : keyForNew(name);
    if (!splitSelected.includes(key)) {
      const nextKeys = [...splitSelected, key];
      setSplitSelected(nextKeys);
      setSplitText(
        updateSplitForSelection(p.amountPaise, splitSelected, nextKeys, splitText, p.discountPaise ?? 0),
      );
    }
    setSplitNewItemDraft("");
    setShowSplitNewItem(false);
  };

  const splitAmountText = String(p.amountPaise / 100);
  const splitStatus = formStatus(splitAmountText, splitSelected, splitText, p.discountPaise ?? 0);
  const splitLabelFor = (key: string) => {
    if (key.startsWith("new:")) return `${itemEmoji(key.slice(4))} ${key.slice(4)}`;
    const opt = splitPickerOptions.find((o) => o.value === key);
    if (opt) return `${opt.emoji ? `${opt.emoji} ` : ""}${opt.label}`;
    const existing = p.lines.find((l) => l.itemId !== null && keyForItem(l.itemId) === key);
    if (existing) return `${itemEmoji(existing.itemName ?? "")} ${existing.itemName ?? "Item"}`;
    return "Item";
  };

  const saveInlineSplit = () => {
    const built = buildInput({
      amountText: splitAmountText,
      shopName: p.shopName ?? p.rawPayee ?? "Payment",
      upiApp: p.upiApp ?? "other",
      note: p.note ?? "",
      discountPaise: p.discountPaise ?? 0,
      occurredAt: p.occurredAt,
      selected: splitSelected,
      splitText,
      qtyByKey: splitQty,
      unlinkedKeys: splitUnlinkedKeys,
    });
    if (!built.ok) {
      setSplitError(built.error);
      return;
    }
    try {
      mutate((db) => updatePayment(db, p.id, built.input));
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setSplitError(undefined);
      setSplitMode(false);
    } catch (error) {
      setSplitError(error instanceof InputError ? error.message : "Couldn't save split. Try again.");
    }
  };

  return (
    <>
      <BottomSheetScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 12) + 12 }}
        contentContainerClassName="gap-4 px-5 pb-6"
      >
        <View className="gap-3 pt-1">
          <View className="flex-row items-center gap-3">
            <Text variant="heading" className="flex-1">Payment details</Text>
          </View>
          <View className="items-center gap-3 py-3">
            <MerchantAvatar merchant={p.merchant} shopId={p.shopId} displayName={p.shopName} size={56} />
            <Text variant="body-strong" className="text-center">{p.shopName ?? "Payment"}</Text>
            <Money paise={p.amountPaise} size="overview" credit={p.direction === "credit"} />
            <Text variant="caption" className="text-center">
              {dayLabel(istDayKey(p.occurredAt), now)} · {formatTime(p.occurredAt)} ·{" "}
              {p.upiApp ? appLabel(p.upiApp) : (p.accountLabel ?? appLabel(null))}
            </Text>
            <View
              className={cn(
                "rounded-full px-3 py-1",
                p.kind === "self_transfer"
                  ? "bg-surface-muted"
                  : p.kind === "refund"
                    ? "bg-lime-soft"
                    : p.status === "tagged"
                      ? "bg-lime-soft"
                      : p.status === "ignored"
                        ? "bg-surface-muted"
                        : "bg-haldi-soft",
              )}
            >
              <Text variant="caption" className="font-sans-semibold text-neem">
                {p.kind === "self_transfer"
                  ? "Transfer"
                  : p.kind === "refund"
                    ? "Refund"
                    : p.status === "tagged"
                      ? "Tagged"
                      : p.status === "ignored"
                        ? "Skipped"
                        : "To tag"}
              </Text>
            </View>
          </View>
          <DashedDivider className="mt-1" />
        </View>

        {possibleDups.length > 0 && (
          <Card className="gap-3 bg-haldi-soft">
            <Text variant="body-strong">Possible duplicate</Text>
            <Text variant="caption">
              Same amount recorded with {possibleDups[0]!.shopName ?? "another payment"} at{" "}
              {dayLabel(istDayKey(possibleDups[0]!.occurredAt), now)} · {formatTime(possibleDups[0]!.occurredAt)}.
            </Text>
            <View className="flex-row gap-3">
              <Button
                className="flex-1"
                size="md"
                onPress={() => {
                  const other = possibleDups[0]!;
                  mutate((db) => mergeDuplicatePayments(db, p.id, other.id));
                  onNotify("Merged duplicate payment");
                }}
              >
                Merge
              </Button>
              <Button
                variant="secondary"
                size="md"
                className="flex-1"
                onPress={() => {
                  const other = possibleDups[0]!;
                  mutate((db) => dismissDuplicatePair(db, p.id, other.id));
                }}
              >
                Keep both
              </Button>
            </View>
          </Card>
        )}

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
        {p.kind === "refund" && linked && (
          <Text variant="caption">
            {hidden
              ? `Refund for payment to ${linked.shopName ?? "a payee"}, ${dayLabel(istDayKey(linked.occurredAt), now)}`
              : `Refund of ${formatINR(linked.amountPaise)} paid to ${linked.shopName ?? "a payee"}, ${dayLabel(istDayKey(linked.occurredAt), now)}`}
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
            <Text variant="body-strong">Settling something owed to me?</Text>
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
            occurredLabel={dayLabel(istDayKey(p.occurredAt), now)}
            recentPeople={recentPeople}
            hasItems={p.lines.length > 0}
            onClearItems={() => mutate((db) => untagPayment(db, p.id))}
            onMarkMine={() => {
              const prevKind = p.kind;
              mutate((db) => setPaymentKind(db, p.id, "spend"));
              setSplitError(undefined);
              setOwedMode(false);
              onNotify("Counted in your own spend", () => mutate((db) => setPaymentKind(db, p.id, prevKind)));
            }}
            onCancel={() => {
              setSplitError(undefined);
              setOwedMode(false);
            }}
            onSave={(opts) => {
              try {
                const res = mutate((db) => markPaidForOther(db, p.id, opts));
                const owedTotal =
                  opts.mySharePaise !== null && opts.mySharePaise !== undefined
                    ? p.amountPaise - opts.mySharePaise
                    : p.amountPaise;
                setSplitError(undefined);
                setOwedMode(false);
                onNotify(
                  opts.personName
                    ? `${formatINR(owedTotal)} marked as owed by ${opts.personName}`
                    : `${formatINR(owedTotal)} marked as owed`,
                  () => mutate((db) => undoPaidForOtherSplit(db, p.id, res.previousState, res.createdIds)),
                );
              } catch (error) {
                setSplitError(error instanceof InputError ? error.message : "Couldn't split this payment. Try again.");
              }
            }}
          />
        ) : (
          <>
            <Card className="gap-0 p-0">
              <View className="flex-row items-center justify-between gap-2 px-4 pb-2 pt-3.5">
                <Text variant="heading">What it bought</Text>
                {!splitMode && p.lines.length >= 2 ? (
                  <TextButton onPress={beginInlineSplit} className="px-0">
                    Edit split
                  </TextButton>
                ) : null}
              </View>
              {splitMode ? (
                <View className="gap-3 px-4 pb-3.5">
                  <ItemSplitTree
                    editable
                    useBottomSheetInputs
                    shopLabel={p.shopName ?? "Payment"}
                    totalPaise={(p.amountPaise ?? 0) + (p.discountPaise ?? 0)}
                    status={splitStatus}
                    rows={splitSelected.map((key) => ({
                      key,
                      label: splitLabelFor(key),
                      qty: splitQty[key] ?? 1,
                      amountText: splitText[key] ?? "",
                    }))}
                    onChangeAmount={(key, next) => setSplitText((prev) => ({ ...prev, [key]: next }))}
                    onSwapItem={(key) => {
                      setSplitSwapKey(key);
                      setSplitPickerOpen(true);
                    }}
                    onChangeQty={(key, delta) =>
                      setSplitQty((prev) => ({ ...prev, [key]: Math.min(99, Math.max(1, (prev[key] ?? 1) + delta)) }))
                    }
                    onRemoveItem={(key) => {
                      setSplitSelected((prev) => prev.filter((k) => k !== key));
                      setSplitText((prev) => {
                        const next = { ...prev };
                        delete next[key];
                        return next;
                      });
                    }}
                    onSplitEqually={() => setSplitText(evenSplit(p.amountPaise, splitSelected, p.discountPaise ?? 0))}
                    onFillRemainder={() => {
                      const target = (p.amountPaise ?? 0) + (p.discountPaise ?? 0);
                      const filled = fillLastWithRemainder(
                        target,
                        splitSelected.map((k) => parseRupees(splitText[k] ?? "")),
                      );
                      const nextMap: Record<string, string> = {};
                      splitSelected.forEach((k, idx) => {
                        const paise = filled[idx] ?? 0;
                        nextMap[k] = (paise / 100).toFixed(2).replace(/\.00$/, "");
                      });
                      setSplitText(nextMap);
                    }}
                    onAddItem={() => {
                      setSplitSwapKey(null);
                      setSplitPickerOpen(true);
                    }}
                  />
                  {showSplitNewItem ? (
                    <View className="flex-row items-center gap-2">
                      <BottomSheetTextInput
                        accessibilityLabel="New item name"
                        placeholder="Item name"
                        value={splitNewItemDraft}
                        onChangeText={setSplitNewItemDraft}
                        onSubmitEditing={addSplitNewItem}
                        className={cn(inputClass, "flex-1")}
                        maxLength={60}
                      />
                      <Button variant="secondary" size="md" disabled={!splitNewItemDraft.trim()} onPress={addSplitNewItem}>
                        Add
                      </Button>
                    </View>
                  ) : null}
                  <View className="flex-row items-center gap-2 pt-1">
                    <Button
                      variant="secondary"
                      size="md"
                      className="flex-1"
                      onPress={() => {
                        setSplitError(undefined);
                        setShowSplitNewItem(false);
                        setSplitNewItemDraft("");
                        setSplitMode(false);
                      }}
                    >
                      Cancel
                    </Button>
                    <Button
                      size="md"
                      className="flex-1"
                      disabled={splitSelected.length === 0 || splitStatus?.state !== "ok"}
                      onPress={saveInlineSplit}
                    >
                      Save split
                    </Button>
                  </View>
                </View>
              ) : p.lines.length >= 2 ? (
                <View className="px-4 pb-3.5">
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
                </View>
              ) : p.lines.length === 1 ? (
                <View>
                  {p.lines.map((l) => (
                    <Pressable
                      key={l.id}
                      accessibilityRole="button"
                      accessibilityLabel={`Edit ${l.itemName ?? "item"}`}
                      onPress={() => onEdit(p)}
                      className="min-h-12 flex-row items-center justify-between gap-2 px-4 py-3 active:bg-surface-muted"
                    >
                      <Text className="flex-1" numberOfLines={1}>
                        {itemEmoji(l.itemName ?? "")} {l.itemName ?? "Item"}
                        {l.qty > 1 ? ` ×${l.qty}` : ""}
                      </Text>
                      <Money paise={l.amountPaise} />
                      <ChevronRight size={16} className="text-text-muted" />
                    </Pressable>
                  ))}
                  <Divider />
                  <View className="px-4 py-1">
                    <TextButton onPress={beginInlineSplit} className="self-start">
                      + Split into items
                    </TextButton>
                  </View>
                </View>
              ) : (
                <Pressable
                  accessibilityRole="button"
                  onPress={beginInlineSplit}
                  className="min-h-12 flex-row items-center justify-between px-4 pb-3.5 pt-1 active:bg-surface-muted"
                >
                  <Text variant="caption" className="flex-1">
                    No items yet. Tap to add or split items.
                  </Text>
                  <ChevronRight size={16} className="text-text-muted" />
                </Pressable>
              )}
              {p.autoRuleId !== null && (
                <Text variant="caption" className="px-4 pb-3">
                  Auto-tagged by a rule
                </Text>
              )}
            </Card>

            <ListGroup>
              <View className="px-4 pb-1 pt-3.5">
                <Text variant="heading">Details</Text>
              </View>
              <View className="min-h-12 flex-row items-center justify-between px-4 py-2.5">
                <Text variant="label" className="text-text-muted">
                  Source
                </Text>
                <Text variant="body-strong">{sourceLabel}</Text>
              </View>
              {(p.kind === "paid_for_other" || p.kind === "reimbursable") && (
                <>
                  <Divider />
                  <View className="min-h-12 flex-row items-center justify-between px-4 py-2.5">
                    <Text variant="label" className="text-text-muted">
                      Status
                    </Text>
                    <View className="rounded-full bg-surface-muted px-2.5 py-1">
                      <Text variant="caption" className="font-sans-semibold text-text">
                        {statusLabel}
                      </Text>
                    </View>
                  </View>
                </>
              )}
              {p.note ? (
                <>
                  <Divider />
                  <View className="gap-0.5 px-4 py-3">
                    <Text variant="label" className="text-text-muted">
                      Note
                    </Text>
                    <Text>{p.note}</Text>
                  </View>
                </>
              ) : null}
              {(p.rawPayee && p.rawPayee !== p.shopName) || p.rawUpiId || p.source === "sms" ? (
                <>
                  <Divider />
                  <View className="px-4 py-2.5">
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Bank SMS and UPI reference"
                      accessibilityState={{ expanded: smsExpanded }}
                      onPress={() => setSmsExpanded((v) => !v)}
                      className="min-h-12 flex-row items-center justify-between gap-2 active:opacity-75"
                    >
                      <View className="flex-row items-center gap-2">
                        <MessageSquareText size={16} className="text-neem" />
                        <Text variant="label" className="text-text-muted">
                          Bank SMS &amp; UPI reference
                        </Text>
                      </View>
                      {smsExpanded ? (
                        <ChevronUp size={16} className="text-text-muted" />
                      ) : (
                        <ChevronDown size={16} className="text-text-muted" />
                      )}
                    </Pressable>
                    {smsExpanded ? (
                      <View className="mt-2 gap-1 rounded-tile border border-border bg-surface-muted p-3">
                        <Text variant="caption" selectable>
                          {[p.rawPayee, p.rawUpiId].filter(Boolean).join(" · ") || "Captured from local device message"}
                        </Text>
                        <Text variant="caption" className="text-neem">
                          Parsed locally · Never leaves this phone
                        </Text>
                      </View>
                    ) : null}
                  </View>
                </>
              ) : null}
            </ListGroup>

            {p.kind === "spend" && p.direction === "debit" && (
              <ListGroup>
                <RowLink
                  icon={<Wallet size={18} className="text-text-muted" />}
                  label="Paid for someone else"
                  className="min-h-[56px]"
                  onPress={() => {
                    setSplitError(undefined);
                    setOwedMode(true);
                  }}
                />
              </ListGroup>
            )}

            <View className="flex-row items-center gap-3">
              <Button
                size="lg"
                className="flex-1"
                onPress={() => onEdit(p)}
                icon={<Pencil size={18} className="text-on-lime" />}
              >
                Edit
              </Button>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Delete payment"
                onPress={() => onDeleted(p)}
                className="h-[52px] w-[52px] shrink-0 items-center justify-center rounded-full border border-border bg-sindoor-soft active:opacity-75"
              >
                <Trash2 size={20} className="text-sindoor" />
              </Pressable>
            </View>
          </>
        )}
        {splitError && <Text className="text-label text-sindoor">{splitError}</Text>}
      </BottomSheetScrollView>
      <PickerSheet
        open={splitPickerOpen}
        title={splitSwapKey ? "Replace item" : "Add item to split"}
        value={splitSwapKey ?? null}
        options={splitPickerOptions}
        onSelect={(key) => {
          if (splitSwapKey) {
            if (!splitSelected.includes(key)) {
              const replaced = splitSelected.map((k) => (k === splitSwapKey ? key : k));
              const nextSplit = { ...splitText };
              nextSplit[key] = nextSplit[splitSwapKey] ?? "";
              delete nextSplit[splitSwapKey];
              setSplitSelected(replaced);
              setSplitText(nextSplit);
            }
            setSplitSwapKey(null);
            return;
          }
          if (!splitSelected.includes(key)) {
            const nextKeys = [...splitSelected, key];
            setSplitSelected(nextKeys);
            setSplitText(
              updateSplitForSelection(p.amountPaise, splitSelected, nextKeys, splitText, p.discountPaise ?? 0),
            );
          }
        }}
        onClose={() => {
          setSplitPickerOpen(false);
          setSplitSwapKey(null);
        }}
        footerAction={{
          label: "+ New item",
          onPress: () => {
            setSplitSwapKey(null);
            setShowSplitNewItem(true);
          },
        }}
      />
    </>
  );
}
