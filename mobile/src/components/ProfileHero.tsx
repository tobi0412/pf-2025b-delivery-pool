import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { riderUi } from '../theme/rider-ui';

const VEHICLE_LABELS: Record<string, string> = {
  BIKE: 'Bicicleta',
  MOTORCYCLE: 'Moto',
  CAR: 'Auto',
};

function profileInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

type Props = {
  displayName: string;
  email: string;
  vehicleType?: string | null;
};

export default function ProfileHero({ displayName, email, vehicleType }: Props) {
  return (
    <View style={styles.hero}>
      <View style={styles.heroAvatar}>
        <Text style={styles.heroAvatarText}>{profileInitials(displayName)}</Text>
      </View>
      <View style={styles.heroText}>
        <Text style={styles.heroName}>{displayName}</Text>
        <Text style={styles.heroEmail}>{email || '—'}</Text>
        {vehicleType ? (
          <View style={styles.vehiclePill}>
            <MaterialCommunityIcons
              name={vehicleType === 'BIKE' ? 'bike' : vehicleType === 'MOTORCYCLE' ? 'motorbike' : 'car-side'}
              size={14}
              color={riderUi.accent}
            />
            <Text style={styles.vehiclePillText}>{VEHICLE_LABELS[vehicleType] ?? vehicleType}</Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  heroAvatar: {
    width: 64,
    height: 64,
    borderRadius: 20,
    backgroundColor: riderUi.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroAvatarText: { color: '#fff', fontSize: 22, fontWeight: '800' },
  heroText: { flex: 1, gap: 4 },
  heroName: { fontSize: 20, fontWeight: '800', color: riderUi.ink },
  heroEmail: { fontSize: 14, color: riderUi.inkMuted },
  vehiclePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    marginTop: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
    backgroundColor: riderUi.accentSoft,
  },
  vehiclePillText: { fontSize: 12, fontWeight: '600', color: riderUi.accent },
});
