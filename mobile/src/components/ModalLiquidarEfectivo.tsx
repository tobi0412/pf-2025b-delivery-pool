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
import { paymentApi, SettlementSuggestion } from '../services/payment.service';
import type { CashSettlementRecord } from '../services/payment.service';

interface ModalLiquidarEfectivoProps {
  visible: boolean;
  repartidor: RepartidorResponse | null;
  businesses: BusinessInfo[];
  hasPendingSettlement?: boolean;
  onClose: () => void;
  onLiquidado: () => Promise<void>;
  onSettlementRequested?: (record: CashSettlementRecord) => void;
}

export default function ModalLiquidarEfectivo({
  visible,
  repartidor,
  businesses,
  hasPendingSettlement = false,
  onClose,
  onLiquidado,
  onSettlementRequested,
}: ModalLiquidarEfectivoProps) {
  const [selectedBusinessId, setSelectedBusinessId] = useState<number | null>(null);
  const [amount, setAmount] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [suggestion, setSuggestion] = useState<SettlementSuggestion | null>(null);
  const [loadingSuggestion, setLoadingSuggestion] = useState(false);

  useEffect(() => {
    if (visible && repartidor) {
      const saldo = riderCashAmount(repartidor);
      setAmount(saldo > 0 ? saldo.toString() : '');
      setSelectedBusinessId(businesses.length === 1 ? businesses[0].id : null);
      setError('');
      setSuggestion(null);
      setLoadingSuggestion(true);
      paymentApi
        .getSettlementSuggestion()
        .then((s) => {
          setSuggestion(s);
          const inList = businesses.some((b) => b.id === s.suggested_business_id);
          if (inList) {
            setSelectedBusinessId(s.suggested_business_id);
          }
        })
        .catch(() => {
          setSuggestion(null);
        })
        .finally(() => setLoadingSuggestion(false));
    }
  }, [visible, repartidor, businesses]);

  if (!repartidor) return null;

  const currentBalance = riderCashAmount(repartidor);
  const cashLimit = riderCashLimit(repartidor);
  const progressPercentage = cashLimit > 0 ? (currentBalance / cashLimit) * 100 : 0;
  const blocked = repartidor.cash_settlement_blocked === true;

  const handleSelectBusiness = (businessId: number) => {
    if (
      suggestion &&
      businessId !== suggestion.suggested_business_id &&
      selectedBusinessId === suggestion.suggested_business_id
    ) {
      Alert.alert(
        'Comercio distinto al sugerido',
        `Se recomienda rendir en ${suggestion.suggested_business_name}. Podés continuar, pero el comercio elegido debe confirmar la rendición.`
      );
    }
    setSelectedBusinessId(businessId);
  };

  const handleLiquidar = async () => {
    if (blocked) {
      Alert.alert('Liquidación bloqueada', 'Contactá al administrador del pool para desbloquear la liquidación de efectivo.');
      return;
    }
    if (hasPendingSettlement) {
      Alert.alert(
        'Rendición pendiente',
        'Ya tenés una rendición esperando confirmación del comercio. No podés solicitar otra hasta que la confirmen o rechacen.'
      );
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
      const record = await paymentApi.createCashSettlement({
        rider_id: repartidor.id,
        business_id: selectedBusinessId,
        amount: numAmount,
        suggested_business_id: suggestion?.suggested_business_id ?? null,
      });
      onSettlementRequested?.(record);
      await onLiquidado();
      onClose();
      Alert.alert(
        'Pendiente de confirmación',
        `El comercio debe confirmar la rendición de $${numAmount.toFixed(2)}. Tu efectivo en mano no cambia hasta que la confirmen.`
      );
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

          {loadingSuggestion ? (
            <ActivityIndicator size="small" color="#3b82f6" style={styles.suggestionLoader} />
          ) : suggestion ? (
            <View style={styles.suggestionBanner}>
              <Ionicons name="navigate-outline" size={18} color="#1d4ed8" />
              <Text style={styles.suggestionText}>{suggestion.message}</Text>
            </View>
          ) : null}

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
                    suggestion?.suggested_business_id === b.id && styles.businessChipSuggested,
                  ]}
                  onPress={() => handleSelectBusiness(b.id)}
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
                (loading || blocked || businesses.length === 0 || hasPendingSettlement) && styles.buttonDisabled,
              ]}
              disabled={loading || blocked || businesses.length === 0 || hasPendingSettlement}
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
  suggestionLoader: {
    marginBottom: 12,
  },
  suggestionBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: '#eff6ff',
    borderRadius: 10,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#bfdbfe',
  },
  suggestionText: {
    flex: 1,
    fontSize: 13,
    color: '#1e40af',
    fontWeight: '500',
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
  businessChipSuggested: {
    borderColor: '#93c5fd',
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
