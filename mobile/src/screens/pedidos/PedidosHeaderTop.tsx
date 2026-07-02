import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import OpacityPressable from '../../components/OpacityPressable';
import { riderUi } from '../../theme/rider-ui';

type PedidosHeaderTopProps = {
  compact?: boolean;
  firstName?: string;
  surname?: string;
  connected: boolean;
  onOpenMenu: () => void;
};

export default function PedidosHeaderTop({
  compact = false,
  firstName,
  surname,
  connected,
  onOpenMenu,
}: PedidosHeaderTopProps) {
  return (
    <View style={styles.headerTop}>
      <OpacityPressable
        style={styles.menuBtn}
        onPress={onOpenMenu}
        accessibilityLabel="Menú"
      >
        <Ionicons name="menu" size={26} color="#374151" />
      </OpacityPressable>
      <View style={styles.headerCenter}>
        {!compact && <Text style={styles.welcomeText}>Bienvenido,</Text>}
        <Text style={compact ? styles.courierNameCompact : styles.courierName}>
          {firstName} {surname}
        </Text>
      </View>
      <View style={styles.connectionIndicator}>
        <Ionicons
          name={connected ? 'wifi' : 'wifi-outline'}
          size={24}
          color={connected ? '#10b981' : '#ef4444'}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  headerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
    gap: 8,
  },
  menuBtn: {
    padding: 4,
  },
  headerCenter: {
    flex: 1,
  },
  welcomeText: {
    fontSize: 14,
    fontWeight: '500',
    color: riderUi.inkMuted,
  },
  courierName: {
    fontSize: 26,
    fontWeight: '800',
    color: riderUi.ink,
  },
  courierNameCompact: {
    fontSize: 18,
    fontWeight: '800',
    color: riderUi.ink,
  },
  connectionIndicator: {
    padding: 4,
  },
});
