import { forwardRef } from "react";
import { View } from "react-native";
import {
  BottomSheetBackdrop,
  BottomSheetModal,
  type BottomSheetBackgroundProps,
  type BottomSheetModalProps,
} from "@gorhom/bottom-sheet";

const backdrop = (props: React.ComponentProps<typeof BottomSheetBackdrop>) => (
  <BottomSheetBackdrop {...props} appearsOnIndex={0} disappearsOnIndex={-1} />
);

const surface = ({ style }: BottomSheetBackgroundProps) => <View style={style} className="rounded-t-sheet bg-surface" />;

const handle = () => (
  <View className="items-center rounded-t-sheet bg-surface py-3">
    <View className="h-1 w-10 rounded-full bg-border" />
  </View>
);

/** Shared modal surface and drag handle for all branded Kharcha sheets. */
export const AppBottomSheetModal = forwardRef<BottomSheetModal, BottomSheetModalProps>((props, ref) => (
  <BottomSheetModal
    {...props}
    ref={ref}
    backdropComponent={backdrop}
    backgroundComponent={surface}
    handleComponent={handle}
  />
));

AppBottomSheetModal.displayName = "AppBottomSheetModal";
