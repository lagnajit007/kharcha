import { useState } from "react";
import { Alert, View } from "react-native";
import { useDb } from "@/db/provider";
import { upsertGoal, type GoalRow } from "@/db/repo";
import { formatINR, parseRupees } from "@/lib/money";
import { useHideAmounts } from "@/components/ui/hide-amounts";
import { Button, Chip, Input } from "@/components/ui/primitives";

export function confirmGoalRemoval(goal: GoalRow, remove: () => void) {
  Alert.alert("Remove goal?", "Stop tracking the monthly limit for " + goal.name + "? Your payments will stay.", [
    { text: "Keep", style: "cancel" },
    { text: "Remove", style: "destructive", onPress: remove },
  ]);
}

export function GoalEditor({
  goal,
  itemId,
  categoryId,
  onSaved,
}: {
  goal?: GoalRow | null;
  itemId?: number | null;
  categoryId?: number | null;
  onSaved: () => void;
}) {
  const { mutate } = useDb();
  const { hidden } = useHideAmounts();
  const [countMode, setCountMode] = useState(!goal?.limitPaise && !!goal?.limitCount);
  const [limit, setLimit] = useState(() =>
    goal?.limitPaise
      ? hidden
        ? ""
        : formatINR(goal.limitPaise).replace(/[^0-9.]/g, "")
      : String(goal?.limitCount ?? ""),
  );
  const [goalError, setGoalError] = useState<string>();
  function saveGoal() {
    const limitPaise = countMode ? null : parseRupees(limit);
    const limitCount = countMode && /^\d+$/.test(limit) ? Number(limit) : null;
    if (countMode && (!limitCount || !Number.isSafeInteger(limitCount)))
      return setGoalError("Enter a positive whole number");
    if (!countMode && !limitPaise) return setGoalError("Enter a monthly limit in rupees");
    try {
      mutate((db) => upsertGoal(db, { itemId, categoryId, limitPaise, limitCount }));
      onSaved();
    } catch {
      setGoalError("Could not save this goal. Try again.");
    }
  }

  return (
    <View className="gap-3">
      <View className="flex-row flex-wrap gap-2">
        {[false, true].map((count) => (
          <Chip
            key={String(count)}
            label={count ? "Payment count" : "Amount"}
            selected={countMode === count}
            onPress={() => {
              if (countMode !== count) {
                setLimit("");
                setGoalError(undefined);
                setCountMode(count);
              }
            }}
          />
        ))}
      </View>
      <Input
        label={countMode ? "Payments per month" : "Monthly limit in rupees"}
        keyboardType={countMode ? "number-pad" : "decimal-pad"}
        value={limit}
        onChangeText={(value) => {
          setLimit(value);
          setGoalError(undefined);
        }}
        error={goalError}
      />
      <Button variant="secondary" size="md" disabled={!itemId && !categoryId} onPress={saveGoal}>
        Save goal
      </Button>
    </View>
  );
}
