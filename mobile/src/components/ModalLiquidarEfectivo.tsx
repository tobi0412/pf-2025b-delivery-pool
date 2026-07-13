import React, { useEffect, useReducer } from 'react';
import {
  View,
  Text,
  TextInput,
  ActivityIndicator,
  Alert,
  StyleSheet,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { RepartidorResponse, riderCashAmount, riderCashLimit } from '../types/repartidor';
import { paymentApi, SettlementSuggestion } from '../services/payment.service';
import type { CashSettlementRecord } from '../services/payment.service';
import RiderFormSheet, {
  RiderFormField,
  RiderFormSheetFooter,
} from './RiderFormSheet';
import { riderFormInputStyle } from './rider-form-field-styles';
import { riderUi } from '../theme/rider-ui';
import { formatMoney, formatMoneyAmount, parseMoneyInput } from '../utils/money';

interface ModalLiquidarEfectivoProps {
  visible: boolean;
  repartidor: RepartidorResponse | null;
  hasPendingSettlement?: boolean;
  onClose: () => void;
  onLiquidado: () => Promise<void>;
  onSettlementRequested?: (record: CashSettlementRecord) => void;
}

type FormState = {
  amount: string;
  loading: boolean;
  error: string;
  suggestion: SettlementSuggestion | null;
  loadingSuggestion: boolean;
};

type FormAction =
  | { type: 'open'; amount: string }
  | { type: 'suggestion_loaded'; suggestion: SettlementSuggestion }
  | { type: 'suggestion_failed' }
  | { type: 'set_amount'; amount: string }
  | { type: 'set_error'; error: string }
  | { type: 'submit_start' }
  | { type: 'submit_end' };

const initialFormState: FormState = {
  amount: '',
  loading: false,
  error: '',
  suggestion: null,
  loadingSuggestion: false,
};

function formReducer(state: FormState, action: FormAction): FormState {
  switch (action.type) {
    case 'open':
      return {
        ...initialFormState,
        amount: action.amount,
        loadingSuggestion: true,
      };
    case 'suggestion_loaded':
      return { ...state, suggestion: action.suggestion, loadingSuggestion: false };
    case 'suggestion_failed':
      return {
        ...state,
        suggestion: null,
        loadingSuggestion: false,
        error: 'No se pudo obtener el comercio indicado para rendir.',
      };
    case 'set_amount':
      return { ...state, amount: action.amount };
    case 'set_error':
      return { ...state, error: action.error };
    case 'submit_start':
      return { ...state, loading: true, error: '' };
    case 'submit_end':
      return { ...state, loading: false };
    default: {
      const _exhaustive: never = action;
      return state;
    }
  }
}

export default function ModalLiquidarEfectivo({
  visible,
  repartidor,
  hasPendingSettlement = false,
  onClose,
  onLiquidado,
  onSettlementRequested,
}: ModalLiquidarEfectivoProps) {
  const [form, dispatchForm] = useReducer(formReducer, initialFormState);
  const { amount, loading, error, suggestion, loadingSuggestion } = form;

  useEffect(() => {
    if (!visible || !repartidor) return;
    const saldo = riderCashAmount(repartidor);
    dispatchForm({ type: 'open', amount: saldo > 0 ? formatMoneyAmount(saldo) : '' });
    paymentApi
      .getSettlementSuggestion()
      .then((s) => dispatchForm({ type: 'suggestion_loaded', suggestion: s }))
      .catch(() => dispatchForm({ type: 'suggestion_failed' }));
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
      Alert.alert(
        'Liquidación bloqueada',
        'Contactá al administrador del pool para desbloquear la liquidación de efectivo.',
      );
      return;
    }
    if (hasPendingSettlement) {
      Alert.alert(
        'Rendición pendiente',
        'Ya tenés una rendición esperando confirmación del comercio. No podés solicitar otra hasta que la confirmen o rechacen.',
      );
      return;
    }
    if (!suggestion) {
      dispatchForm({
        type: 'set_error',
        error: 'No hay comercio indicado para rendir. Contactá al administrador del pool.',
      });
      return;
    }
    const numAmount = parseMoneyInput(amount);
    if (isNaN(numAmount) || numAmount <= 0) {
      dispatchForm({ type: 'set_error', error: 'Ingresá un monto válido mayor a cero' });
      return;
    }
    if (numAmount > currentBalance) {
      dispatchForm({ type: 'set_error', error: 'El monto supera el efectivo en mano' });
      return;
    }

    dispatchForm({ type: 'submit_start' });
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
        `El comercio debe confirmar la rendición de ${formatMoney(numAmount)}. Tu efectivo en mano no cambia hasta que la confirmen.`,
      );
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ??
        (err instanceof Error ? err.message : 'No se pudo liquidar el efectivo');
      dispatchForm({ type: 'set_error', error: msg });
    } finally {
      dispatchForm({ type: 'submit_end' });
    }
  };

  return (
    <RiderFormSheet
      visible={visible}
      onClose={onClose}
      title="Rendir efectivo"
      subtitle="Registrá cuánto vas a entregar en el comercio indicado por el pool."
      icon="cash-multiple"
      footer={
        <RiderFormSheetFooter
          primaryLabel="Registrar rendición"
          onPrimary={() => void handleLiquidar()}
          primaryDisabled={!canSubmit}
          primaryLoading={loading}
          onSecondary={onClose}
          secondaryDisabled={loading}
        />
      }
    >
      <View style={styles.balanceCard}>
        <Text style={styles.balanceLabel}>Efectivo en mano</Text>
        <Text style={styles.balanceAmount}>{formatMoney(currentBalance)}</Text>
        <Text style={styles.balanceLimit}>Límite {formatMoney(cashLimit)}</Text>
        <View style={styles.progressTrack}>
          <View
            style={[
              styles.progressFill,
              {
                width: `${Math.min(progressPercentage, 100)}%`,
                backgroundColor: progressPercentage > 90 ? riderUi.danger : riderUi.accent,
              },
            ]}
          />
        </View>
      </View>

      {hasPendingSettlement ? (
        <View style={styles.warnBox}>
          <MaterialCommunityIcons name="clock-outline" size={18} color="#b45309" />
          <Text style={styles.warnText}>
            Tenés una rendición pendiente de confirmación. Esperá antes de crear otra.
          </Text>
        </View>
      ) : null}

      {blocked ? (
        <View style={styles.warnBox}>
          <MaterialCommunityIcons name="lock-alert-outline" size={18} color={riderUi.danger} />
          <Text style={styles.warnText}>
            Liquidación bloqueada. Contactá al administrador del pool.
          </Text>
        </View>
      ) : null}

      {loadingSuggestion ? (
        <ActivityIndicator color={riderUi.accent} style={styles.loader} />
      ) : suggestion ? (
        <>
          <View style={styles.suggestionBox}>
            <MaterialCommunityIcons name="navigation-variant" size={18} color={riderUi.accent} />
            <Text style={styles.suggestionText}>{suggestion.message}</Text>
          </View>
          <View style={styles.businessCard}>
            <MaterialCommunityIcons name="store-outline" size={22} color={riderUi.accent} />
            <View style={styles.businessText}>
              <Text style={styles.businessLabel}>Comercio indicado</Text>
              <Text style={styles.businessName}>{suggestion.suggested_business_name}</Text>
            </View>
          </View>
        </>
      ) : (
        <Text style={styles.muted}>
          No hay comercio indicado para rendir. Contactá al administrador del pool.
        </Text>
      )}

      <RiderFormField label="Monto a entregar" hint="No puede superar tu efectivo en mano.">
        <TextInput
          value={amount}
          onChangeText={(value) => dispatchForm({ type: 'set_amount', amount: value })}
          placeholder="0,00"
          keyboardType="decimal-pad"
          style={[riderFormInputStyle(), error ? styles.inputError : null]}
          editable={!loading && !blocked && suggestion != null}
          placeholderTextColor={riderUi.inkSoft}
        />
        {error ? <Text style={styles.errorText}>{error}</Text> : null}
      </RiderFormField>
    </RiderFormSheet>
  );
}

