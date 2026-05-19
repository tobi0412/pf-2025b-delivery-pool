import { useRouter } from 'expo-router';
import MisTurnosScreen from '../src/screens/MisTurnosScreen';

export default function MisTurnosRoute() {
  const router = useRouter();
  return <MisTurnosScreen onBack={() => router.back()} />;
}
