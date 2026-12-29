import { STAGE_MOTION, useMotionEnabled } from "./motion";
import { forwardRef, useCallback, useEffect, useRef, useState } from "react";
import { BackHandler, View } from "react-native";
import {
  BottomSheetBackdrop,
  BottomSheetModal,
  type BottomSheetBackgroundProps,
  type BottomSheetModalProps,
} from "@gorhom/bottom-sheet";
import { cn } from "./primitives";

const backdrop = (props: React.ComponentProps<typeof BottomSheetBackdrop>) => (
  <BottomSheetBackdrop {...props} appearsOnIndex={0} disappearsOnIndex={-1} />
);

/** Seamless top spacer without a contrasting strip or thin divider bar. */
const seamlessHandle = () => <View className="h-3" />;

/** Shared modal surface and Android system-back dismissal for all branded Kharcha sheets. */
export const AppBottomSheetModal = forwardRef<
  BottomSheetModal,
  BottomSheetModalProps & { surfaceClassName?: string }
>(({ onChange, surfaceClassName = "bg-surface-raised", ...props }, ref) => {
  const motion = useMotionEnabled();
  const innerRef = useRef<BottomSheetModal>(null);
  const [open, setOpen] = useState(false);

  const renderBackground = useCallback(
    ({ style }: BottomSheetBackgroundProps) => (
      <View
        accessibilityViewIsModal
        style={style}
        className={cn("overflow-hidden rounded-t-sheet", surfaceClassName)}
      />
    ),
    [surfaceClassName],
  );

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
      backgroundComponent={renderBackground}
      handleComponent={seamlessHandle}
    />
  );
});

AppBottomSheetModal.displayName = "AppBottomSheetModal";
