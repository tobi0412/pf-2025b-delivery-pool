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
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { RepartidorResponse, riderCashAmount, riderCashLimit } from '../types/repartidor';
import { paymentApi, SettlementSuggestion } from '../services/payment.service';
import type { CashSettlementRecord } from '../services/payment.service';

interface ModalLiquidarEfectivoProps {
  visible: boolean;
  repartidor: RepartidorResponse | null;
  hasPendingSettlement?: boolean;
  onClose: () => void;
  onLiquidado: () => Promise<void>;
  onSettlementRequested?: (record: CashSettlementRecord) => void;
}

export default function ModalLiquidarEfectivo({
  visible,
  repartidor,
  hasPendingSettlement = false,
  onClose,
  onLiquidado,
  onSettlementRequested,
}: ModalLiquidarEfectivoProps) {
  const [amount, setAmount] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [suggestion, setSuggestion] = useState<SettlementSuggestion | null>(null);
  const [loadingSuggestion, setLoadingSuggestion] = useState(false);

  useEffect(() => {
    if (visible && repartidor) {
      const saldo = riderCashAmount(repartidor);
      setAmount(saldo > 0 ? saldo.toString() : '');
      setError('');
      setSuggestion(null);
      setLoadingSuggestion(true);
      paymentApi
        .getSettlementSuggestion()
        .then((s) => {
          setSuggestion(s);
        })
        .catch(() => {
          setSuggestion(null);
          setError('No se pudo obtener el comercio indicado para rendir.');
        })
        .finally(() => setLoadingSuggestion(false));
    }
  }, [visible, repartidor]);

  if (!repartidor) return null;

  const currentBalance = riderCashAmount(repartidor);
  const cashLimit = riderCashLimit(repartidor);
  const progressPercentage = cashLimit > 0 ? (currentBalance / cashLimit) * 100 : 0;
  const blocked = repartidor.cash_settlement_blocked === true;
  const canSubmit =
    !loading &&
    !blocked &&
    !hasPendingSettlement &&
    !loadingSuggestion &&
    suggestion != null;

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
    if (!suggestion) {
      setError('No hay comercio indicado para rendir. Contactá al administrador del pool.');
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
        business_id: suggestion.suggested_business_id,
        amount: numAmount,
        suggested_business_id: suggestion.suggested_business_id,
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
          ) : (
            <Text style={styles.hintText}>
              No hay comercio indicado para rendir. Contactá al administrador del pool.
            </Text>
          )}

          {blocked && (
            <Text style={styles.blockedText}>
              Tenés la liquidación bloqueada. No podés registrar entregas de efectivo hasta regularizar la situación.
            </Text>
          )}

          {suggestion ? (
            <View style={styles.businessSection}>
              <Text style={styles.sectionLabel}>Comercio indicado</Text>
              <View style={styles.businessCard}>
                <Ionicons name="storefront-outline" size={20} color="#1d4ed8" />
                <Text style={styles.businessName}>{suggestion.suggested_business_name}</Text>
              </View>
              <Text style={styles.hintText}>Solo podés rendir en este local.</Text>
            </View>
          ) : null}

          <View style={styles.inputSection}>
            <Text style={styles.sectionLabel}>Monto a entregar</Text>
            <TextInput
              value={amount}
              onChangeText={setAmount}
              placeholder="0.00"
              keyboardType="decimal-pad"
              style={[styles.input, error ? styles.inputError : styles.inputNormal]}
              editable={!loading && !blocked && suggestion != null}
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
              style={[styles.button, styles.updateButton, !canSubmit && styles.buttonDisabled]}
              disabled={!canSubmit}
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
  businessSection: {
    marginBottom: 16,
  },
  businessCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: '#93c5fd',
    backgroundColor: '#eff6ff',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 8,
  },
  businessName: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
    color: '#1e40af',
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
