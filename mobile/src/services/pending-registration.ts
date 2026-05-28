import AsyncStorage from '@react-native-async-storage/async-storage';
import type { RegisterRiderInput } from './auth.service';

const STORAGE_KEY = '@deliverypool:pending-rider-registration';

export async function savePendingRegistration(input: RegisterRiderInput): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(input));
}

export async function loadPendingRegistration(): Promise<RegisterRiderInput | null> {
  const raw = await AsyncStorage.getItem(STORAGE_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as RegisterRiderInput;
  } catch {
    return null;
  }
}

export async function clearPendingRegistration(): Promise<void> {
  await AsyncStorage.removeItem(STORAGE_KEY);
}
