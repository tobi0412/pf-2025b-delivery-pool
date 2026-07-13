import { useRouter } from 'expo-router';
import MyLiquidationsScreen from '../src/screens/MyLiquidationsScreen';

export default function LiquidationsRoute() {
  const router = useRouter();
  return <MyLiquidationsScreen onBack={() => router.back()} />;
}
