import { useRouter } from 'expo-router';
import MyShiftsScreen from '../src/screens/MyShiftsScreen';

export default function MyShiftsRoute() {
  const router = useRouter();
  return <MyShiftsScreen onBack={() => router.back()} />;
}
