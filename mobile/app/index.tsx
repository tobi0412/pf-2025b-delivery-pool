import { useEffect, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, View, ActivityIndicator, Text } from 'react-native';
import * as Linking from 'expo-linking';
import { useRouter } from 'expo-router';
import { useAuth } from '../src/contexts/AuthContext';
import LoginScreen from '../src/screens/LoginScreen';
import RegisterScreen from '../src/screens/RegisterScreen';
import PedidosScreen from '../src/screens/PedidosScreen';

type AuthScreen = 'login' | 'register';

function parseJoinPoolUrl(url: string): { poolId: string; token: string } | null {
  const parsed = Linking.parse(url);
  const token = parsed.queryParams?.token;
  const poolId = parsed.queryParams?.poolId ?? parsed.queryParams?.pool_id;
  if (typeof token === 'string' && token && (typeof poolId === 'string' || typeof poolId === 'number')) {
    return { poolId: String(poolId), token };
  }
  return null;
}

function AppContent() {
  const router = useRouter();
  const { session, repartidor, loading } = useAuth();
  const [authScreen, setAuthScreen] = useState<AuthScreen>('login');

  useEffect(() => {
    if (!session || !repartidor) return;

    const goJoin = (url: string | null) => {
      if (!url) return;
      const parsed = parseJoinPoolUrl(url);
      if (parsed) {
        router.push(`/join-pool?poolId=${parsed.poolId}&token=${encodeURIComponent(parsed.token)}`);
      }
    };

    void Linking.getInitialURL().then(goJoin);
    const sub = Linking.addEventListener('url', (e) => goJoin(e.url));
    return () => sub.remove();
  }, [session, repartidor, router]);

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#667eea" />
        <Text style={styles.loadingText}>Cargando...</Text>
      </View>
    );
  }

  if (!session || !repartidor) {
    if (authScreen === 'register') {
      return <RegisterScreen onIrALogin={() => setAuthScreen('login')} />;
    }
    return <LoginScreen onIrARegistro={() => setAuthScreen('register')} />;
  }

  return <PedidosScreen />;
}

export default function Index() {
  return (
    <View style={styles.container}>
      <AppContent />
      <StatusBar style="light" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f5f5f5',
  },
  loadingText: {
    marginTop: 10,
    fontSize: 16,
    color: '#666',
  },
});
