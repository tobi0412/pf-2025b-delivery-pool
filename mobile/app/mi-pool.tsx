import { useRouter } from 'expo-router';
import MiPoolScreen from '../src/screens/MiPoolScreen';

export default function MiPoolRoute() {
  const router = useRouter();
  return <MiPoolScreen onBack={() => router.back()} />;
}
