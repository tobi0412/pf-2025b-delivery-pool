import { useRouter } from 'expo-router';
import MyPoolScreen from '../src/screens/MyPoolScreen';

export default function MyPoolRoute() {
  const router = useRouter();
  return <MyPoolScreen onBack={() => router.back()} />;
}
