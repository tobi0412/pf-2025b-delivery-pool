import 'react-native-gesture-handler';
import { Stack } from 'expo-router';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider } from '../src/contexts/AuthContext';
import { DeliverySyncProvider } from '../src/contexts/DeliverySyncContext';
import { PushNavigationProvider } from '../src/contexts/PushNavigationContext';

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <AuthProvider>
          <DeliverySyncProvider>
            <PushNavigationProvider>
              <Stack screenOptions={{ headerShown: false }} />
            </PushNavigationProvider>
          </DeliverySyncProvider>
        </AuthProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
