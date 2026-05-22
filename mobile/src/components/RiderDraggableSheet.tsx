import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  StyleSheet,
  PanResponder,
  Animated,
  Dimensions,
} from 'react-native';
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
  const parentHeight = Math.max(
    stageHeightProp ?? 0,
    Dimensions.get('window').height * 0.5,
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

  const sheetHeight = useRef(
    new Animated.Value(snapHeights[initialIndex] ?? snapHeights[0]),
  ).current;
  const dragStartHeight = useRef(snapHeights[initialIndex] ?? snapHeights[0]);
  const currentSnapIndex = useRef(initialIndex);
  const snapHeightsRef = useRef(snapHeights);
  snapHeightsRef.current = snapHeights;

  const applyHeight = useCallback(
    (index: number, animate: boolean) => {
      const heights = snapHeightsRef.current;
      const h = heights[Math.min(Math.max(index, 0), heights.length - 1)];
      currentSnapIndex.current = index;
      dragStartHeight.current = h;
      if (animate) {
        const name = snapIndexToName(index);
        setSnap(name);
        onSnapChange?.(name);
        Animated.spring(sheetHeight, {
          toValue: h,
          useNativeDriver: false,
          friction: 9,
          tension: 65,
        }).start();
      } else {
        sheetHeight.setValue(h);
      }
    },
    [onSnapChange, sheetHeight],
  );

  useEffect(() => {
    const h = snapHeights[currentSnapIndex.current] ?? snapHeights[0];
    dragStartHeight.current = h;
    sheetHeight.setValue(h);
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

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) =>
          Math.abs(g.dy) > Math.abs(g.dx) && Math.abs(g.dy) > 6,
        onPanResponderGrant: () => {
          sheetHeight.stopAnimation((v: number) => {
            dragStartHeight.current = typeof v === 'number' ? v : dragStartHeight.current;
          });
        },
        onPanResponderMove: (_, g) => {
          const heights = snapHeightsRef.current;
          const min = heights[0];
          const max = heights[heights.length - 1];
          const next = Math.min(max, Math.max(min, dragStartHeight.current - g.dy));
          sheetHeight.setValue(next);
        },
        onPanResponderRelease: (_, g) => {
          const heights = snapHeightsRef.current;
          const projected = dragStartHeight.current - g.dy - g.vy * 0.08;
          animateTo(nearestSnapIndex(projected, heights));
        },
      }),
    [animateTo, sheetHeight],
  );

  return (
    <View style={styles.wrapper} pointerEvents="box-none">
      <Animated.View
        style={[
          styles.sheet,
          {
            height: sheetHeight,
            paddingBottom: Math.max(insets.bottom, 8),
          },
        ]}
      >
        <View {...panResponder.panHandlers} style={styles.handleZone}>
          <View style={styles.handle} />
        </View>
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
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: -6 },
    shadowOpacity: 0.14,
    shadowRadius: 16,
    elevation: 14,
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
