import React from 'react';
import { View, Text, StyleSheet, ActivityIndicator } from 'react-native';
import OpacityPressable from './OpacityPressable';
import { Ionicons } from '@expo/vector-icons';
import { useOfflineSync } from '../contexts/DeliverySyncContext';

export default function OfflineSyncBanner() {
  const {
    connectivity,
    offlinePendingCount,
    isFlushing,
    lastFlushError,
    flushOfflineQueue,
  } = useOfflineSync();

  const showOffline = connectivity === 'offline' && offlinePendingCount > 0;
  const showSyncing = isFlushing;
  const showError = lastFlushError != null && offlinePendingCount > 0;

  if (!showOffline && !showSyncing && !showError && offlinePendingCount === 0) {
    if (connectivity === 'offline') {
      return (
        <View style={[styles.banner, styles.offline]}>
          <Ionicons name="cloud-offline-outline" size={18} color="#92400e" />
          <Text style={styles.text}>Sin conexión</Text>
        </View>
      );
    }
    return null;
  }

  if (showSyncing) {
    return (
      <View style={[styles.banner, styles.syncing]}>
        <ActivityIndicator size="small" color="#1d4ed8" />
        <Text style={styles.text}>Sincronizando…</Text>
      </View>
    );
  }

  if (showError) {
    return (
      <View style={[styles.banner, styles.error]}>
        <Ionicons name="warning-outline" size={18} color="#b91c1c" />
        <Text style={[styles.text, styles.errorText]}>{lastFlushError}</Text>
        <OpacityPressable onPress={() => void flushOfflineQueue()} style={styles.retryBtn}>
          <Text style={styles.retryText}>Reintentar</Text>
        </OpacityPressable>
      </View>
    );
  }

  return (
    <View style={[styles.banner, styles.offline]}>
      <Ionicons name="cloud-offline-outline" size={18} color="#92400e" />
      <Text style={styles.text}>
        Sin conexión · {offlinePendingCount} pendiente{offlinePendingCount !== 1 ? 's' : ''}
      </Text>
      {connectivity !== 'offline' && offlinePendingCount > 0 && (
        <OpacityPressable onPress={() => void flushOfflineQueue()} style={styles.retryBtn}>
          <Text style={styles.retryText}>Reintentar</Text>
        </OpacityPressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  offline: {
    backgroundColor: '#fef3c7',
  },
  syncing: {
    backgroundColor: '#dbeafe',
  },
  error: {
    backgroundColor: '#fee2e2',
  },
  text: {
    flex: 1,
    fontSize: 14,
    color: '#92400e',
  },
  errorText: {
    color: '#b91c1c',
  },
  retryBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: 'rgba(0,0,0,0.06)',
  },
  retryText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#374151',
  },
});
