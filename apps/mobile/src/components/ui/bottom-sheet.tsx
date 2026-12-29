import { STAGE_MOTION, useMotionEnabled } from "./motion";
import { forwardRef, useCallback, useEffect, useRef, useState } from "react";
import { BackHandler, View } from "react-native";
import {
  BottomSheetBackdrop,
  BottomSheetModal,
  type BottomSheetBackgroundProps,
  type BottomSheetModalProps,
} from "@gorhom/bottom-sheet";

const backdrop = (props: React.ComponentProps<typeof BottomSheetBackdrop>) => (
  <BottomSheetBackdrop {...props} appearsOnIndex={0} disappearsOnIndex={-1} />
);

const surface = ({ style }: BottomSheetBackgroundProps) => (
  <View accessibilityViewIsModal style={style} className="rounded-t-sheet border-t border-border bg-surface-raised" />
);

const handle = () => (
  <View className="items-center rounded-t-sheet bg-surface-raised py-3">
    <View className="h-1 w-10 rounded-full bg-text-faint/40" />
  </View>
);

/** Shared modal surface, drag handle, and Android system-back dismissal for all branded Kharcha sheets. */
export const AppBottomSheetModal = forwardRef<BottomSheetModal, BottomSheetModalProps>(
  ({ onChange, ...props }, ref) => {
    const motion = useMotionEnabled();
    const innerRef = useRef<BottomSheetModal>(null);
    const [open, setOpen] = useState(false);

    const assignRef = useCallback(
      (node: BottomSheetModal | null) => {
        innerRef.current = node;
        if (typeof ref === "function") ref(node);
        else if (ref) ref.current = node;
      },
      [ref],
    );

    const handleChange = useCallback<NonNullable<BottomSheetModalProps["onChange"]>>(
      (index, position, type) => {
        setOpen(index >= 0);
        onChange?.(index, position, type);
      },
      [onChange],
    );

    useEffect(() => {
      if (!open) return;
      const sub = BackHandler.addEventListener("hardwareBackPress", () => {
        innerRef.current?.dismiss();
        return true;
      });
      return () => sub.remove();
    }, [open]);

    return (
      <BottomSheetModal
        animationConfigs={motion ? STAGE_MOTION.sheetSpring : { duration: 1 }}
        {...props}
        ref={assignRef}
        onChange={handleChange}
        backdropComponent={backdrop}
        backgroundComponent={surface}
        handleComponent={handle}
      />
    );
  },
);

AppBottomSheetModal.displayName = "AppBottomSheetModal";
