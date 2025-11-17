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
import { RepartidorResponse } from '../types/repartidor';

interface ModalActualizarEfectivoProps {
  visible: boolean;
  repartidor: RepartidorResponse | null;
  onClose: () => void;
  onActualizar: (monto: number) => Promise<void>;
}

export default function ModalActualizarEfectivo({
  visible,
  repartidor,
  onClose,
  onActualizar,
}: ModalActualizarEfectivoProps) {
  const [amount, setAmount] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Cargar el monto actual cuando se abre el modal
  useEffect(() => {
    if (visible && repartidor) {
      setAmount((repartidor.efectivoEnMano || 0).toString());
      setError('');
    }
  }, [visible, repartidor]);

  if (!repartidor) return null;

  const validateAmount = (value: string): boolean => {
    const numValue = parseFloat(value);

    // Verificar si es un número válido
    if (isNaN(numValue)) {
      setError('Ingresa un número válido');
      return false;
    }

    // Verificar si es positivo o cero
    if (numValue < 0) {
      setError('El monto debe ser mayor o igual a cero');
      return false;
    }

    // Limpiar error si la validación pasa
    setError('');
    return true;
  };

  const handleAmountChange = (value: string) => {
    setAmount(value);

    // Resetear error cuando el usuario empieza a escribir
    if (error) {
      setError('');
    }

    // Validar solo si el valor no está vacío
    if (value !== '') {
      validateAmount(value);
    }
  };

  const handleUpdateCash = async () => {
    if (!validateAmount(amount)) {
      return;
    }

    setLoading(true);

    try {
      const newBalance = parseFloat(amount);
      await onActualizar(newBalance);
      onClose();
    } catch (err) {
      console.error('Error actualizando efectivo:', err);
    } finally {
      setLoading(false);
    }
  };

  const currentBalance = repartidor.efectivoEnMano || 0;
  const cashLimit = repartidor.topeEfectivo || 0;
  const progressPercentage = cashLimit > 0 ? (currentBalance / cashLimit) * 100 : 0;

  return (
    <Modal
      visible={visible}
      animationType="fade"
      transparent={true}
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <View style={styles.container}>
          {/* Header */}
          <View style={styles.header}>
            <Text style={styles.headerTitle}>Actualizar Efectivo</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeButton}>
              <Ionicons name="close" size={24} color="#6b7280" />
            </TouchableOpacity>
          </View>

          {/* Balance Actual */}
          <View style={styles.currentBalanceSection}>
            <Text style={styles.sectionLabel}>Saldo Actual</Text>
            <View style={styles.balanceCard}>
              <Text style={styles.balanceAmount}>
                ${currentBalance.toFixed(2)}
              </Text>
              <Text style={styles.balanceLimit}>
                Límite: ${cashLimit.toFixed(2)}
              </Text>

              {/* Barra de progreso */}
              <View style={styles.progressBarContainer}>
                <View
                  style={[
                    styles.progressBarFill,
                    {
                      width: `${Math.min(progressPercentage, 100)}%`,
                      backgroundColor:
                        progressPercentage > 90 ? '#ef4444' : '#3b82f6',
                    },
                  ]}
                />
              </View>
            </View>
          </View>

          {/* Input de Nuevo Monto */}
          <View style={styles.inputSection}>
            <Text style={styles.sectionLabel}>Nuevo Monto</Text>
            <TextInput
              value={amount}
              onChangeText={handleAmountChange}
              placeholder="Ingresa el nuevo monto"
              keyboardType="decimal-pad"
              style={[
                styles.input,
                error ? styles.inputError : styles.inputNormal,
              ]}
              editable={!loading}
            />
            {error ? <Text style={styles.errorText}>{error}</Text> : null}
          </View>

          {/* Botones de Acción */}
          <View style={styles.actionsContainer}>
            <TouchableOpacity
              onPress={onClose}
              style={[styles.button, styles.cancelButton]}
              disabled={loading}
            >
              <Text style={styles.cancelButtonText}>Cancelar</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={handleUpdateCash}
              style={[
                styles.button,
                styles.updateButton,
                (loading || !amount || error) && styles.buttonDisabled,
              ]}
              disabled={loading || !amount || !!error}
            >
              {loading ? (
                <ActivityIndicator color="white" />
              ) : (
                <Text style={styles.updateButtonText}>Actualizar</Text>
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
    marginBottom: 24,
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
    marginBottom: 24,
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
    fontSize: 32,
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
    height: 12,
    backgroundColor: '#e5e7eb',
    borderRadius: 6,
    marginTop: 12,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    borderRadius: 6,
  },
  inputSection: {
    marginBottom: 24,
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

