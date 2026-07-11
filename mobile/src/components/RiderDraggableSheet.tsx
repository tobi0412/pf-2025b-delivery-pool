import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, StyleSheet, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { riderUi } from '../theme/rider-ui';

export type SheetSnap = 'collapsed' | 'half' | 'expanded';

type Props = {
  children: (api: { cycleSnap: () => void; snap: SheetSnap }) => React.ReactNode;
  stageHeight?: number;
  snapFractions?: [number, number, number];
  initialSnap?: SheetSnap;
  onSnapChange?: (snap: SheetSnap) => void;
};

const DEFAULT_SNAPS: [number, number, number] = [0.26, 0.52, 0.88];

function snapIndexToName(index: number): SheetSnap {
  if (index === 0) return 'collapsed';
  if (index === 1) return 'half';
  return 'expanded';
}

function nearestSnapIndex(height: number, snaps: number[]): number {
  let best = 0;
  let bestDist = Math.abs(height - snaps[0]);
  for (let i = 1; i < snaps.length; i++) {
    const d = Math.abs(height - snaps[i]);
    if (d < bestDist) {
      bestDist = d;
      best = i;
    }
  }
  return best;
}

export default function RiderDraggableSheet({
  children,
  stageHeight: stageHeightProp,
  snapFractions = DEFAULT_SNAPS,
  initialSnap = 'collapsed',
  onSnapChange,
}: Props) {
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const parentHeight = Math.max(
    stageHeightProp ?? 0,
    windowHeight * 0.5,
  );

  const [snap, setSnap] = useState<SheetSnap>(initialSnap);

  const snapHeights = useMemo(
    () =>
      snapFractions.map((f) =>
        Math.max(140, Math.round(parentHeight * f) + insets.bottom * 0.2),
      ),
    [parentHeight, snapFractions, insets.bottom],
  );

  const initialIndex =
    initialSnap === 'half' ? 1 : initialSnap === 'expanded' ? 2 : 0;

  const initialHeight = snapHeights[initialIndex] ?? snapHeights[0];
  const sheetHeight = useSharedValue(initialHeight);
  const minHeight = useSharedValue(snapHeights[0] ?? initialHeight);
  const maxHeight = useSharedValue(snapHeights[snapHeights.length - 1] ?? initialHeight);
  const dragStartValue = useSharedValue(initialHeight);
  const dragStartHeight = useRef(snapHeights[initialIndex] ?? snapHeights[0]);
  const currentSnapIndex = useRef(initialIndex);
  const snapHeightsRef = useRef(snapHeights);
  snapHeightsRef.current = snapHeights;

  useEffect(() => {
    minHeight.value = snapHeights[0] ?? initialHeight;
    maxHeight.value = snapHeights[snapHeights.length - 1] ?? initialHeight;
  }, [snapHeights, initialHeight, minHeight, maxHeight]);

  const setSnapForIndex = useCallback(
    (index: number) => {
      const clamped = Math.min(
        Math.max(index, 0),
        snapHeightsRef.current.length - 1,
      );
      const next = snapIndexToName(clamped);
      setSnap(next);
      onSnapChange?.(next);
    },
    [onSnapChange],
  );

  const applyHeight = useCallback(
    (index: number, animate: boolean) => {
      const heights = snapHeightsRef.current;
      const clamped = Math.min(Math.max(index, 0), heights.length - 1);
      const h = heights[clamped];
      currentSnapIndex.current = clamped;
      dragStartHeight.current = h;
      if (animate) {
        setSnapForIndex(clamped);
        sheetHeight.value = withSpring(h, {
          damping: 20,
          stiffness: 240,
        });
      } else {
        setSnapForIndex(clamped);
        sheetHeight.value = h;
      }
    },
    [setSnapForIndex, sheetHeight],
  );

  useEffect(() => {
    const h = snapHeights[currentSnapIndex.current] ?? snapHeights[0];
    dragStartHeight.current = h;
    sheetHeight.value = h;
  }, [parentHeight, snapHeights, sheetHeight]);

  const animateTo = useCallback(
    (index: number) => {
      applyHeight(index, true);
    },
    [applyHeight],
  );

  const cycleSnap = useCallback(() => {
    const next = (currentSnapIndex.current + 1) % snapHeightsRef.current.length;
    animateTo(next);
  }, [animateTo]);

  const handleDragEnd = useCallback(
    (translationY: number, velocityY: number) => {
      const heights = snapHeightsRef.current;
      const projected = dragStartHeight.current - translationY - velocityY * 0.08;
      animateTo(nearestSnapIndex(projected, heights));
    },
    [animateTo],
  );

  const panGesture = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetY([-6, 6])
        .onBegin(() => {
          dragStartValue.value = sheetHeight.value;
        })
        .onUpdate((event) => {
          const next = dragStartValue.value - event.translationY;
          const clamped = Math.max(minHeight.value, Math.min(maxHeight.value, next));
          sheetHeight.value = clamped;
        })
        .onEnd((event) => {
          runOnJS(handleDragEnd)(event.translationY, event.velocityY);
        }),
    [dragStartValue, handleDragEnd, maxHeight, minHeight, sheetHeight],
  );

  const sheetAnimatedStyle = useAnimatedStyle(() => ({
    height: sheetHeight.value,
  }));

  return (
    <View style={styles.wrapper} pointerEvents="box-none">
      <Animated.View
        style={[
          styles.sheet,
          sheetAnimatedStyle,
          {
            paddingBottom: Math.max(insets.bottom, 8),
          },
        ]}
      >
        <GestureDetector gesture={panGesture}>
          <View style={styles.handleZone}>
            <View style={styles.handle} />
          </View>
        </GestureDetector>
        <View style={styles.body}>{children({ cycleSnap, snap })}</View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 20,
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: riderUi.bg,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: '#e2e8f0',
    boxShadow: '0px -6px 16px rgba(15, 23, 42, 0.14)',
    overflow: 'hidden',
  },
  handleZone: {
    alignItems: 'center',
    paddingTop: 10,
    paddingBottom: 8,
    minHeight: 40,
  },
  handle: {
    width: 40,
    height: 4,
    backgroundColor: riderUi.inkSoft,
    borderRadius: 2,
    opacity: 0.55,
  },
  body: {
    flex: 1,
    minHeight: 0,
    paddingHorizontal: riderUi.sheetPad,
  },
});
