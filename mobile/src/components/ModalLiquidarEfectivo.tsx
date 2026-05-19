import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  Modal,
  StyleSheet,
  ScrollView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { RepartidorResponse, riderCashAmount, riderCashLimit } from '../types/repartidor';
import { BusinessInfo } from '../types/pedido';
import { paymentApi } from '../services/payment.service';

interface ModalLiquidarEfectivoProps {
  visible: boolean;
  repartidor: RepartidorResponse | null;
  businesses: BusinessInfo[];
  onClose: () => void;
  onLiquidado: () => Promise<void>;
}

export default function ModalLiquidarEfectivo({
  visible,
  repartidor,
  businesses,
  onClose,
  onLiquidado,
}: ModalLiquidarEfectivoProps) {
  const [selectedBusinessId, setSelectedBusinessId] = useState<number | null>(null);
  const [amount, setAmount] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (visible && repartidor) {
      const saldo = riderCashAmount(repartidor);
      setAmount(saldo > 0 ? saldo.toString() : '');
      setSelectedBusinessId(businesses.length === 1 ? businesses[0].id : null);
      setError('');
    }
  }, [visible, repartidor, businesses]);

  if (!repartidor) return null;

  const currentBalance = riderCashAmount(repartidor);
  const cashLimit = riderCashLimit(repartidor);
  const progressPercentage = cashLimit > 0 ? (currentBalance / cashLimit) * 100 : 0;
  const blocked = repartidor.cash_settlement_blocked === true;

  const handleLiquidar = async () => {
    if (blocked) {
      Alert.alert('Liquidación bloqueada', 'Contactá al administrador del pool para desbloquear la liquidación de efectivo.');
      return;
    }
    if (!selectedBusinessId) {
      setError('Seleccioná un comercio');
      return;
    }
    const numAmount = parseFloat(amount);
    if (isNaN(numAmount) || numAmount <= 0) {
      setError('Ingresá un monto válido mayor a cero');
      return;
    }
    if (numAmount > currentBalance) {
      setError('El monto supera el efectivo en mano');
      return;
    }

    setLoading(true);
    setError('');
    try {
      await paymentApi.liquidarEfectivo({
        rider_id: repartidor.id,
        business_id: selectedBusinessId,
        amount: numAmount,
      });
      await onLiquidado();
      onClose();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ??
        (err instanceof Error ? err.message : 'No se pudo liquidar el efectivo');
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal visible={visible} animationType="fade" transparent onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.container}>
          <View style={styles.header}>
            <Text style={styles.headerTitle}>Liquidar efectivo</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeButton}>
              <Ionicons name="close" size={24} color="#6b7280" />
            </TouchableOpacity>
          </View>

          <View style={styles.currentBalanceSection}>
            <Text style={styles.sectionLabel}>Efectivo en mano</Text>
            <View style={styles.balanceCard}>
              <Text style={styles.balanceAmount}>${currentBalance.toFixed(2)}</Text>
              <Text style={styles.balanceLimit}>Límite: ${cashLimit.toFixed(2)}</Text>
              <View style={styles.progressBarContainer}>
                <View
                  style={[
                    styles.progressBarFill,
                    {
                      width: `${Math.min(progressPercentage, 100)}%`,
                      backgroundColor: progressPercentage > 90 ? '#ef4444' : '#3b82f6',
                    },
                  ]}
                />
              </View>
            </View>
          </View>

          {blocked && (
            <Text style={styles.blockedText}>
              Tenés la liquidación bloqueada. No podés registrar entregas de efectivo hasta regularizar la situación.
            </Text>
          )}

          <Text style={styles.sectionLabel}>Comercio</Text>
          {businesses.length === 0 ? (
            <Text style={styles.hintText}>
              Aparecerán comercios cuando tengas pedidos asignados de ese local.
            </Text>
          ) : (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.businessScroll}>
              {businesses.map((b) => (
                <TouchableOpacity
                  key={b.id}
                  style={[
                    styles.businessChip,
                    selectedBusinessId === b.id && styles.businessChipSelected,
                  ]}
                  onPress={() => setSelectedBusinessId(b.id)}
                >
                  <Text
                    style={[
                      styles.businessChipText,
                      selectedBusinessId === b.id && styles.businessChipTextSelected,
                    ]}
                    numberOfLines={2}
                  >
                    {b.name}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          )}

          <View style={styles.inputSection}>
            <Text style={styles.sectionLabel}>Monto a entregar</Text>
            <TextInput
              value={amount}
              onChangeText={setAmount}
              placeholder="0.00"
              keyboardType="decimal-pad"
              style={[styles.input, error ? styles.inputError : styles.inputNormal]}
              editable={!loading && !blocked}
            />
            {error ? <Text style={styles.errorText}>{error}</Text> : null}
          </View>

          <View style={styles.actionsContainer}>
            <TouchableOpacity
              onPress={onClose}
              style={[styles.button, styles.cancelButton]}
              disabled={loading}
            >
              <Text style={styles.cancelButtonText}>Cancelar</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => void handleLiquidar()}
              style={[
                styles.button,
                styles.updateButton,
                (loading || blocked || businesses.length === 0) && styles.buttonDisabled,
              ]}
              disabled={loading || blocked || businesses.length === 0}
            >
              {loading ? (
                <ActivityIndicator color="white" />
              ) : (
                <Text style={styles.updateButtonText}>Liquidar</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  container: {
    backgroundColor: 'white',
    borderRadius: 20,
    width: '90%',
    maxWidth: 400,
    padding: 24,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#2c3e50',
  },
  closeButton: {
    padding: 4,
  },
  currentBalanceSection: {
    marginBottom: 16,
  },
  sectionLabel: {
    fontSize: 14,
    color: '#6b7280',
    marginBottom: 8,
  },
  balanceCard: {
    backgroundColor: '#eff6ff',
    borderRadius: 12,
    padding: 16,
  },
  balanceAmount: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#3b82f6',
    textAlign: 'center',
  },
  balanceLimit: {
    fontSize: 14,
    color: '#6b7280',
    textAlign: 'center',
    marginTop: 4,
  },
  progressBarContainer: {
    width: '100%',
    height: 10,
    backgroundColor: '#e5e7eb',
    borderRadius: 6,
    marginTop: 12,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    borderRadius: 6,
  },
  blockedText: {
    color: '#b45309',
    fontSize: 13,
    marginBottom: 12,
    backgroundColor: '#fffbeb',
    padding: 10,
    borderRadius: 8,
  },
  hintText: {
    color: '#6b7280',
    fontSize: 13,
    marginBottom: 12,
  },
  businessScroll: {
    marginBottom: 16,
    maxHeight: 56,
  },
  businessChip: {
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginRight: 8,
    maxWidth: 160,
  },
  businessChipSelected: {
    borderColor: '#3b82f6',
    backgroundColor: '#eff6ff',
  },
  businessChipText: {
    fontSize: 13,
    color: '#374151',
  },
  businessChipTextSelected: {
    color: '#1d4ed8',
    fontWeight: '600',
  },
  inputSection: {
    marginBottom: 20,
  },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
    fontSize: 16,
  },
  inputNormal: {
    borderColor: '#d1d5db',
  },
  inputError: {
    borderColor: '#ef4444',
  },
  errorText: {
    color: '#ef4444',
    fontSize: 13,
    marginTop: 8,
  },
  actionsContainer: {
    flexDirection: 'row',
    gap: 12,
  },
  button: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: 'center',
  },
  cancelButton: {
    backgroundColor: '#f3f4f6',
  },
  cancelButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#4b5563',
  },
  updateButton: {
    backgroundColor: '#3b82f6',
  },
  updateButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: 'white',
  },
  buttonDisabled: {
    opacity: 0.5,
  },
});
