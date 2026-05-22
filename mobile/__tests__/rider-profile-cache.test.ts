import { saveRiderProfile, loadRiderProfile, clearRiderProfile } from '../src/offline/rider-profile-cache';
import type { RepartidorResponse } from '../src/types/repartidor';

describe('rider-profile-cache', () => {
  beforeEach(async () => {
    await clearRiderProfile();
  });

  it('persiste y recupera perfil', async () => {
    const profile: RepartidorResponse = {
      id: 1,
      first_name: 'Juan',
      surname: 'Pérez',
      email: 'juan@test.com',
      phone: '123',
      identification: '12345678',
      type: 'MOTORCYCLE',
      license_plate: 'ABC123',
      available: true,
      active: true,
      pool_id: 1,
      current_cash_amount: 0,
      cash_limit: 5000,
      latitude: null,
      longitude: null,
    };
    await saveRiderProfile(profile);
    const loaded = await loadRiderProfile();
    expect(loaded?.id).toBe(1);
    expect(loaded?.first_name).toBe('Juan');
  });
});
