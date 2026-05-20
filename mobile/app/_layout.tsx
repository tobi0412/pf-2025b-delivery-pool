import { Stack } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider } from '../src/contexts/AuthContext';
import { PushNavigationProvider } from '../src/contexts/PushNavigationContext';

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <PushNavigationProvider>
          <Stack screenOptions={{ headerShown: false }} />
        </PushNavigationProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
