import React from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import PoolDiscoveryDetailScreen from '../../src/screens/PoolDiscoveryDetailScreen';

export default function ExplorePoolDetailRoute() {
  const router = useRouter();
  const { poolId } = useLocalSearchParams<{ poolId: string }>();
  const id = Number(poolId);
  if (!Number.isFinite(id)) {
    return null;
  }
  return (
    <PoolDiscoveryDetailScreen
      poolId={id}
      onBack={() => router.back()}
      onSubmitted={() => router.replace('/explorar-pools')}
    />
  );
}
