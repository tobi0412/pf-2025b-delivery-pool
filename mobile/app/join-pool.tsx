import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useReducer } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import OpacityPressable from '../src/components/OpacityPressable';
import JoinPoolScreen from '../src/screens/JoinPoolScreen';
import { shiftApi } from '../src/services/shift.service';
import { formatAppError } from '../src/utils/errors';
import { useAuth } from '../src/contexts/AuthContext';

type PreviewState = {
  resolvedPoolId: number | null;
  loading: boolean;
  error: string | null;
};

type PreviewAction =
  | { type: 'start' }
  | { type: 'success'; poolId: number }
  | { type: 'error'; message: string };

function previewReducer(state: PreviewState, action: PreviewAction): PreviewState {
  switch (action.type) {
    case 'start':
      return { ...state, loading: true, error: null };
    case 'success':
      return { loading: false, error: null, resolvedPoolId: action.poolId };
    case 'error':
      return { ...state, loading: false, error: action.message };
    default: {
      const _exhaustive: never = action;
      return state;
    }
  }
}

export default function JoinPoolRoute() {
  const router = useRouter();
  const { session, repartidor, loading: authLoading } = useAuth();
  const params = useLocalSearchParams<{ poolId?: string; token?: string }>();
  const initialPoolId = Number(params.poolId);
  const token = typeof params.token === 'string' ? params.token : '';
  const [preview, dispatchPreview] = useReducer(previewReducer, {
    resolvedPoolId: initialPoolId || null,
    loading: !!token && !initialPoolId,
    error: null,
  });
  const { resolvedPoolId, loading, error } = preview;

  useEffect(() => {
    if (authLoading || !session || !repartidor) return;
    if (!token || initialPoolId) return;
    let cancelled = false;
    dispatchPreview({ type: 'start' });
    shiftApi
      .joinPreview(token)
      .then((result) => {
        if (!cancelled) dispatchPreview({ type: 'success', poolId: result.pool_id });
      })
      .catch((err) => {
        if (!cancelled) dispatchPreview({ type: 'error', message: formatAppError(err) });
      });
    return () => {
      cancelled = true;
    };
  }, [authLoading, initialPoolId, repartidor, session, token]);

  if (!token) {
    return (
      <View style={styles.center}>
        <Text style={styles.title}>Invitación incompleta</Text>
        <Text style={styles.text}>Pegá el código de invitación desde la pantalla principal.</Text>
        <OpacityPressable style={styles.button} onPress={() => router.replace('/')}>
          <Text style={styles.buttonText}>Volver</Text>
        </OpacityPressable>
      </View>
    );
  }

  if (authLoading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#667eea" />
        <Text style={styles.text}>Abriendo la app…</Text>
      </View>
    );
  }

  if (!session || !repartidor) {
    return (
      <View style={styles.center}>
        <Text style={styles.title}>Iniciá sesión para unirte</Text>
        <Text style={styles.text}>
          Expo abrió la invitación, pero necesitás iniciar sesión como repartidor antes de reservar turnos.
          Después podés pegar este mismo código desde la app.
        </Text>
        <View style={styles.tokenBox}>
          <Text selectable style={styles.tokenText}>{token}</Text>
        </View>
        <OpacityPressable style={styles.button} onPress={() => router.replace('/')}>
          <Text style={styles.buttonText}>Ir a iniciar sesión</Text>
        </OpacityPressable>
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
        <OpacityPressable style={styles.button} onPress={() => router.replace('/')}>
          <Text style={styles.buttonText}>Volver</Text>
        </OpacityPressable>
      </View>
    );
  }

  return (
    <JoinPoolScreen
      poolId={resolvedPoolId}
      invitationToken={token}
      onDone={() => router.replace('/')}
      onBack={() => router.replace('/')}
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
  tokenBox: {
    marginTop: 14,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#d1d5db',
    backgroundColor: '#fff',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  tokenText: {
    color: '#374151',
    fontSize: 12,
    textAlign: 'center',
  },
});
