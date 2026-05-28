import { useRouter } from 'expo-router';
import ReservarTurnoScreen from '../src/screens/ReservarTurnoScreen';

export default function ReservarTurnoRoute() {
  const router = useRouter();
  return (
    <ReservarTurnoScreen
      onBack={() => router.back()}
      onDone={() => router.replace('/mis-turnos')}
    />
  );
}
