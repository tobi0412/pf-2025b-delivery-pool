import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  TextInput,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { poolApi } from '../services/pool.service';
import { formatAppError } from '../utils/errors';

type Props = {
  poolId: number;
  onBack: () => void;
  onSubmitted: () => void;
};

export default function PoolDiscoveryDetailScreen({ poolId, onBack, onSubmitted }: Props) {
  const [loading, setLoading] = useState(true);
  const [poolName, setPoolName] = useState('');
  const [termsVersion, setTermsVersion] = useState('1');
  const [termsText, setTermsText] = useState<string | null>(null);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [pool, terms] = await Promise.all([
        poolApi.get(poolId, { force: true }),
        poolApi.terms(poolId, { force: true }),
      ]);
      setPoolName(pool.name);
      setTermsVersion(terms.terms_version);
      setTermsText(terms.terms_text);
    } catch (e) {
      Alert.alert('Error', formatAppError(e));
      onBack();
    } finally {
      setLoading(false);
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
    setSubmitting(true);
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
      setSubmitting(false);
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
        <TouchableOpacity onPress={onBack}>
          <Text style={styles.link}>← Volver</Text>
        </TouchableOpacity>
        <Text style={styles.title}>{poolName}</Text>
        {termsText ? <Text style={styles.terms}>{termsText}</Text> : null}
        <TouchableOpacity
          style={styles.checkRow}
          onPress={() => setTermsAccepted((v) => !v)}
        >
          <Text style={styles.checkBox}>{termsAccepted ? '☑' : '☐'}</Text>
          <Text style={styles.checkLabel}>Acepto el reglamento del pool</Text>
        </TouchableOpacity>
        <Text style={styles.label}>Mensaje opcional</Text>
        <TextInput
          style={styles.input}
          value={message}
          onChangeText={setMessage}
          placeholder="Contanos brevemente tu zona o experiencia"
          multiline
        />
        <TouchableOpacity
          style={[styles.btn, submitting && styles.btnDisabled]}
          disabled={submitting}
          onPress={() => void submit()}
        >
          <Text style={styles.btnText}>{submitting ? 'Enviando…' : 'Solicitar ingreso'}</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#f8fafc' },
  scroll: { padding: 16, gap: 12 },
  link: { color: '#667eea', fontWeight: '600' },
  title: { fontSize: 22, fontWeight: '700', color: '#111827' },
  terms: { fontSize: 13, color: '#4b5563', lineHeight: 20 },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  checkBox: { fontSize: 18 },
  checkLabel: { flex: 1, fontSize: 14, color: '#374151' },
  label: { fontSize: 13, fontWeight: '600', color: '#374151' },
  input: {
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 8,
    padding: 12,
    minHeight: 80,
    backgroundColor: '#fff',
    textAlignVertical: 'top',
  },
  btn: {
    backgroundColor: '#667eea',
    padding: 14,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 8,
  },
  btnDisabled: { opacity: 0.6 },
  btnText: { color: '#fff', fontWeight: '700' },
  loader: { marginTop: 40 },
});
