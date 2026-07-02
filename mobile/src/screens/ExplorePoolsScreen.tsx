import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, FlatList, ActivityIndicator, Alert } from 'react-native';
import OpacityPressable from '../components/OpacityPressable';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useAuth } from '../contexts/AuthContext';
import { poolApi } from '../services/pool.service';
import type { PoolDiscoveryCard } from '../types/pool-discovery';
import { locationService } from '../services/location.service';

type Props = {
  onBack: () => void;
};

function formatDistance(meters: number): string {
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}

export default function ExplorePoolsScreen({ onBack }: Props) {
  const router = useRouter();
  const { repartidor } = useAuth();
  const [loading, setLoading] = useState(true);
  const [pools, setPools] = useState<PoolDiscoveryCard[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (repartidor?.pool_join_blocked) {
      setError('No podés solicitar ingreso a pools por una sanción previa.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      let list: PoolDiscoveryCard[];
      try {
        const loc = await locationService.getCurrentLocation();
        if (loc) {
          list = await poolApi.discover(loc.latitude, loc.longitude, { force: true });
        } else {
          list = await poolApi.discoverMe({ force: true });
        }
      } catch {
        list = await poolApi.discoverMe({ force: true });
      }
      setPools(list);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron cargar los pools');
      setPools([]);
    } finally {
      setLoading(false);
    }
  }, [repartidor?.pool_join_blocked]);

  useEffect(() => {
    void load();
  }, [load]);

  const renderItem = ({ item }: { item: PoolDiscoveryCard }) => {
    const disabled = !item.has_capacity || !item.open_for_requests;
    const status = item.my_request?.status;
    return (
      <OpacityPressable
        style={[styles.card, disabled && styles.cardDisabled]}
        disabled={disabled && !status}
        onPress={() => router.push(`/explorar-pools/${item.pool_id}`)}
      >
        <Text style={styles.cardTitle}>{item.name}</Text>
        <Text style={styles.cardMeta}>
          {formatDistance(item.distance_meters)} · ${Number(item.hourly_rate ?? 0).toFixed(0)}/h
        </Text>
        <Text style={styles.cardMeta}>
          Repartidores {item.member_counts.riders}
          {item.capacity.max_riders != null ? ` / ${item.capacity.max_riders}` : ''}
        </Text>
        {status ? (
          <Text style={styles.badge}>Solicitud: {status}</Text>
        ) : disabled ? (
          <Text style={styles.badgeMuted}>Sin cupo</Text>
        ) : (
          <Text style={styles.badgeOk}>Cupos disponibles</Text>
        )}
      </OpacityPressable>
    );
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <OpacityPressable onPress={onBack}>
          <Text style={styles.link}>← Volver</Text>
        </OpacityPressable>
        <Text style={styles.title}>Pools cercanos</Text>
      </View>
      {loading ? (
        <ActivityIndicator size="large" color="#667eea" style={styles.loader} />
      ) : error ? (
        <View style={styles.empty}>
          <Text style={styles.emptyText}>{error}</Text>
          <OpacityPressable style={styles.retryBtn} onPress={() => void load()}>
            <Text style={styles.retryText}>Reintentar</Text>
          </OpacityPressable>
        </View>
      ) : pools.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyText}>
            No hay pools con cupo en tu zona. Activá la ubicación o pedí una invitación.
          </Text>
        </View>
      ) : (
        <FlatList
          data={pools}
          keyExtractor={(p) => String(p.pool_id)}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#f8fafc' },
  header: { padding: 16, gap: 8 },
  link: { color: '#667eea', fontWeight: '600' },
  title: { fontSize: 22, fontWeight: '700', color: '#111827' },
  loader: { marginTop: 40 },
  list: { padding: 16, gap: 12 },
  card: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#e5e7eb',
  },
  cardDisabled: { opacity: 0.65 },
  cardTitle: { fontSize: 17, fontWeight: '700', color: '#111827' },
  cardMeta: { fontSize: 13, color: '#6b7280', marginTop: 4 },
  badge: { marginTop: 8, fontSize: 12, fontWeight: '600', color: '#92400e' },
  badgeOk: { marginTop: 8, fontSize: 12, fontWeight: '600', color: '#15803d' },
  badgeMuted: { marginTop: 8, fontSize: 12, fontWeight: '600', color: '#9ca3af' },
  empty: { padding: 24, alignItems: 'center' },
  emptyText: { textAlign: 'center', color: '#6b7280', lineHeight: 22 },
  retryBtn: { marginTop: 16, backgroundColor: '#667eea', paddingHorizontal: 16, paddingVertical: 10, borderRadius: 8 },
  retryText: { color: '#fff', fontWeight: '600' },
});
