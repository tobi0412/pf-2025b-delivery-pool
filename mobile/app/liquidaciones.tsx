import { useRouter } from 'expo-router';
import MisLiquidacionesScreen from '../src/screens/MisLiquidacionesScreen';

export default function LiquidacionesRoute() {
  const router = useRouter();
  return <MisLiquidacionesScreen onBack={() => router.back()} />;
}
