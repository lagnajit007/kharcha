import { Pressable, Text as RNText } from "react-native";
import { Plus } from "@/components/ui/icons";

export function QuickAddButton({
  compact,
  bottomOffset,
  onPress,
}: {
  compact: boolean;
  bottomOffset: number;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Add payment"
      onPress={onPress}
      style={{ bottom: bottomOffset, elevation: 4 }}
      className={`absolute right-5 h-[52px] items-center justify-center rounded-full bg-lime active:scale-[0.96] active:bg-lime-strong ${compact ? "w-[52px]" : "flex-row gap-2.5 px-5"}`}
    >
      <Plus size={22} strokeWidth={2.1} className="text-on-lime" />
      {!compact && <RNText className="font-sans-bold text-label text-on-lime">Add payment</RNText>}
    </Pressable>
  );
}
