import { useRouter } from 'expo-router';
import ReserveShiftScreen from '../src/screens/ReserveShiftScreen';

export default function ReserveShiftRoute() {
  const router = useRouter();
  return (
    <ReserveShiftScreen
      onBack={() => router.back()}
      onDone={() => router.replace('/my-shifts')}
    />
  );
}
