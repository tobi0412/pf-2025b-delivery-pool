import Constants from 'expo-constants';
import { getGeoapifyApiKey } from '../src/config/geoapify.config';

describe('geoapify.config', () => {
  it('getGeoapifyApiKey prioriza extra de expo', () => {
    (Constants as { expoConfig: { extra: { geoapifyApiKey: string } } }).expoConfig = {
      extra: { geoapifyApiKey: 'from-extra' },
    };
    expect(getGeoapifyApiKey()).toBe('from-extra');
  });
});
