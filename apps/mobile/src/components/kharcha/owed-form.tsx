import { useState } from "react";
import { Pressable, View, useColorScheme } from "react-native";
import { BottomSheetTextInput } from "@gorhom/bottom-sheet";
import { formatINR, parseRupees } from "@/lib/money";
import {
  computeSplitReconciliation,
  formatPaiseInput,
  formatSpokenRupees,
  splitEquallyPaise,
} from "@/lib/split-math";
import { Check, Plus, X } from "@/components/ui/icons";
import { Button, Card, Chip, Text, cn, inputClass } from "@/components/ui/primitives";
import { useThemeColors } from "@/components/ui/theme";

type FriendShare = {
  id: string;
  name: string;
  amountText: string;
};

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
            left: 10,
            top: 0,
            bottom: isLast ? "50%" : 0,
            width: 1.5,
            backgroundColor: lineColor,
          }}
        />
        <View
          style={{
            position: "absolute",
            left: 10,
            top: 0,
            height: 26,
            width: 14,
            borderLeftWidth: 1.5,
            borderBottomWidth: 1.5,
            borderColor: lineColor,
            borderBottomLeftRadius: 10,
          }}
        />
      </View>
      <View className="min-w-0 flex-1 pb-2.5">{children}</View>
    </View>
  );
}

