import React from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import CompletarIngresoPoolScreen from '../src/screens/CompletarIngresoPoolScreen';

export default function CompletarIngresoRoute() {
  const router = useRouter();
  const { poolId, requestId } = useLocalSearchParams<{ poolId: string; requestId: string }>();
  const pid = Number(poolId);
  const rid = Number(requestId);
  if (!Number.isFinite(pid) || !Number.isFinite(rid)) return null;
  return (
    <CompletarIngresoPoolScreen
      poolId={pid}
      requestId={rid}
      onBack={() => router.back()}
      onDone={() => router.replace('/')}
    />
  );
}
