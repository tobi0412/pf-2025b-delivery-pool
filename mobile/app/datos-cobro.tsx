import { useEffect } from 'react';
import { useRouter } from 'expo-router';

/** CBU vive en Mi perfil; redirige deep links legacy. */
export default function DatosCobroRedirect() {
  const router = useRouter();
  useEffect(() => {
    router.replace('/mi-perfil');
  }, [router]);
  return null;
}
