import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { riderUi } from '../theme/rider-ui';

function StatChip({
  icon,
  label,
  value,
}: {
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
  label: string;
  value: string;
}) {
  return (
    <View style={styles.statChip}>
      <MaterialCommunityIcons name={icon} size={18} color={riderUi.accent} />
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={styles.statValue}>{value}</Text>
    </View>
  );
}

type Props = {
  poolDisplayName: string;
  activeBooking: boolean;
  hourlyRate: number | null | undefined;
  operationRadiusMeters: number | null | undefined;
};

export default function PoolHeroCard({
  poolDisplayName,
  activeBooking,
  hourlyRate,
  operationRadiusMeters,
}: Props) {
  return (
    <>
      <View style={styles.hero}>
        <View style={styles.heroIcon}>
          <MaterialCommunityIcons name="office-building" size={28} color="#fff" />
        </View>
        <View style={styles.heroText}>
          <Text style={styles.heroName}>{poolDisplayName}</Text>
          <View style={[styles.statusPill, activeBooking ? styles.statusPillActive : styles.statusPillIdle]}>
            <View style={[styles.statusDot, activeBooking ? styles.statusDotActive : styles.statusDotIdle]} />
            <Text style={[styles.statusPillText, activeBooking ? styles.statusPillTextActive : styles.statusPillTextIdle]}>
              {activeBooking ? 'En turno activo' : 'Sin check-in ahora'}
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.statsRow}>
        {hourlyRate != null ? <StatChip icon="cash" label="Tarifa" value={`$${hourlyRate}/h`} /> : null}
        {operationRadiusMeters != null ? (
          <StatChip icon="map-marker-radius" label="Zona" value={`${operationRadiusMeters} m`} />
        ) : null}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  hero: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  heroIcon: {
    width: 56,
    height: 56,
    borderRadius: 16,
    backgroundColor: riderUi.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroText: { flex: 1, gap: 8 },
  heroName: { fontSize: 20, fontWeight: '800', color: riderUi.ink },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
  },
  statusPillActive: { backgroundColor: '#d1fae5' },
  statusPillIdle: { backgroundColor: '#f1f5f9' },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  statusDotActive: { backgroundColor: riderUi.success },
  statusDotIdle: { backgroundColor: riderUi.inkSoft },
  statusPillText: { fontSize: 12, fontWeight: '700' },
  statusPillTextActive: { color: riderUi.success },
  statusPillTextIdle: { color: riderUi.inkMuted },
  statsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 16 },
  statChip: {
    flex: 1,
    minWidth: '45%',
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    gap: 4,
  },
  statLabel: { fontSize: 11, fontWeight: '600', color: riderUi.inkSoft, textTransform: 'uppercase' },
  statValue: { fontSize: 15, fontWeight: '700', color: riderUi.ink },
});
