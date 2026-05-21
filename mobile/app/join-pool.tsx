import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import JoinPoolScreen from '../src/screens/JoinPoolScreen';
import { shiftApi } from '../src/services/shift.service';
import { formatAppError } from '../src/utils/errors';

export default function JoinPoolRoute() {
  const router = useRouter();
  const params = useLocalSearchParams<{ poolId?: string; token?: string }>();
  const initialPoolId = Number(params.poolId);
  const token = typeof params.token === 'string' ? params.token : '';
  const [resolvedPoolId, setResolvedPoolId] = useState<number | null>(
    initialPoolId || null
  );
  const [loading, setLoading] = useState(!!token && !initialPoolId);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token || initialPoolId) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    shiftApi
      .joinPreview(token)
      .then((preview) => {
        if (!cancelled) setResolvedPoolId(preview.pool_id);
      })
      .catch((err) => {
        if (!cancelled) setError(formatAppError(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [initialPoolId, token]);

  if (!token) {
    return (
      <View style={styles.center}>
        <Text style={styles.title}>Invitación incompleta</Text>
        <Text style={styles.text}>Pegá el código de invitación desde la pantalla principal.</Text>
        <TouchableOpacity style={styles.button} onPress={() => router.replace('/')}>
          <Text style={styles.buttonText}>Volver</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#667eea" />
        <Text style={styles.text}>Validando invitación…</Text>
      </View>
    );
  }

  if (!resolvedPoolId || error) {
    return (
      <View style={styles.center}>
        <Text style={styles.title}>No pudimos abrir la invitación</Text>
        <Text style={styles.text}>{error ?? 'Código inválido o vencido.'}</Text>
        <TouchableOpacity style={styles.button} onPress={() => router.replace('/')}>
          <Text style={styles.buttonText}>Volver</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <JoinPoolScreen
      poolId={resolvedPoolId}
      invitationToken={token}
      onDone={() => router.replace('/')}
      onBack={() => router.back()}
    />
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: '#f5f5f5',
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    color: '#111827',
    textAlign: 'center',
    marginBottom: 8,
  },
  text: {
    fontSize: 14,
    color: '#6b7280',
    textAlign: 'center',
    marginTop: 8,
  },
  button: {
    marginTop: 20,
    borderRadius: 10,
    backgroundColor: '#667eea',
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  buttonText: {
    color: '#fff',
    fontWeight: '700',
  },
});
