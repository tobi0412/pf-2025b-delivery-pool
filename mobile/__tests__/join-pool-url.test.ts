import * as Linking from 'expo-linking';
import { parseJoinPoolUrl, joinPoolRoute } from '../src/utils/join-pool-url';

jest.mock('expo-linking', () => ({
  parse: jest.fn(),
}));

describe('join-pool-url', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('parseJoinPoolUrl extrae poolId y token de URL', () => {
    (Linking.parse as jest.Mock).mockReturnValue({
      queryParams: { token: 'abc123', poolId: '5' },
    });
    expect(parseJoinPoolUrl('deliverypool://join-pool?poolId=5&token=abc123')).toEqual({
      poolId: '5',
      token: 'abc123',
    });
  });

  it('parseJoinPoolUrl acepta pool_id y token solo', () => {
    (Linking.parse as jest.Mock).mockReturnValue({
      queryParams: { token: 'xyz', pool_id: 9 },
    });
    expect(parseJoinPoolUrl('https://app/join?pool_id=9&token=xyz')).toEqual({
      poolId: '9',
      token: 'xyz',
    });

    (Linking.parse as jest.Mock).mockReturnValue({ queryParams: { token: 'solo-token-largo' } });
    expect(parseJoinPoolUrl('https://app/join?token=solo-token-largo')).toEqual({
      token: 'solo-token-largo',
    });
  });

  it('parseJoinPoolUrl acepta token crudo', () => {
    (Linking.parse as jest.Mock).mockReturnValue({ queryParams: {} });
    expect(parseJoinPoolUrl('abcdefghijkl')).toEqual({ token: 'abcdefghijkl' });
  });

  it('parseJoinPoolUrl retorna null para entrada vacía o inválida', () => {
    expect(parseJoinPoolUrl('')).toBeNull();
    expect(parseJoinPoolUrl('   ')).toBeNull();
    (Linking.parse as jest.Mock).mockReturnValue({ queryParams: {} });
    expect(parseJoinPoolUrl('not-a-token')).toBeNull();
  });

  it('joinPoolRoute construye ruta expo-router', () => {
    expect(joinPoolRoute({ poolId: '3', token: 'tok en' })).toBe(
      '/join-pool?poolId=3&token=tok%20en',
    );
    expect(joinPoolRoute({ token: 'abc' })).toBe('/join-pool?token=abc');
  });
});
