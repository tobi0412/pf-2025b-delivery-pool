import { useRouter } from 'expo-router';
import MiPerfilScreen from '../src/screens/MiPerfilScreen';

export default function MiPerfilRoute() {
  const router = useRouter();
  return <MiPerfilScreen onBack={() => router.back()} />;
}
