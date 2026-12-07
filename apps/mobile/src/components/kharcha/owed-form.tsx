import { useMemo, useRef, useState } from "react";
import { Pressable, View } from "react-native";
import Animated, { FadeIn, LinearTransition } from "react-native-reanimated";
import { BottomSheetModal, BottomSheetTextInput, BottomSheetView } from "@gorhom/bottom-sheet";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { formatINR, parseRupees } from "@/lib/money";
import { sanitizeDecimalInput } from "@/lib/split";
import {
  computeSplitReconciliation,
  formatPaiseInput,
  formatSpokenRupees,
  splitEquallyPaise,
} from "@/lib/split-math";
import { Check, ChevronLeft, X } from "@/components/ui/icons";
import { PickerSheet, type PickerOption } from "@/components/ui/PickerSheet";
import { AppBottomSheetModal } from "@/components/ui/bottom-sheet";
import {
  Button,
  Card,
  DashedDivider,
  SegmentedControl,
  Text,
  TextButton,
  cn,
  inputClass,
} from "@/components/ui/primitives";
import { useThemeColors } from "@/components/ui/theme";
import { useMotion } from "@/theme/motion";

type FriendShare = {
  id: string;
  name: string;
  amountText: string;
};

type FlowTab = "mine" | "owed_to_me" | "reimbursable";
type SplitMode = "full" | "equal" | "custom";

const FLOW_OPTIONS = [
  { value: "mine", label: "Mine" },
  { value: "owed_to_me", label: "Owed to me" },
  { value: "reimbursable", label: "Reimbursable" },
] as const;

const SPLIT_OPTIONS = [
  { value: "full", label: "Full" },
  { value: "equal", label: "Equal" },
  { value: "custom", label: "Custom" },
] as const;

function TreeBranch({
  lineColor,
  isLast,
  accessibilityLabel,
  children,
}: {
  lineColor: string;
  isLast: boolean;
  accessibilityLabel: string;
  children: React.ReactNode;
}) {
  return (
    <View className="flex-row items-stretch" accessible accessibilityLabel={accessibilityLabel}>
      <View className="w-6 items-center">
        <View
          style={{
            position: "absolute",
            left: 11,
            top: 0,
            bottom: isLast ? "50%" : 0,
            width: 1,
            backgroundColor: lineColor,
          }}
        />
        <View
          style={{
            position: "absolute",
            left: 11,
            top: 0,
            height: 24,
            width: 13,
            borderLeftWidth: 1,
            borderBottomWidth: 1,
            borderColor: lineColor,
            borderBottomLeftRadius: 8,
          }}
        />
      </View>
      <View className="min-w-0 flex-1">{children}</View>
    </View>
  );
}

/**
 * Spec §2.5 "Owed to me" / split sheet: unified 3-way segmented mode (Mine / Owed to me /
 * Reimbursable), Linear-style 1 px tree with no child cards, pre-filled person modal picker, and
 * inline Full / Equal / Custom rounding-safe controls.
 */
