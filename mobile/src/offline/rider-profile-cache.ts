import AsyncStorage from '@react-native-async-storage/async-storage';
import type { RepartidorResponse } from '../types/repartidor';

const STORAGE_KEY = '@dp/offline/rider-profile/v1';

export async function saveRiderProfile(profile: RepartidorResponse): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
}

export async function loadRiderProfile(): Promise<RepartidorResponse | null> {
  const raw = await AsyncStorage.getItem(STORAGE_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as RepartidorResponse;
  } catch {
    return null;
  }
}

export async function clearRiderProfile(): Promise<void> {
  await AsyncStorage.removeItem(STORAGE_KEY);
}
