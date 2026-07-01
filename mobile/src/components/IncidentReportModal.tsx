import React, { useEffect, useMemo, useState } from 'react';
import { Text, StyleSheet, TouchableOpacity, TextInput, Linking } from 'react-native';
import RiderFormSheet, {
  RiderFormField,
  RiderFormSheetFooter,
  riderFormInputStyle,
} from './RiderFormSheet';
import {
  CLIENT_ABSENT_MIN_WAIT_SECONDS,
  incidentCodesForOrder,
  incidentReportSubtitle,
  type IncidentCode,
} from '../constants/incident-codes';
import type { OrderStatusType } from '../types/pedido';
import { OrderStatus } from '../types/pedido';
import { riderUi } from '../theme/rider-ui';

type Props = {
  visible: boolean;
  code: string;
  notes: string;
  orderStatus: OrderStatusType;
  clientPhone?: string | null;
  submitting: boolean;
  onChangeCode: (code: string) => void;
  onChangeNotes: (notes: string) => void;
  onConfirm: () => void;
  onClose: () => void;
};

export default function IncidentReportModal({
  visible,
  code,
  notes,
  orderStatus,
  clientPhone,
  submitting,
  onChangeCode,
  onChangeNotes,
  onConfirm,
  onClose,
}: Props) {
  const options = useMemo(() => incidentCodesForOrder(orderStatus), [orderStatus]);
  const subtitle = incidentReportSubtitle(code, orderStatus);
  const isClientAbsent = code === 'CLIENT_ABSENT' && orderStatus === OrderStatus.IN_TRAVEL;
  const [waitRemaining, setWaitRemaining] = useState(CLIENT_ABSENT_MIN_WAIT_SECONDS);

  useEffect(() => {
    if (!visible || !isClientAbsent) {
      setWaitRemaining(CLIENT_ABSENT_MIN_WAIT_SECONDS);
      return;
    }
    setWaitRemaining(CLIENT_ABSENT_MIN_WAIT_SECONDS);
    const started = Date.now();
    const timer = setInterval(() => {
      const elapsed = Math.floor((Date.now() - started) / 1000);
      setWaitRemaining(Math.max(0, CLIENT_ABSENT_MIN_WAIT_SECONDS - elapsed));
    }, 1000);
    return () => clearInterval(timer);
  }, [visible, isClientAbsent, code]);

  const confirmDisabled =
    submitting || (isClientAbsent && waitRemaining > 0);

  const dialClient = () => {
    if (!clientPhone) return;
    const normalized = clientPhone.replace(/\s/g, '');
    void Linking.openURL(`tel:${normalized}`);
  };

  return (
    <RiderFormSheet
      visible={visible}
      onClose={onClose}
      title="Reportar incidencia"
      subtitle={subtitle}
      icon="alert-circle-outline"
      variant="danger"
      footer={
        <RiderFormSheetFooter
          primaryLabel={
            isClientAbsent && waitRemaining > 0
              ? `Esperá ${Math.ceil(waitRemaining / 60)}:${String(waitRemaining % 60).padStart(2, '0')}`
              : 'Confirmar incidencia'
          }
          primaryLoadingLabel="Enviando…"
          onPrimary={onConfirm}
          primaryLoading={submitting}
          primaryDisabled={confirmDisabled}
          primaryVariant="danger"
          onSecondary={onClose}
          secondaryDisabled={submitting}
        />
      }
    >
      {isClientAbsent ? (
        <Text style={styles.waitHint}>
          Esperá al menos 3 minutos en el destino e intentá contactar al cliente antes de reportar.
        </Text>
      ) : null}

      {isClientAbsent && clientPhone ? (
        <TouchableOpacity style={styles.contactBtn} onPress={dialClient} disabled={submitting}>
          <Text style={styles.contactBtnText}>Llamar al cliente ({clientPhone})</Text>
        </TouchableOpacity>
      ) : null}

      <Text style={styles.sectionLabel}>Motivo</Text>
      {options.map((o) => (
        <TouchableOpacity
          key={o.code}
          style={[styles.option, code === o.code && styles.optionActive]}
          onPress={() => onChangeCode(o.code)}
          disabled={submitting}
        >
          <Text style={[styles.optionText, code === o.code && styles.optionTextActive]}>
            {o.label}
          </Text>
        </TouchableOpacity>
      ))}

      <RiderFormField label="Notas (opcional)" hint="Detalle adicional para el comercio o el admin.">
        <TextInput
          style={[riderFormInputStyle(), styles.notesInput]}
          value={notes}
          onChangeText={onChangeNotes}
          multiline
          placeholder="Detalle adicional…"
          placeholderTextColor={riderUi.inkSoft}
          editable={!submitting}
          textAlignVertical="top"
        />
      </RiderFormField>
    </RiderFormSheet>
  );
}

const styles = StyleSheet.create({
  sectionLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: riderUi.ink,
    marginBottom: 8,
  },
  option: {
    borderWidth: 1,
    borderColor: riderUi.border,
    borderRadius: riderUi.radiusSm,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginBottom: 8,
  },
  optionActive: {
    borderColor: riderUi.danger,
    backgroundColor: '#fef2f2',
  },
  optionText: {
    fontSize: 14,
    color: riderUi.ink,
  },
  optionTextActive: {
    color: riderUi.danger,
    fontWeight: '700',
  },
  notesInput: {
    minHeight: 72,
  },
  waitHint: {
    fontSize: 13,
    color: riderUi.inkMuted,
    marginBottom: 10,
    lineHeight: 18,
  },
  contactBtn: {
    marginBottom: 12,
    paddingVertical: 10,
    alignItems: 'center',
    borderRadius: riderUi.radiusSm,
    backgroundColor: '#eff6ff',
    borderWidth: 1,
    borderColor: '#bfdbfe',
  },
  contactBtnText: {
    color: '#1d4ed8',
    fontWeight: '700',
    fontSize: 13,
  },
});
