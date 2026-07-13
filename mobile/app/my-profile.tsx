import { useRouter } from 'expo-router';
import MyProfileScreen from '../src/screens/MyProfileScreen';

export default function MyProfileRoute() {
  const router = useRouter();
  return <MyProfileScreen onBack={() => router.back()} />;
}
