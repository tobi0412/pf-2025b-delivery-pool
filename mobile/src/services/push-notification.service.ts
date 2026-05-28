import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import api from './api.service';

const isPhysicalDevice = Constants.isDevice ?? true;

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

/**
 * Solicita permiso, obtiene Expo push token y lo registra en PATCH /api/riders/me/push-token.
 * Falla en silencio si no hay dispositivo físico o permiso denegado.
 */
export async function registerRiderPushToken(): Promise<void> {
  if (!isPhysicalDevice) {
    return;
  }

  const { status: existing } = await Notifications.getPermissionsAsync();
  let finalStatus = existing;
  if (existing !== 'granted') {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }
  if (finalStatus !== 'granted') {
    return;
  }

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'Pedidos y turnos',
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }

  const projectId =
    process.env.EXPO_PUBLIC_EAS_PROJECT_ID ??
    (Constants.expoConfig?.extra?.eas?.projectId as string | undefined);

  const tokenResponse = await Notifications.getExpoPushTokenAsync(
    projectId ? { projectId } : undefined
  );
  const token = tokenResponse.data?.trim();
  if (!token) {
    return;
  }

  await api.patch('/riders/me/push-token', { expo_push_token: token });
}