const styles = StyleSheet.create({
  balanceCard: {
    backgroundColor: riderUi.accentSoft,
    borderRadius: 14,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: riderUi.accentBorder,
  },
  balanceLabel: { fontSize: 12, fontWeight: '700', color: riderUi.inkMuted },
  balanceAmount: {
    fontSize: 32,
    fontWeight: '800',
    color: riderUi.accent,
    marginTop: 4,
    textAlign: 'center',
  },
  balanceLimit: {
    fontSize: 13,
    color: riderUi.inkMuted,
    textAlign: 'center',
    marginTop: 2,
  },
  progressTrack: {
    height: 8,
    backgroundColor: '#e2e8f0',
    borderRadius: 4,
    marginTop: 12,
    overflow: 'hidden',
  },
  progressFill: { height: '100%', borderRadius: 4 },
  warnBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: '#fffbeb',
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#fde68a',
  },
  warnText: { flex: 1, fontSize: 13, color: '#92400e', lineHeight: 18 },
  loader: { marginVertical: 12 },
  suggestionBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  suggestionText: { flex: 1, fontSize: 13, color: riderUi.ink, lineHeight: 18 },
  businessCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: riderUi.accentBorder,
    backgroundColor: riderUi.surface,
    marginBottom: 8,
  },
  businessText: { flex: 1 },
  businessLabel: { fontSize: 12, color: riderUi.inkMuted, fontWeight: '600' },
  businessName: { fontSize: 16, fontWeight: '800', color: riderUi.ink, marginTop: 2 },
  muted: { fontSize: 14, color: riderUi.inkMuted, marginBottom: 12, lineHeight: 20 },
  inputError: { borderColor: riderUi.danger },
  errorText: { color: riderUi.danger, fontSize: 13, marginTop: 6 },
});
