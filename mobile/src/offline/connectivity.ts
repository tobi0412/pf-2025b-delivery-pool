import NetInfo, { type NetInfoState } from '@react-native-community/netinfo';
import type { ConnectivityMode } from './types';

export function mapNetInfoToConnectivity(state: NetInfoState): ConnectivityMode {
  if (!state.isConnected || state.isInternetReachable === false) {
    return 'offline';
  }
  return 'online';
}

export function subscribeConnectivity(
  onChange: (mode: ConnectivityMode) => void
): () => void {
  const sub = NetInfo.addEventListener((state) => {
    onChange(mapNetInfoToConnectivity(state));
  });
  void NetInfo.fetch().then((state) => onChange(mapNetInfoToConnectivity(state)));
  return () => sub();
}

export async function fetchConnectivity(): Promise<ConnectivityMode> {
  const state = await NetInfo.fetch();
  return mapNetInfoToConnectivity(state);
}
