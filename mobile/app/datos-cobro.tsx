import { useEffect } from 'react';
import { useRouter } from 'expo-router';

/** CBU vive en Mi pool; redirige deep links legacy. */
export default function DatosCobroRedirect() {
  const router = useRouter();
  useEffect(() => {
    router.replace('/mi-pool');
  }, [router]);
  return null;
}
