import React from 'react';
import { Modal, View, Text, StyleSheet } from 'react-native';
import OpacityPressable from './OpacityPressable';
import { useOfflineSync } from '../contexts/DeliverySyncContext';

interface OfflineConflictModalProps {
  onRefreshOrders: () => void;
}

export default function OfflineConflictModal({ onRefreshOrders }: OfflineConflictModalProps) {
  const { conflicts, dismissConflict } = useOfflineSync();
  const conflict = conflicts[0];

  if (!conflict) return null;

  const handleDismiss = () => {
    dismissConflict(conflict.id);
    onRefreshOrders();
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={handleDismiss}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          <Text style={styles.title}>Conflicto de sincronización</Text>
          <Text style={styles.message}>{conflict.message}</Text>
          <Text style={styles.hint}>
            El pedido fue actualizado en el servidor. Revisá tu lista de pedidos.
          </Text>
          <OpacityPressable style={styles.btn} onPress={handleDismiss}>
            <Text style={styles.btnText}>Entendido</Text>
          </OpacityPressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 20,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 8,
  },
  message: {
    fontSize: 15,
    color: '#374151',
    marginBottom: 8,
  },
  hint: {
    fontSize: 13,
    color: '#6b7280',
    marginBottom: 16,
  },
  btn: {
    backgroundColor: '#2563eb',
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: 'center',
  },
  btnText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 15,
  },
});
