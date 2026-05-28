import React from 'react';
import { Text, StyleSheet, TouchableOpacity, TextInput } from 'react-native';
import RiderFormSheet, {
  RiderFormField,
  RiderFormSheetFooter,
  riderFormInputStyle,
} from './RiderFormSheet';
import { INCIDENT_CODES } from '../constants/incident-codes';
import { riderUi } from '../theme/rider-ui';

type Props = {
  visible: boolean;
  code: string;
  notes: string;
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
  submitting,
  onChangeCode,
  onChangeNotes,
  onConfirm,
  onClose,
}: Props) {
  return (
    <RiderFormSheet
      visible={visible}
      onClose={onClose}
      title="Reportar incidencia"
      subtitle="El pedido se cancelará sin penalización de honorario."
      icon="alert-circle-outline"
      variant="danger"
      footer={
        <RiderFormSheetFooter
          primaryLabel="Confirmar incidencia"
          primaryLoadingLabel="Enviando…"
          onPrimary={onConfirm}
          primaryLoading={submitting}
          primaryDisabled={submitting}
          primaryVariant="danger"
          onSecondary={onClose}
          secondaryDisabled={submitting}
        />
      }
    >
      <Text style={styles.sectionLabel}>Motivo</Text>
      {INCIDENT_CODES.map((o) => (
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
    fontSize: 14,
    fontWeight: '700',
    color: riderUi.ink,
    marginBottom: 10,
  },
  option: {
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 8,
    backgroundColor: '#f8fafc',
  },
  optionActive: {
    borderColor: riderUi.danger,
    backgroundColor: '#fef2f2',
  },
  optionText: { fontSize: 15, color: riderUi.ink },
  optionTextActive: { fontWeight: '700', color: riderUi.danger },
  notesInput: { minHeight: 88 },
});
