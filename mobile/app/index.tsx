import { useEffect, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, View, ActivityIndicator, Text } from 'react-native';
import * as Linking from 'expo-linking';
import { useRouter } from 'expo-router';
import { useAuth } from '../src/contexts/AuthContext';
import LoginScreen from '../src/screens/LoginScreen';
import RegisterScreen from '../src/screens/RegisterScreen';
import PedidosScreen from '../src/screens/PedidosScreen';
import { joinPoolRoute, parseJoinPoolUrl } from '../src/utils/join-pool-url';

type AuthScreen = 'login' | 'register';

const handledJoinTokens = new Set<string>();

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
        const key = parsed.token;
        if (handledJoinTokens.has(key)) return;
        handledJoinTokens.add(key);
        router.push(joinPoolRoute(parsed));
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
