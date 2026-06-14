import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  savePendingRegistration,
  loadPendingRegistration,
  clearPendingRegistration,
} from '../src/services/pending-registration';

const input = {
  first_name: 'Ana',
  surname: 'Rider',
  email: 'ana@test.com',
  phone: '111',
  password: 'secret123',
  identification: '123',
  type: 'MOTORCYCLE' as const,
  license_plate: 'ABC123',
  payout_cbu: '1234567890123456789012',
};

describe('pending-registration', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  it('guarda y carga registro pendiente', async () => {
    await savePendingRegistration(input);
    await expect(loadPendingRegistration()).resolves.toEqual(input);
  });

  it('clearPendingRegistration elimina datos', async () => {
    await savePendingRegistration(input);
    await clearPendingRegistration();
    await expect(loadPendingRegistration()).resolves.toBeNull();
  });

  it('loadPendingRegistration retorna null con JSON inválido', async () => {
    await AsyncStorage.setItem('@deliverypool:pending-rider-registration', '{bad');
    await expect(loadPendingRegistration()).resolves.toBeNull();
  });
});