export function OwedForm({
  amountPaise,
  shopName,
  occurredLabel = "Today",
  recentPeople = [],
  hasItems = false,
  onClearItems,
  onMarkMine,
  onCancel,
  onSave,
}: {
  amountPaise: number;
  shopName?: string | null;
  occurredLabel?: string;
  recentPeople?: string[];
  hasItems?: boolean;
  onClearItems?: () => void;
  onMarkMine?: () => void;
  onCancel: () => void;
  onSave: (opts: {
    kind: "paid_for_other" | "reimbursable";
    personName: string | null;
    mySharePaise: number | null;
    shares?: { personName?: string | null; amountPaise: number }[];
  }) => void;
}) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const { reduced } = useMotion();
  const lineColor = colors.border;

  const defaultPerson = shopName?.trim() ?? "";
  const initialEqual = splitEquallyPaise(amountPaise, 2);

  const [flow, setFlow] = useState<FlowTab>("owed_to_me");
  const [splitMode, setSplitMode] = useState<SplitMode>("full");
  const [myShareText, setMyShareText] = useState(() => formatPaiseInput(initialEqual.partsPaise[0] ?? 0));
  const [friends, setFriends] = useState<FriendShare[]>(() => [
    { id: "p1", name: defaultPerson, amountText: formatPaiseInput(initialEqual.partsPaise[1] ?? amountPaise) },
  ]);
  const [reimbFrom, setReimbFrom] = useState(defaultPerson);
  const [editingPersonId, setEditingPersonId] = useState<string | null>(null);
  const [newPersonOpen, setNewPersonOpen] = useState(false);
  const [newPersonName, setNewPersonName] = useState("");
  const newPersonSheetRef = useRef<BottomSheetModal>(null);

  const isSplit = flow === "owed_to_me" && splitMode !== "full";

  function applyEqualSplit(count: number) {
    const safeCount = Math.max(2, Math.min(8, count));
    const res = splitEquallyPaise(amountPaise, safeCount);
    setMyShareText(formatPaiseInput(res.partsPaise[0] ?? 0));
    setFriends((prev) =>
      Array.from({ length: safeCount - 1 }, (_, i) => ({
        id: prev[i]?.id ?? `p${i + 1}`,
        name: prev[i]?.name ?? "",
        amountText: formatPaiseInput(res.partsPaise[i + 1] ?? 0),
      })),
    );
  }

  function handleSplitModeChange(next: SplitMode) {
    setSplitMode(next);
    if (next === "equal") {
      applyEqualSplit(Math.max(2, friends.length + 1));
    } else if (next === "custom") {
      if (splitMode === "full") {
        applyEqualSplit(Math.max(2, friends.length + 1));
      }
    }
  }

  function addPerson() {
    setSplitMode("equal");
    applyEqualSplit(friends.length + 2);
  }

  function removePerson(id: string) {
    const remaining = friends.filter((f) => f.id !== id);
    if (!remaining.length) {
      setSplitMode("full");
      return;
    }
    setFriends(remaining);
    if (splitMode === "equal") {
      applyEqualSplit(remaining.length + 1);
    }
  }

  const personOptions = useMemo<PickerOption[]>(() => {
    const seen = new Set<string>();
    const list: PickerOption[] = [];
    const candidates = [defaultPerson, ...recentPeople, ...friends.map((f) => f.name)];
    for (const c of candidates) {
      const clean = c.trim();
      if (!clean || seen.has(clean.toLowerCase())) continue;
      seen.add(clean.toLowerCase());
      list.push({ value: clean, label: clean });
    }
    return list;
  }, [defaultPerson, recentPeople, friends]);

  const mySharePaise = isSplit ? (parseRupees(myShareText) ?? 0) : flow === "mine" ? amountPaise : 0;
  const friendSharesPaise =
    flow === "owed_to_me"
      ? isSplit
        ? friends.map((f) => parseRupees(f.amountText) ?? 0)
        : [amountPaise]
      : flow === "reimbursable"
        ? [amountPaise]
        : [];
  const allPartsPaise = [mySharePaise, ...friendSharesPaise];
  const recon = computeSplitReconciliation(amountPaise, allPartsPaise);
  const owedPaise = friendSharesPaise.reduce((s, p) => s + p, 0);
  const itemizedBlocked = isSplit && hasItems;
  const zeroShareInvalid =
    isSplit && (mySharePaise <= 0 || friendSharesPaise.some((p) => p <= 0) || mySharePaise >= amountPaise);
  const canSaveOwed = !itemizedBlocked && (!isSplit || (recon.balanced && !zeroShareInvalid));

  const editingTarget = friends.find((f) => f.id === editingPersonId) ?? null;

  return (
    <View className="gap-4">
      {/* 1. Header + summary caption + dashed divider */}
      <View className="gap-3">
        <View className="flex-row items-center gap-2">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Go back"
            hitSlop={6}
            onPress={onCancel}
            className="-ml-2 h-11 w-11 items-center justify-center rounded-full active:bg-surface-muted"
          >
            <ChevronLeft size={24} className="text-text" />
          </Pressable>
          <View className="flex-1 gap-0.5">
            <Text variant="heading">Who owes you?</Text>
            <Text variant="caption" numberOfLines={1}>
              {[shopName?.trim() || "Payment", formatINR(amountPaise), occurredLabel].join(" · ")}
            </Text>
          </View>
        </View>
        <DashedDivider />
      </View>

      {/* 2. Single 3-way segmented control */}
      <SegmentedControl options={FLOW_OPTIONS} value={flow} onChange={setFlow} />

      <Animated.View
        key={flow}
        entering={reduced ? undefined : FadeIn.duration(200)}
        layout={reduced ? undefined : LinearTransition.duration(200)}
        className="gap-4"
      >
        {flow === "mine" && (
          <View className="gap-4 py-1">
            <Text className="text-text-muted">Counted in your own spend.</Text>
            <Button
              size="lg"
              onPress={() => {
                if (onMarkMine) onMarkMine();
                else onCancel();
              }}
            >
              Save · Count as mine
            </Button>
          </View>
        )}

        {flow === "reimbursable" && (
          <View className="gap-4">
            <Text className="text-text-muted">Excluded from your spend until you mark it received.</Text>
            <View className="gap-1.5">
              <Text variant="label">From whom (optional)</Text>
              <BottomSheetTextInput
                accessibilityLabel="From whom"
                placeholder="e.g. Office travel or client"
                placeholderTextColor={colors.textFaint}
                value={reimbFrom}
                onChangeText={setReimbFrom}
                maxLength={80}
                className={inputClass}
              />
            </View>
            <Text variant="caption" className="text-center" style={{ fontVariant: ["tabular-nums"] }}>
              {`Your spend ${formatINR(0)} · Owed to you ${formatINR(amountPaise)}`}
            </Text>
            <Button
              size="lg"
              onPress={() =>
                onSave({
                  kind: "reimbursable",
                  personName: reimbFrom.trim() || null,
                  mySharePaise: null,
                })
              }
            >
              {`Save · ${formatINR(amountPaise)} owed`}
            </Button>
          </View>
        )}

        {flow === "owed_to_me" && (
          <View className="gap-4">
            {itemizedBlocked && (
              <Card className="gap-2.5 bg-haldi-soft">
                <Text variant="body-strong">Items stay with the payment</Text>
                <Text variant="caption">
                  Tagged items stay attached to what was bought. Mark the full {formatINR(amountPaise)} as owed to keep
                  items, or clear items first to split the amount.
                </Text>
                <View className="flex-row flex-wrap gap-2">
                  <Button size="md" variant="secondary" onPress={() => handleSplitModeChange("full")}>
                    {`Mark full ${formatINR(amountPaise)} as owed`}
                  </Button>
                  {onClearItems && (
                    <Button
                      size="md"
                      variant="tertiary"
                      onPress={() => {
                        onClearItems();
                        handleSplitModeChange("equal");
                      }}
                    >
                      Clear items and split
                    </Button>
                  )}
                </View>
              </Card>
            )}

            {/* 3. Linear-style flat tree (no child containers) */}
            <View className="gap-1">
              <View className="min-h-11 flex-row items-center justify-between gap-2 px-1">
                <Text variant="body-strong" numberOfLines={1} className="flex-1" style={{ fontVariant: ["tabular-nums"] }}>
                  {`${formatINR(amountPaise)}  ${shopName?.trim() ? `${shopName.trim()} payment` : "Total payment"}`}
                </Text>
              </View>

              <View className="pl-3">
                {isSplit && (
                  <TreeBranch
                    lineColor={lineColor}
                    isLast={false}
                    accessibilityLabel={`You, ${formatSpokenRupees(mySharePaise)}`}
                  >
                    <View className="min-h-12 flex-row items-center justify-between gap-2 pr-1">
                      <View className="min-w-0 flex-1 flex-row items-center gap-2.5">
                        <View className="h-6 w-6 items-center justify-center rounded-full bg-lime-soft">
                          <Text variant="caption" className="font-sans-bold text-neem">
                            Y
                          </Text>
                        </View>
                        <Text variant="body-strong" numberOfLines={1}>
                          You
                        </Text>
                      </View>
                      {splitMode === "custom" ? (
                        <BottomSheetTextInput
                          accessibilityLabel="Your share in rupees"
                          keyboardType="decimal-pad"
                          inputMode="decimal"
                          value={myShareText}
                          onChangeText={(t) => setMyShareText(sanitizeDecimalInput(t))}
                          className={cn(inputClass, "min-h-11 w-24 text-right")}
                        />
                      ) : (
                        <Text variant="body-strong" style={{ fontVariant: ["tabular-nums"] }}>
                          {formatINR(mySharePaise)}
                        </Text>
                      )}
                    </View>
                  </TreeBranch>
                )}

                {(isSplit ? friends : [friends[0]!]).map((friend, idx, arr) => {
                  const branchPaise = isSplit ? (friendSharesPaise[idx] ?? 0) : amountPaise;
                  const personLabel = friend.name.trim() || "Someone";
                  const initial = personLabel.charAt(0).toUpperCase();
                  return (
                    <TreeBranch
                      key={friend.id}
                      lineColor={lineColor}
                      isLast={idx === arr.length - 1}
                      accessibilityLabel={`${personLabel}, owes ${formatSpokenRupees(branchPaise)}, double-tap to edit`}
                    >
                      <View className="min-h-12 flex-row items-center justify-between gap-2 pr-1">
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`${personLabel}, owes ${formatSpokenRupees(branchPaise)}, double-tap to edit`}
                          onPress={() => setEditingPersonId(friend.id)}
                          className="min-h-12 min-w-0 flex-1 flex-row items-center gap-2.5 active:opacity-75"
                        >
                          <View className="h-6 w-6 items-center justify-center rounded-full bg-haldi-soft">
                            <Text variant="caption" className="font-sans-bold text-on-light">
                              {initial}
                            </Text>
                          </View>
                          <Text variant="body-strong" numberOfLines={1} className="shrink">
                            {friend.name.trim() ? friend.name.trim() : "Select person"}
                          </Text>
                          <Text variant="caption">(owed)</Text>
                        </Pressable>

                        <View className="flex-row items-center gap-1.5">
                          {splitMode === "custom" ? (
                            <BottomSheetTextInput
                              accessibilityLabel={`Owed amount for ${personLabel}`}
                              keyboardType="decimal-pad"
                              inputMode="decimal"
                              value={friend.amountText}
                              onChangeText={(t) => {
                                const cleaned = sanitizeDecimalInput(t);
                                setFriends((prev) =>
                                  prev.map((item) => (item.id === friend.id ? { ...item, amountText: cleaned } : item)),
                                );
                              }}
                              className={cn(inputClass, "min-h-11 w-24 text-right")}
                            />
                          ) : (
                            <Text variant="body-strong" style={{ fontVariant: ["tabular-nums"] }}>
                              {formatINR(branchPaise)}
                            </Text>
                          )}
                          {isSplit && friends.length > 1 && (
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={`Remove ${personLabel}`}
                              hitSlop={6}
                              onPress={() => removePerson(friend.id)}
                              className="h-10 w-10 items-center justify-center rounded-full active:bg-surface-muted"
                            >
                              <X size={16} className="text-text-muted" />
                            </Pressable>
                          )}
                        </View>
                      </View>
                    </TreeBranch>
                  );
                })}
              </View>

              {!hasItems && (
                <TextButton className="self-start pl-3" onPress={addPerson}>
                  + Add person
                </TextButton>
              )}
            </View>

            {/* Inline 3-option split mode directly below the tree */}
            <SegmentedControl options={SPLIT_OPTIONS} value={splitMode} onChange={handleSplitModeChange} />

            {/* Live balance check for split modes */}
            {isSplit && !hasItems && (
              <View accessibilityLiveRegion="polite" className="flex-row items-center gap-2 px-1">
                {recon.balanced && !zeroShareInvalid ? (
                  <>
                    <Check size={16} className="text-neem" />
                    <Text variant="label" className="text-neem">
                      All assigned
                    </Text>
                  </>
                ) : (
                  <View className="rounded-full bg-haldi-soft px-3 py-1">
                    <Text variant="label" className="text-on-light" style={{ fontVariant: ["tabular-nums"] }}>
                      {recon.remainingPaise > 0
                        ? `${formatINR(recon.remainingPaise)} left to assign`
                        : recon.overPaise > 0
                          ? `Over by ${formatINR(recon.overPaise)}`
                          : "Each share must be above ₹0"}
                    </Text>
                  </View>
                )}
              </View>
            )}

            {/* 6. Plain summary line */}
            <Text variant="caption" className="text-center" style={{ fontVariant: ["tabular-nums"] }}>
              {`Your spend ${formatINR(mySharePaise)} · Owed to you ${formatINR(owedPaise)}`}
            </Text>

            {/* 7. Sticky primary */}
            <Button
              size="lg"
              disabled={!canSaveOwed}
              onPress={() => {
                if (isSplit) {
                  onSave({
                    kind: "paid_for_other",
                    personName: friends[0]?.name.trim() || null,
                    mySharePaise,
                    shares: friends.map((f, idx) => ({
                      personName: f.name.trim() || null,
                      amountPaise: friendSharesPaise[idx] ?? 0,
                    })),
                  });
                } else {
                  onSave({
                    kind: "paid_for_other",
                    personName: friends[0]?.name.trim() || null,
                    mySharePaise: null,
                  });
                }
              }}
            >
              {`Save · ${formatINR(owedPaise)} owed`}
            </Button>
          </View>
        )}
      </Animated.View>

      <PickerSheet
        open={editingPersonId !== null}
        title="Who owes this?"
        value={editingTarget?.name.trim() || null}
        options={personOptions}
        onSelect={(val) => {
          if (!editingPersonId) return;
          setFriends((prev) => prev.map((f) => (f.id === editingPersonId ? { ...f, name: val } : f)));
          setEditingPersonId(null);
        }}
        onClose={() => setEditingPersonId(null)}
        footerAction={{
          label: "+ New person",
          onPress: () => {
            setNewPersonName(editingTarget?.name ?? "");
            setNewPersonOpen(true);
            setTimeout(() => newPersonSheetRef.current?.present(), 80);
          },
        }}
      />

      <AppBottomSheetModal
        ref={newPersonSheetRef}
        enableDynamicSizing
        maxDynamicContentSize={280}
        onDismiss={() => setNewPersonOpen(false)}
        keyboardBehavior="interactive"
        android_keyboardInputMode="adjustResize"
      >
        {newPersonOpen ? (
          <BottomSheetView className="gap-4 px-5 pb-6 pt-1" style={{ paddingBottom: Math.max(insets.bottom, 16) + 8 }}>
            <Text variant="heading">New person</Text>
            <BottomSheetTextInput
              accessibilityLabel="Person name"
              placeholder="Name"
              placeholderTextColor={colors.textFaint}
              value={newPersonName}
              onChangeText={setNewPersonName}
              autoFocus
              maxLength={80}
              className={inputClass}
            />
            <Button
              size="lg"
              disabled={!newPersonName.trim()}
              onPress={() => {
                const targetId = editingPersonId ?? friends[0]?.id;
                const clean = newPersonName.trim();
                if (targetId && clean) {
                  setFriends((prev) => prev.map((f) => (f.id === targetId ? { ...f, name: clean } : f)));
                }
                setEditingPersonId(null);
                newPersonSheetRef.current?.dismiss();
              }}
            >
              Use name
            </Button>
          </BottomSheetView>
        ) : null}
      </AppBottomSheetModal>
    </View>
  );
}
