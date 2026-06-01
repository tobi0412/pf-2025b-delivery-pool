import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { poolApi } from '../services/pool.service';
import { riderUi } from '../theme/rider-ui';
import type { PoolJoinRequest } from '../types/pool-discovery';

type Props = {
  onComplete: (poolId: number, requestId: number) => void;
  onViewRequests?: () => void;
  onRequestChange?: (request: PoolJoinRequest | null) => void;
  compact?: boolean;
};

export function pickActiveJoinRequest(requests: PoolJoinRequest[]): PoolJoinRequest | null {
  return (
    requests.find((r) => r.status === 'PENDING' || r.status === 'ACCEPTED') ?? null
  );
}

export default function JoinRequestBanner({
  onComplete,
  onViewRequests,
  onRequestChange,
  compact,
}: Props) {
  const [loading, setLoading] = useState(true);
  const [request, setRequest] = useState<PoolJoinRequest | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const list = await poolApi.myJoinRequests({ force: true });
      const active = pickActiveJoinRequest(list);
      setRequest(active);
      onRequestChange?.(active);
    } catch {
      setRequest(null);
      onRequestChange?.(null);
    } finally {
      setLoading(false);
    }
  }, [onRequestChange]);

  useEffect(() => {
    void load();
  }, [load]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  if (loading && !request) {
    if (compact) return null;
    return (
      <View style={styles.card}>
        <ActivityIndicator color={riderUi.accent} />
      </View>
    );
  }

  if (!request) return null;

  if (request.status === 'ACCEPTED') {
    return (
      <TouchableOpacity
        style={[styles.card, styles.accepted, compact && styles.compact]}
        onPress={() => onComplete(request.pool_id, request.id)}
      >
        <MaterialCommunityIcons name="check-circle-outline" size={22} color={riderUi.accent} />
        <View style={styles.bannerText}>
          <Text style={styles.title}>Completá tu ingreso a {request.pool_name}</Text>
          <Text style={styles.hint}>Tu solicitud fue aprobada. Elegí los turnos en los que vas a trabajar.</Text>
          <Text style={styles.cta}>Elegir turnos →</Text>
        </View>
      </TouchableOpacity>
    );
  }

  return (
    <TouchableOpacity
      style={[styles.card, styles.pending, compact && styles.compact]}
      onPress={onViewRequests}
    >
      <MaterialCommunityIcons name="clock-outline" size={22} color="#d97706" />
      <View style={styles.bannerText}>
        <Text style={styles.title}>Solicitud pendiente — {request.pool_name}</Text>
        <Text style={styles.hint}>El administrador del pool está revisando tu solicitud.</Text>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    borderRadius: riderUi.radius,
    padding: 16,
    borderWidth: 1,
    marginBottom: 12,
    ...riderUi.shadow,
  },
  pending: {
    backgroundColor: '#fffbeb',
    borderColor: '#fde68a',
  },
  accepted: {
    backgroundColor: riderUi.accentSoft,
    borderColor: riderUi.accentBorder,
  },
  compact: {
    marginBottom: 0,
    marginHorizontal: 16,
    marginTop: 8,
  },
  bannerText: { flex: 1 },
  title: { fontSize: 15, fontWeight: '800', color: riderUi.ink },
  hint: { fontSize: 13, color: riderUi.inkMuted, marginTop: 4, lineHeight: 18 },
  cta: { fontSize: 13, fontWeight: '700', color: riderUi.accent, marginTop: 8 },
});
