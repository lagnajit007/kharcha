import { useCallback, useState, type ReactNode } from "react";
import { View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import * as Haptics from "expo-haptics";
import { X } from "@/components/ui/icons";
import { IconButton, Text, TextButton, cn } from "@/components/ui/primitives";
import { duration, easing, spring, useMotion } from "@/theme/motion";

export type NoticeStackItem = {
  id: string;
  title: string;
  body?: string;
  action?: ReactNode;
  dismissLabel: string;
  onDismiss?: () => void;
};

const PEEK_STEP_DP = 8;
const MAX_PEEK_LAYERS = 2;
const DISMISS_DISTANCE_DP = 88;
const DISMISS_VELOCITY = 650;
const EXIT_TRANSLATE_X = 360;

function triggerExpandHaptic() {
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}

function NoticeCard({
  item,
  canExpand,
  onExpand,
  onRemove,
  elevated = false,
}: {
  item: NoticeStackItem;
  canExpand: boolean;
  onExpand?: () => void;
  onRemove: (item: NoticeStackItem) => void;
  elevated?: boolean;
}) {
  const { reduced } = useMotion();
  const translateX = useSharedValue(0);
  const opacity = useSharedValue(1);
  const [exiting, setExiting] = useState(false);

  const commitDismiss = useCallback(() => {
    onRemove(item);
  }, [item, onRemove]);

  const handleDismissPress = useCallback(() => {
    if (exiting || !item.onDismiss) return;
    setExiting(true);
    if (reduced) {
      commitDismiss();
      return;
    }
    opacity.set(withTiming(0, { duration: duration.exit, easing: easing.emphasizedAccel }));
    translateX.set(
      withTiming(
        EXIT_TRANSLATE_X,
        { duration: duration.exit, easing: easing.emphasizedAccel },
        (finished) => {
          if (finished) runOnJS(commitDismiss)();
        },
      ),
    );
  }, [commitDismiss, exiting, item.onDismiss, opacity, reduced, translateX]);

  const pan = Gesture.Pan()
    .enabled(Boolean(item.onDismiss) && !exiting)
    .activeOffsetX([-16, 16])
    .failOffsetY([-10, 10])
    .onUpdate((e) => {
      translateX.set(e.translationX);
      opacity.set(Math.max(0.25, 1 - Math.abs(e.translationX) / 260));
    })
    .onEnd((e) => {
      const shouldDismiss =
        Math.abs(e.translationX) > DISMISS_DISTANCE_DP || Math.abs(e.velocityX) > DISMISS_VELOCITY;
      if (shouldDismiss) {
        const dir = e.translationX >= 0 ? 1 : -1;
        if (reduced) {
          runOnJS(commitDismiss)();
          return;
        }
        opacity.set(withTiming(0, { duration: duration.exit, easing: easing.emphasizedAccel }));
        translateX.set(
          withTiming(
            dir * EXIT_TRANSLATE_X,
            { duration: duration.exit, easing: easing.emphasizedAccel },
            (finished) => {
              if (finished) runOnJS(commitDismiss)();
            },
          ),
        );
      } else {
        translateX.set(reduced ? 0 : withSpring(0, spring.crisp));
        opacity.set(reduced ? 1 : withTiming(1, { duration: duration.fade, easing: easing.standard }));
      }
    });

  const longPress = Gesture.LongPress()
    .enabled(canExpand && Boolean(onExpand))
    .minDuration(380)
    .onStart(() => {
      runOnJS(triggerExpandHaptic)();
      if (onExpand) runOnJS(onExpand)();
    });

  const composed = Gesture.Simultaneous(pan, longPress);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.get(),
    transform: [{ translateX: translateX.get() }],
  }));

  return (
    <GestureDetector gesture={composed}>
      <Animated.View
        style={animatedStyle}
        accessibilityActions={canExpand && onExpand ? [{ name: "expand", label: "Show all notices" }] : undefined}
        onAccessibilityAction={
          canExpand && onExpand
            ? ({ nativeEvent }) => {
                if (nativeEvent.actionName === "expand") onExpand();
              }
            : undefined
        }
        className={cn(
          "gap-2 rounded-card border border-border bg-surface p-4",
          elevated && "shadow-sm",
        )}
      >
        <View className="flex-row items-start justify-between gap-2">
          <View className="flex-1 gap-1">
            <Text variant="body-strong">{item.title}</Text>
            {item.body ? (
              <Text variant="caption" className="text-text-muted">
                {item.body}
              </Text>
            ) : null}
          </View>
          {item.onDismiss ? (
            <IconButton
              label={item.dismissLabel}
              icon={<X size={18} className="text-text-muted" />}
              onPress={handleDismissPress}
            />
          ) : null}
        </View>
        {item.action ? <View className="pt-0.5">{item.action}</View> : null}
      </Animated.View>
    </GestureDetector>
  );
}

/**
 * Interactive Home notice deck inspired by stacked notification cards.
 * Collapsed: front card + up to 2 peeking edges upward.
 * Long-press (or accessibility expand): fans cards out vertically for individual dismissal.
 */
export function NoticeStack({ items }: { items: NoticeStackItem[] }) {
  const [expanded, setExpanded] = useState(false);
  const [hiddenIds, setHiddenIds] = useState<string[]>([]);
  const { reduced } = useMotion();

  const visible = items.filter((item) => !hiddenIds.includes(item.id));

  const handleRemove = useCallback((target: NoticeStackItem) => {
    setHiddenIds((prev) => (prev.includes(target.id) ? prev : [...prev, target.id]));
    target.onDismiss?.();
  }, []);

  if (visible.length === 0) return null;

  if (expanded && visible.length > 1) {
    return (
      <View className="gap-3">
        <View className="flex-row items-center justify-between px-1">
          <Text variant="caption" className="text-text-muted">
            {visible.length} notices
          </Text>
          <TextButton accessibilityLabel="Collapse notices" onPress={() => setExpanded(false)}>
            Collapse
          </TextButton>
        </View>
        {visible.map((item) => (
          <NoticeCard key={item.id} item={item} canExpand={false} onRemove={handleRemove} />
        ))}
      </View>
    );
  }

  const peekCount = Math.min(visible.length - 1, MAX_PEEK_LAYERS);
  const topOffset = peekCount * PEEK_STEP_DP;
  const front = visible[0]!;

  return (
    <View style={{ paddingTop: topOffset }} className="relative">
      {Array.from({ length: peekCount }, (_, idx) => {
        const layer = peekCount - idx;
        const scale = 1 - layer * 0.04;
        const translateY = -layer * PEEK_STEP_DP;
        return (
          <View
            key={`peek-${layer}`}
            pointerEvents="none"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              top: topOffset,
              bottom: 0,
              transform: [{ translateY }, { scale }],
              opacity: reduced ? 0.75 : 1 - layer * 0.16,
            }}
            className="rounded-card border border-border bg-surface"
          />
        );
      })}
      <NoticeCard
        key={front.id}
        item={front}
        canExpand={visible.length > 1}
        onExpand={() => setExpanded(true)}
        onRemove={handleRemove}
        elevated={peekCount > 0}
      />
    </View>
  );
}
