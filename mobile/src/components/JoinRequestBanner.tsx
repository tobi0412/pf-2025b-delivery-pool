import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import { poolApi } from '../services/pool.service';
import type { PoolJoinRequest } from '../types/pool-discovery';

type Props = {
  onComplete: (poolId: number, requestId: number) => void;
  onViewRequests?: () => void;
};

function activeRequest(requests: PoolJoinRequest[]): PoolJoinRequest | null {
  return (
    requests.find((r) => r.status === 'PENDING' || r.status === 'ACCEPTED') ?? null
  );
}

export default function JoinRequestBanner({ onComplete, onViewRequests }: Props) {
  const [loading, setLoading] = useState(true);
  const [request, setRequest] = useState<PoolJoinRequest | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const list = await poolApi.myJoinRequests({ force: true });
      setRequest(activeRequest(list));
    } catch {
      setRequest(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return (
      <View style={styles.card}>
        <ActivityIndicator color="#667eea" />
      </View>
    );
  }

  if (!request) return null;

  if (request.status === 'ACCEPTED') {
    return (
      <TouchableOpacity
        style={[styles.card, styles.accepted]}
        onPress={() => onComplete(request.pool_id, request.id)}
      >
        <Text style={styles.title}>Completá tu ingreso a {request.pool_name}</Text>
        <Text style={styles.hint}>Tu solicitud fue aprobada. Elegí los turnos en los que vas a trabajar.</Text>
        <Text style={styles.cta}>Elegir turnos →</Text>
      </TouchableOpacity>
    );
  }

  return (
    <TouchableOpacity style={[styles.card, styles.pending]} onPress={onViewRequests}>
      <Text style={styles.title}>Solicitud pendiente — {request.pool_name}</Text>
      <Text style={styles.hint}>El administrador del pool está revisando tu solicitud.</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    marginBottom: 8,
  },
  pending: {
    backgroundColor: '#fffbeb',
    borderColor: '#fcd34d',
  },
  accepted: {
    backgroundColor: '#eef2ff',
    borderColor: '#667eea',
  },
  title: { fontSize: 14, fontWeight: '700', color: '#111827' },
  hint: { fontSize: 13, color: '#6b7280', marginTop: 4, lineHeight: 18 },
  cta: { fontSize: 13, fontWeight: '700', color: '#667eea', marginTop: 8 },
});
