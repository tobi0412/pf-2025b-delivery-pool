import React, { useEffect, useRef } from 'react';
import { Modal, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import OpacityPressable from './OpacityPressable';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { riderUi } from '../theme/rider-ui';

export type RiderDrawerItem = {
  key: string;
  label: string;
  hint?: string;
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  onPress: () => void;
};

type Props = {
  visible: boolean;
  onClose: () => void;
  userName: string;
  items: RiderDrawerItem[];
};

function initialsFromName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function RiderDrawerMenu({ visible, onClose, userName, items }: Props) {
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const drawerWidth = Math.min(windowWidth * 0.82, 300);
  const closingRef = useRef(false);
  const pendingAfterRef = useRef<(() => void) | undefined>(undefined);
  const slide = useSharedValue(-drawerWidth);
  const fade = useSharedValue(0);

  useEffect(() => {
    if (visible) {
      closingRef.current = false;
      slide.value = withSpring(0, {
        damping: 34,
        stiffness: 300,
        overshootClamping: true,
      });
      fade.value = withTiming(1, { duration: 200 });
    } else {
      slide.value = -drawerWidth;
      fade.value = 0;
    }
  }, [visible, slide, fade, drawerWidth]);

  const drawerAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: slide.value }],
  }));
  const backdropAnimatedStyle = useAnimatedStyle(() => ({
    opacity: fade.value,
  }));
  const finishClosing = () => {
    const after = pendingAfterRef.current;
    pendingAfterRef.current = undefined;
    onClose();
    after?.();
    closingRef.current = false;
  };

  const dismissDrawer = (after?: () => void) => {
    if (closingRef.current) return;
    closingRef.current = true;
    pendingAfterRef.current = after;
    slide.value = withTiming(-drawerWidth, { duration: 180 });
    fade.value = withTiming(0, { duration: 160 }, (finished) => {
      if (!finished) return;
      runOnJS(finishClosing)();
    });
  };

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={() => dismissDrawer()}>
      <View style={styles.root}>
        <Animated.View style={[styles.backdrop, backdropAnimatedStyle]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => dismissDrawer()} accessibilityLabel="Cerrar menú" />
        </Animated.View>

        <Animated.View
          style={[
            styles.drawer,
            drawerAnimatedStyle,
            {
              width: drawerWidth,
              paddingTop: insets.top + 12,
              paddingBottom: insets.bottom + 16,
            },
          ]}
        >
          <View style={styles.brandRow}>
            <View style={styles.brandMark}>
              <MaterialCommunityIcons name="truck-delivery" size={22} color={riderUi.accent} />
            </View>
            <Text style={styles.brandLabel}>Delivery Pool</Text>
          </View>

          <View style={styles.userBlock}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{initialsFromName(userName)}</Text>
            </View>
            <Text style={styles.userName} numberOfLines={2}>
              {userName.trim() || 'Repartidor'}
            </Text>
            <Text style={styles.userRole}>Menú de cuenta</Text>
          </View>

          <View style={styles.nav}>
            {items.map((item, index) => (
              <OpacityPressable
                key={item.key}
                style={[styles.navItem, index === items.length - 1 && styles.navItemLast]}
                onPress={() => dismissDrawer(item.onPress)}
                activeOpacity={0.75}
              >
                <View style={styles.navIconWrap}>
                  <MaterialCommunityIcons name={item.icon} size={22} color={riderUi.accent} />
                </View>
                <View style={styles.navTextCol}>
                  <Text style={styles.navLabel}>{item.label}</Text>
                  {item.hint ? <Text style={styles.navHint} numberOfLines={2}>{item.hint}</Text> : null}
                </View>
                <MaterialCommunityIcons name="chevron-right" size={22} color={riderUi.sidebarMuted} />
              </OpacityPressable>
            ))}
          </View>

          <View style={styles.footer}>
            <OpacityPressable style={styles.closeBtn} onPress={() => dismissDrawer()}>
              <MaterialCommunityIcons name="close" size={18} color={riderUi.sidebarInk} />
              <Text style={styles.closeBtnText}>Cerrar</Text>
            </OpacityPressable>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    flexDirection: 'row',
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
  },
  drawer: {
    flex: 1,
    maxHeight: '100%',
    backgroundColor: riderUi.sidebar,
    borderTopRightRadius: 20,
    borderBottomRightRadius: 20,
    paddingHorizontal: 18,
    boxShadow: '4px 0px 12px rgba(0, 0, 0, 0.25)',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 20,
  },
  brandMark: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: 'rgba(79, 70, 229, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandLabel: {
    color: riderUi.sidebarInk,
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  userBlock: {
    marginBottom: 24,
    paddingBottom: 20,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(148, 163, 184, 0.2)',
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: riderUi.accent,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  avatarText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '800',
  },
  userName: {
    color: '#f8fafc',
    fontSize: 20,
    fontWeight: '700',
    lineHeight: 26,
  },
  userRole: {
    color: riderUi.sidebarMuted,
    fontSize: 13,
    marginTop: 4,
  },
  nav: {
    flex: 1,
    justifyContent: 'flex-start',
  },
  navItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(148, 163, 184, 0.12)',
    gap: 12,
  },
  navItemLast: {
    borderBottomWidth: 0,
  },
  navIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: 'rgba(79, 70, 229, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  navTextCol: {
    flex: 1,
    gap: 2,
  },
  navLabel: {
    color: riderUi.sidebarInk,
    fontSize: 16,
    fontWeight: '600',
  },
  navHint: {
    color: riderUi.sidebarMuted,
    fontSize: 12,
    lineHeight: 16,
  },
  footer: {
    marginTop: 'auto',
    paddingTop: 8,
  },
  closeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.25)',
  },
  closeBtnText: {
    color: riderUi.sidebarInk,
    fontSize: 14,
    fontWeight: '600',
  },
});
