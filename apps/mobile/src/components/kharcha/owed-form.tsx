import { useState } from "react";
import { View } from "react-native";
import { BottomSheetTextInput } from "@gorhom/bottom-sheet";
import { formatINR, parseRupees } from "@/lib/money";
import { Button, Chip, Text, inputClass } from "@/components/ui/primitives";

export function OwedForm({
  amountPaise,
  onCancel,
  onSave,
}: {
  amountPaise: number;
  onCancel: () => void;
  onSave: (opts: {
    kind: "paid_for_other" | "reimbursable";
    personName: string | null;
    mySharePaise: number | null;
  }) => void;
}) {
  const [kind, setKind] = useState<"paid_for_other" | "reimbursable">("paid_for_other");
  const [personName, setPersonName] = useState("");
  const [split, setSplit] = useState(false);
  const [myShareText, setMyShareText] = useState(String(Math.round(amountPaise / 2) / 100));

  const parsedShare = parseRupees(myShareText);
  const shareInvalid = split && (!parsedShare || parsedShare <= 0 || parsedShare >= amountPaise);
  const owedPaise = split && parsedShare && !shareInvalid ? amountPaise - parsedShare : amountPaise;

  return (
    <View className="gap-4">
      <View className="flex-row items-center justify-between">
        <Text variant="heading">Owed to me</Text>
        <Button variant="tertiary" size="md" onPress={onCancel}>
          Back
        </Button>
      </View>

      <View className="flex-row flex-wrap gap-2">
        <Chip
          label="Friend / personal"
          selected={kind === "paid_for_other"}
          onPress={() => setKind("paid_for_other")}
        />
        <Chip label="Work / reimbursable" selected={kind === "reimbursable"} onPress={() => setKind("reimbursable")} />
      </View>

      <View className="gap-1.5">
        <Text variant="label">Who owes you? (optional)</Text>
        <BottomSheetTextInput
          accessibilityLabel="Person or workplace"
          placeholder={kind === "reimbursable" ? "e.g. Office travel" : "e.g. Rahul"}
          placeholderClassName="text-text-faint"
          value={personName}
          onChangeText={setPersonName}
          maxLength={80}
          className={inputClass}
        />
      </View>

      <View className="gap-2">
        <View className="flex-row flex-wrap gap-2">
          <Chip label="Full amount" selected={!split} onPress={() => setSplit(false)} />
          <Chip label="Group split" selected={split} onPress={() => setSplit(true)} />
        </View>
        {split && (
          <View className="gap-1.5">
            <Text variant="label">Your own share (₹)</Text>
            <BottomSheetTextInput
              accessibilityLabel="Your share in rupees"
              keyboardType="decimal-pad"
              value={myShareText}
              onChangeText={setMyShareText}
              className={inputClass}
            />
            {shareInvalid ? (
              <Text variant="caption" className="text-sindoor">
                Enter an amount less than {formatINR(amountPaise)}.
              </Text>
            ) : (
              <Text variant="caption">
                Your spend stays {formatINR(parsedShare ?? 0)}; {formatINR(owedPaise)} tracked as owed.
              </Text>
            )}
          </View>
        )}
      </View>

      <Button
        size="md"
        disabled={shareInvalid}
        onPress={() =>
          onSave({
            kind,
            personName: personName.trim() || null,
            mySharePaise: split ? parsedShare : null,
          })
        }
      >
        {`Save · ${formatINR(owedPaise)} owed`}
      </Button>
    </View>
  );
}
