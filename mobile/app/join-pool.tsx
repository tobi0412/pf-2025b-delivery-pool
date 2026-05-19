import { useLocalSearchParams, useRouter } from 'expo-router';
import JoinPoolScreen from '../src/screens/JoinPoolScreen';

export default function JoinPoolRoute() {
  const router = useRouter();
  const params = useLocalSearchParams<{ poolId?: string; token?: string }>();
  const poolId = Number(params.poolId);
  const token = typeof params.token === 'string' ? params.token : '';

  if (!poolId || !token) {
    return null;
  }

  return (
    <JoinPoolScreen
      poolId={poolId}
      invitationToken={token}
      onDone={() => router.replace('/')}
      onBack={() => router.back()}
    />
  );
}
