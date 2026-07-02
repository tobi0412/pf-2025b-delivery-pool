import React, { useCallback, useEffect, useReducer } from 'react';
import { View, Text, StyleSheet, ActivityIndicator, Alert, TextInput, ScrollView } from 'react-native';
import OpacityPressable from '../components/OpacityPressable';
import { SafeAreaView } from 'react-native-safe-area-context';
import { poolApi } from '../services/pool.service';
import { formatAppError } from '../utils/errors';
import {
  initialPoolDiscoveryDetailState,
  poolDiscoveryDetailReducer,
} from './pool-discovery-detail-state';

type Props = {
  poolId: number;
  onBack: () => void;
  onSubmitted: () => void;
};

export default function PoolDiscoveryDetailScreen({ poolId, onBack, onSubmitted }: Props) {
  const [state, dispatch] = useReducer(poolDiscoveryDetailReducer, initialPoolDiscoveryDetailState);
  const { loading, poolName, termsVersion, termsText, termsAccepted, message, submitting } = state;

  const load = useCallback(async () => {
    dispatch({ type: 'load_start' });
    try {
      const [pool, terms] = await Promise.all([
        poolApi.get(poolId, { force: true }),
        poolApi.terms(poolId, { force: true }),
      ]);
      dispatch({
        type: 'load_success',
        poolName: pool.name,
        termsVersion: terms.terms_version,
        termsText: terms.terms_text,
      });
    } catch (e) {
      Alert.alert('Error', formatAppError(e));
      onBack();
    } finally {
      dispatch({ type: 'load_end' });
    }
  }, [poolId, onBack]);

  useEffect(() => {
    void load();
  }, [load]);

  const submit = async () => {
    if (!termsAccepted) {
      Alert.alert('Términos', 'Debés aceptar el reglamento del pool.');
      return;
    }
    dispatch({ type: 'set_submitting', submitting: true });
    try {
      const result = await poolApi.createJoinRequest(poolId, {
        message: message.trim() || undefined,
        terms_version: termsVersion,
        terms_accepted: true,
      });
      if (result.status === 'AUTO_REJECTED') {
        Alert.alert('Sin cupo', 'Este pool no tiene cupos disponibles ahora.');
      } else {
        Alert.alert('Solicitud enviada', 'El administrador del pool la revisará pronto.');
      }
      onSubmitted();
    } catch (e) {
      Alert.alert('Error', formatAppError(e));
    } finally {
      dispatch({ type: 'set_submitting', submitting: false });
    }
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.safe}>
        <ActivityIndicator size="large" color="#667eea" style={styles.loader} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <OpacityPressable onPress={onBack}>
          <Text style={styles.link}>← Volver</Text>
        </OpacityPressable>
        <Text style={styles.title}>{poolName}</Text>
        {termsText ? <Text style={styles.terms}>{termsText}</Text> : null}
        <OpacityPressable
          style={styles.checkRow}
          onPress={() => dispatch({ type: 'set_terms_accepted', accepted: !termsAccepted })}
        >
          <Text style={styles.checkBox}>{termsAccepted ? '☑' : '☐'}</Text>
          <Text style={styles.checkLabel}>Acepto el reglamento del pool</Text>
        </OpacityPressable>
        <Text style={styles.label}>Mensaje opcional</Text>
        <TextInput
          style={styles.input}
          value={message}
          onChangeText={(value) => dispatch({ type: 'set_message', message: value })}
          placeholder="Contanos brevemente tu zona o experiencia"
          multiline
        />
        <OpacityPressable
          style={[styles.btn, submitting && styles.btnDisabled]}
          disabled={submitting}
          onPress={() => void submit()}
        >
          <Text style={styles.btnText}>{submitting ? 'Enviando…' : 'Enviar solicitud'}</Text>
        </OpacityPressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#f8fafc' },
  loader: { marginTop: 48 },
  scroll: { padding: 20, paddingBottom: 40 },
  link: { color: '#667eea', fontWeight: '600', marginBottom: 16 },
  title: { fontSize: 24, fontWeight: '800', color: '#1e293b', marginBottom: 16 },
  terms: { fontSize: 14, color: '#475569', lineHeight: 22, marginBottom: 16 },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 20 },
  checkBox: { fontSize: 20 },
  checkLabel: { flex: 1, fontSize: 15, color: '#334155' },
  label: { fontSize: 14, fontWeight: '600', color: '#475569', marginBottom: 8 },
  input: {
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 12,
    padding: 14,
    minHeight: 100,
    textAlignVertical: 'top',
    fontSize: 15,
    marginBottom: 20,
    backgroundColor: '#fff',
  },
  btn: {
    backgroundColor: '#667eea',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  btnDisabled: { opacity: 0.6 },
  btnText: { color: '#fff', fontWeight: '700', fontSize: 16 },
});