export function OwedForm({
  amountPaise,
  shopName,
  hasItems = false,
  onClearItems,
  onCancel,
  onSave,
}: {
  amountPaise: number;
  shopName?: string | null;
  hasItems?: boolean;
  onClearItems?: () => void;
  onCancel: () => void;
  onSave: (opts: {
    kind: "paid_for_other" | "reimbursable";
    personName: string | null;
    mySharePaise: number | null;
    shares?: { personName?: string | null; amountPaise: number }[];
  }) => void;
}) {
  const colors = useThemeColors();
  const scheme = useColorScheme();
  const lineColor = scheme === "dark" ? colors.textFaint : colors.neem;

  const initialEqual = splitEquallyPaise(amountPaise, 2);
  const [kind, setKind] = useState<"paid_for_other" | "reimbursable">("paid_for_other");
  const [split, setSplit] = useState(false);
  const [peopleCount, setPeopleCount] = useState(2);
  const [remainderNote, setRemainderNote] = useState<number>(0);
  const [myShareText, setMyShareText] = useState(() => formatPaiseInput(initialEqual.partsPaise[0] ?? 0));
  const [friends, setFriends] = useState<FriendShare[]>(() => [
    { id: "p1", name: "", amountText: formatPaiseInput(initialEqual.partsPaise[1] ?? amountPaise) },
  ]);

  function applyEqualSplit(count: number) {
    const safeCount = Math.max(2, Math.min(8, count));
    const res = splitEquallyPaise(amountPaise, safeCount);
    setPeopleCount(safeCount);
    setRemainderNote(res.remainderPaise);
    setMyShareText(formatPaiseInput(res.partsPaise[0] ?? 0));
    setFriends((prev) =>
      Array.from({ length: safeCount - 1 }, (_, i) => ({
        id: prev[i]?.id ?? `p${i + 1}`,
        name: prev[i]?.name ?? "",
        amountText: formatPaiseInput(res.partsPaise[i + 1] ?? 0),
      })),
    );
  }

  function addPerson() {
    setSplit(true);
    applyEqualSplit(friends.length + 2);
  }

  function removePerson(id: string) {
    const remaining = friends.filter((f) => f.id !== id);
    if (!remaining.length) {
      setSplit(false);
      return;
    }
    setFriends(remaining);
    setPeopleCount(remaining.length + 1);
    setRemainderNote(0);
  }

  const mySharePaise = split ? (parseRupees(myShareText) ?? 0) : 0;
  const friendSharesPaise = split
    ? friends.map((f) => parseRupees(f.amountText) ?? 0)
    : [amountPaise];
  const allPartsPaise = [mySharePaise, ...friendSharesPaise];
  const recon = computeSplitReconciliation(amountPaise, allPartsPaise);
  const owedPaise = friendSharesPaise.reduce((s, p) => s + p, 0);
  const itemizedBlocked = split && hasItems;

  const zeroShareInvalid =
    split && (mySharePaise <= 0 || friendSharesPaise.some((p) => p <= 0) || mySharePaise >= amountPaise);
  const canSave = !itemizedBlocked && (!split || (recon.balanced && !zeroShareInvalid));

  const saveErrorText = itemizedBlocked
    ? "Items stay as bought. Mark the full payment as owed or clear items to split."
    : !split
      ? undefined
      : !recon.balanced
        ? recon.remainingPaise > 0
          ? `Remaining ${formatINR(recon.remainingPaise)} — shares must add up to ${formatINR(amountPaise)}.`
          : `Over by ${formatINR(recon.overPaise)} — reduce shares to ${formatINR(amountPaise)}.`
        : zeroShareInvalid
          ? "Each share must be above ₹0, or pick Full amount."
          : undefined;

  return (
    <View className="gap-4">
      <View className="flex-row items-center justify-between gap-2">
        <Text variant="heading">Owed to me</Text>
        <Button variant="tertiary" size="md" onPress={onCancel}>
          Back
        </Button>
      </View>

      <View className="flex-row flex-wrap gap-2">
        <Chip
          label="Paid for someone"
          selected={kind === "paid_for_other"}
          onPress={() => setKind("paid_for_other")}
        />
        <Chip label="Reimbursable" selected={kind === "reimbursable"} onPress={() => setKind("reimbursable")} />
      </View>

      <View className="flex-row flex-wrap gap-2">
        <Chip label="Full amount" selected={!split} onPress={() => setSplit(false)} />
        <Chip
          label="Split equally"
          selected={split}
          onPress={() => {
            setSplit(true);
            applyEqualSplit(Math.max(2, friends.length + 1));
          }}
        />
        {!hasItems && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Add person to split"
            onPress={addPerson}
            className="min-h-10 flex-row items-center gap-1 rounded-full bg-surface-muted px-3.5 active:opacity-80"
          >
            <Plus size={14} className="text-neem" />
            <Text variant="label" className="text-neem">
              Add person
            </Text>
          </Pressable>
        )}
      </View>

      {split && hasItems && (
        <Card className="gap-2.5 bg-haldi-soft">
          <Text variant="body-strong">Items stay with the payment</Text>
          <Text variant="caption">
            Tagged items stay attached to what was bought. Mark the full {formatINR(amountPaise)} as owed to keep items,
            or clear items first to split the amount.
          </Text>
          <View className="flex-row flex-wrap gap-2">
            <Button size="md" variant="secondary" onPress={() => setSplit(false)}>
              {`Mark full ${formatINR(amountPaise)} as owed`}
            </Button>
            {onClearItems && (
              <Button
                size="md"
                variant="tertiary"
                onPress={() => {
                  onClearItems();
                  applyEqualSplit(2);
                }}
              >
                Clear items and split
              </Button>
            )}
          </View>
        </Card>
      )}

      {split && !hasItems && (
        <View className="flex-row flex-wrap items-center justify-between gap-2 rounded-card border border-border bg-surface-muted px-3.5 py-2">
          <Text variant="label">People in split</Text>
          <View className="flex-row items-center gap-1.5">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Fewer people in split"
              disabled={peopleCount <= 2}
              onPress={() => applyEqualSplit(peopleCount - 1)}
              className={cn(
                "h-12 w-12 items-center justify-center rounded-full bg-surface active:opacity-80",
                peopleCount <= 2 && "opacity-40",
              )}
            >
              <Text variant="heading">−</Text>
            </Pressable>
            <Text variant="body-strong" className="min-w-7 text-center" style={{ fontVariant: ["tabular-nums"] }}>
              {peopleCount}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="More people in split"
              disabled={peopleCount >= 8}
              onPress={() => applyEqualSplit(peopleCount + 1)}
              className={cn(
                "h-12 w-12 items-center justify-center rounded-full bg-surface active:opacity-80",
                peopleCount >= 8 && "opacity-40",
              )}
            >
              <Text variant="heading">+</Text>
            </Pressable>
          </View>
        </View>
      )}

      {/* Visual split tree */}
      <View className="gap-0">
        <View className="flex-row items-center justify-between gap-2 rounded-card border border-border bg-surface-muted px-3.5 py-3">
          <View className="min-w-0 flex-1">
            <Text variant="caption" className="text-text-muted">
              Total payment
            </Text>
            <Text variant="body-strong" numberOfLines={1}>
              {shopName ?? "Payment"}
            </Text>
          </View>
          <Text variant="heading" style={{ fontVariant: ["tabular-nums"] }}>
            {formatINR(amountPaise)}
          </Text>
        </View>

        <View className="pl-2 pt-2">
          {split && (
            <TreeBranch
              lineColor={lineColor}
              isLast={false}
              accessibilityLabel={`Your share, ${formatSpokenRupees(mySharePaise)}, ${recon.percentages[0] ?? 0} percent`}
            >
              <View className="gap-1.5 rounded-card border border-border bg-surface p-3">
                <View className="flex-row flex-wrap items-center justify-between gap-2">
                  <View className="min-w-0 flex-1 flex-row items-center gap-2">
                    <Text variant="body-strong">Your share</Text>
                    <View className="rounded-full bg-lime-soft px-2 py-0.5">
                      <Text variant="caption" className="font-sans-semibold text-neem">
                        {`${recon.percentages[0] ?? 0}%`}
                      </Text>
                    </View>
                  </View>
                  <BottomSheetTextInput
                    accessibilityLabel="Your share in rupees"
                    keyboardType="decimal-pad"
                    value={myShareText}
                    onChangeText={(t) => {
                      setRemainderNote(0);
                      setMyShareText(t);
                    }}
                    className={cn(inputClass, "min-h-12 w-28 text-right")}
                  />
                </View>
                {remainderNote > 0 && (
                  <Text variant="caption" className="text-text-muted">
                    {`Includes ${remainderNote}p rounding remainder so shares add up`}
                  </Text>
                )}
              </View>
            </TreeBranch>
          )}

          {(split ? friends : [friends[0]!]).map((friend, idx, arr) => {
            const branchPaise = split ? (friendSharesPaise[idx] ?? 0) : amountPaise;
            const pct = split ? (recon.percentages[idx + 1] ?? 0) : 100;
            const label = friend.name.trim() ? `Owed by ${friend.name.trim()}` : "Owed to me";
            return (
              <TreeBranch
                key={friend.id}
                lineColor={lineColor}
                isLast={idx === arr.length - 1}
                accessibilityLabel={`${label}, ${formatSpokenRupees(branchPaise)}, ${pct} percent`}
              >
                <View className="gap-2 rounded-card border border-border bg-surface p-3">
                  <View className="flex-row flex-wrap items-center justify-between gap-2">
                    <View className="rounded-full bg-haldi-soft px-2.5 py-0.5">
                      <Text variant="caption" className="font-sans-semibold text-text">
                        Owed to me
                      </Text>
                    </View>
                    <View className="flex-row items-center gap-2">
                      <View className="rounded-full bg-surface-muted px-2 py-0.5">
                        <Text variant="caption" style={{ fontVariant: ["tabular-nums"] }}>
                          {`${pct}%`}
                        </Text>
                      </View>
                      {split && friends.length > 1 && (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Remove ${friend.name.trim() || "person"}`}
                          onPress={() => removePerson(friend.id)}
                          className="h-12 w-12 items-center justify-center rounded-full active:bg-surface-muted"
                        >
                          <X size={16} className="text-text-muted" />
                        </Pressable>
                      )}
                    </View>
                  </View>

                  <View className="flex-row flex-wrap items-center gap-2">
                    <BottomSheetTextInput
                      accessibilityLabel={`Person or workplace ${idx + 1}`}
                      placeholder={kind === "reimbursable" ? "e.g. Office travel" : "Friend name (optional)"}
                      placeholderTextColor={colors.textFaint}
                      value={friend.name}
                      onChangeText={(name) =>
                        setFriends((prev) => prev.map((item) => (item.id === friend.id ? { ...item, name } : item)))
                      }
                      maxLength={80}
                      className={cn(inputClass, "min-h-12 min-w-[140px] flex-1")}
                    />
                    {split ? (
                      <BottomSheetTextInput
                        accessibilityLabel={`Owed amount for ${friend.name.trim() || `person ${idx + 1}`}`}
                        keyboardType="decimal-pad"
                        value={friend.amountText}
                        onChangeText={(amountText) => {
                          setRemainderNote(0);
                          setFriends((prev) =>
                            prev.map((item) => (item.id === friend.id ? { ...item, amountText } : item)),
                          );
                        }}
                        className={cn(inputClass, "min-h-12 w-28 text-right")}
                      />
                    ) : (
                      <Text variant="body-strong" style={{ fontVariant: ["tabular-nums"] }}>
                        {formatINR(amountPaise)}
                      </Text>
                    )}
                  </View>
                </View>
              </TreeBranch>
            );
          })}
        </View>
      </View>

      {split && !hasItems && (
        <View
          accessibilityLiveRegion="polite"
          className={cn(
            "flex-row items-center gap-2 rounded-card px-3.5 py-2.5",
            recon.balanced && !zeroShareInvalid ? "bg-lime-soft" : "bg-haldi-soft",
          )}
        >
          {recon.balanced && !zeroShareInvalid && <Check size={16} className="text-neem" />}
          <Text variant="label" className="flex-1 text-text" style={{ fontVariant: ["tabular-nums"] }}>
            {recon.balanced && !zeroShareInvalid
              ? `Adds up · ${formatINR(amountPaise)}`
              : recon.remainingPaise > 0
                ? `Remaining ${formatINR(recon.remainingPaise)}`
                : recon.overPaise > 0
                  ? `Over by ${formatINR(recon.overPaise)}`
                  : "Check split amounts"}
          </Text>
        </View>
      )}

      {saveErrorText && (
        <Text variant="caption" className="text-sindoor" accessibilityRole="alert">
          {saveErrorText}
        </Text>
      )}

      <Button
        size="lg"
        disabled={!canSave}
        onPress={() => {
          if (split) {
            onSave({
              kind,
              personName: friends[0]?.name.trim() || null,
              mySharePaise,
              shares: friends.map((f, idx) => ({
                personName: f.name.trim() || null,
                amountPaise: friendSharesPaise[idx] ?? 0,
              })),
            });
          } else {
            onSave({
              kind,
              personName: friends[0]?.name.trim() || null,
              mySharePaise: null,
            });
          }
        }}
      >
        {`Save · ${formatINR(owedPaise)} owed`}
      </Button>
    </View>
  );
}
