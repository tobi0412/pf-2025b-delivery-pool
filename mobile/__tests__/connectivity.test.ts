import NetInfo from '@react-native-community/netinfo';
import {
  fetchConnectivity,
  mapNetInfoToConnectivity,
  subscribeConnectivity,
} from '../src/offline/connectivity';

describe('connectivity', () => {
  it('mapNetInfoToConnectivity detecta offline', () => {
    expect(mapNetInfoToConnectivity({ isConnected: false, isInternetReachable: true } as never)).toBe(
      'offline',
    );
    expect(mapNetInfoToConnectivity({ isConnected: true, isInternetReachable: false } as never)).toBe(
      'offline',
    );
    expect(mapNetInfoToConnectivity({ isConnected: true, isInternetReachable: true } as never)).toBe(
      'online',
    );
  });

  it('fetchConnectivity consulta NetInfo', async () => {
    (NetInfo.fetch as jest.Mock).mockResolvedValue({ isConnected: true, isInternetReachable: true });
    await expect(fetchConnectivity()).resolves.toBe('online');
  });

  it('subscribeConnectivity registra listener', () => {
    const onChange = jest.fn();
    const unsub = subscribeConnectivity(onChange);
    expect(NetInfo.addEventListener).toHaveBeenCalled();
    unsub();
  });
});
