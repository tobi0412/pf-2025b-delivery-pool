import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import OpacityPressable from './OpacityPressable';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { riderUi } from '../theme/rider-ui';

export type QuickLinkItem = {
  key: string;
  label: string;
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  onPress: () => void;
};

type Props = {
  items: QuickLinkItem[];
};

export default function RiderQuickLinkGrid({ items }: Props) {
  if (items.length === 0) return null;

  return (
    <View style={styles.row}>
      {items.map((item) => (
        <OpacityPressable
          key={item.key}
          style={styles.btn}
          onPress={item.onPress}
          activeOpacity={0.85}
        >
          <View style={styles.iconWrap}>
            <MaterialCommunityIcons name={item.icon} size={20} color={riderUi.accent} />
          </View>
          <Text style={styles.label} numberOfLines={1}>
            {item.label}
          </Text>
        </OpacityPressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
  },
  btn: {
    flex: 1,
    backgroundColor: riderUi.surface,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: riderUi.radiusSm,
    paddingVertical: 12,
    paddingHorizontal: 6,
    alignItems: 'center',
    ...riderUi.shadow,
  },
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: riderUi.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    color: riderUi.ink,
    textAlign: 'center',
  },
});
