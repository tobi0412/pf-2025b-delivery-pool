jest.mock('../src/lib/supabaseClient', () => ({
  supabase: {
    auth: {
      signInWithPassword: jest.fn(),
      signUp: jest.fn(),
      signOut: jest.fn(),
      getSession: jest.fn(),
      onAuthStateChange: jest.fn(),
    },
  },
}));

import api from '../src/services/api.service';
import { supabase } from '../src/lib/supabaseClient';
import {
  vincularCuentaRepartidor,
  obtenerRepartidorActual,
  asegurarPerfilYVincular,
  iniciarSesion,
  registrarRepartidor,
  cerrarSesionSupabase,
  onAuthStateChange,
  obtenerSesionActual,
} from '../src/services/auth.service';
import {
  savePendingRegistration,
  loadPendingRegistration,
  clearPendingRegistration,
} from '../src/services/pending-registration';
import { isRiderAccount } from '../src/utils/auth-roles';
import { APP_ROLE_RIDER } from '../src/constants/auth-roles';

jest.mock('../src/services/api.service', () => ({
  __esModule: true,
  default: {
    get: jest.fn(),
    post: jest.fn(),
  },
}));

jest.mock('../src/services/pending-registration');
jest.mock('../src/utils/auth-roles');

const mockApi = api as jest.Mocked<typeof api>;
const mockIsRiderAccount = isRiderAccount as jest.MockedFunction<typeof isRiderAccount>;

const riderProfile = {
  id: 1,
  first_name: 'Ana',
  surname: 'Rider',
  email: 'ana@test.com',
  phone: '111',
  identification: '123',
  type: 'MOTORCYCLE' as const,
  license_plate: 'ABC123',
  active: true,
  latitude: null,
  longitude: null,
};

const session = {
  access_token: 'tok',
  refresh_token: 'ref',
  expires_in: 3600,
  token_type: 'bearer',
  user: { id: 'u1', email: 'ana@test.com', user_metadata: { app_role: APP_ROLE_RIDER } },
};

describe('auth.service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsRiderAccount.mockReturnValue(true);
  });

  it('vincularCuentaRepartidor llama POST /riders/link-account', async () => {
    mockApi.post.mockResolvedValue({ data: undefined });
    await vincularCuentaRepartidor();
    expect(mockApi.post).toHaveBeenCalledWith('/riders/link-account');
  });

  it('obtenerRepartidorActual devuelve data de /riders/me', async () => {
    mockApi.get.mockResolvedValue({ data: riderProfile });
    await expect(obtenerRepartidorActual()).resolves.toEqual(riderProfile);
  });

  it('asegurarPerfilYVincular retorna perfil existente', async () => {
    mockApi.get.mockResolvedValue({ data: riderProfile });
    await expect(asegurarPerfilYVincular()).resolves.toEqual(riderProfile);
    expect(clearPendingRegistration).toHaveBeenCalled();
  });

  it('asegurarPerfilYVincular vincula cuando /me responde 404', async () => {
    mockApi.get
      .mockRejectedValueOnce({ response: { status: 404 } })
      .mockResolvedValueOnce({ data: riderProfile });
    mockApi.post.mockResolvedValue({ data: undefined });
    await expect(asegurarPerfilYVincular()).resolves.toEqual(riderProfile);
    expect(mockApi.post).toHaveBeenCalledWith('/riders/link-account');
  });

  it('asegurarPerfilYVincular crea perfil con pending registration', async () => {
    const pending = {
      first_name: 'Ana',
      surname: 'Rider',
      email: 'ana@test.com',
      phone: '111',
      password: 'secret',
      identification: '123',
      type: 'MOTORCYCLE' as const,
      license_plate: 'ABC123',
      payout_cbu: '1234567890123456789012',
    };
    mockApi.get
      .mockRejectedValueOnce({ response: { status: 404 } })
      .mockRejectedValueOnce({ response: { status: 404 } })
      .mockResolvedValueOnce({ data: riderProfile });
    mockApi.post.mockResolvedValue({ data: undefined });
    await expect(asegurarPerfilYVincular(pending)).resolves.toEqual(riderProfile);
    expect(mockApi.post).toHaveBeenCalledWith('/riders', expect.objectContaining({ email: 'ana@test.com' }));
  });

  it('iniciarSesion autentica y devuelve sesión y repartidor', async () => {
    (supabase!.auth.signInWithPassword as jest.Mock).mockResolvedValue({
      data: { user: session.user, session },
      error: null,
    });
    mockApi.get.mockResolvedValue({ data: riderProfile });
    const result = await iniciarSesion(' ana@test.com ', 'secret');
    expect(supabase!.auth.signInWithPassword).toHaveBeenCalledWith({
      email: 'ana@test.com',
      password: 'secret',
    });
    expect(result.session).toEqual(session);
    expect(result.repartidor).toEqual(riderProfile);
  });

  it('iniciarSesion rechaza cuenta de comercio', async () => {
    mockIsRiderAccount.mockReturnValue(false);
    (supabase!.auth.signInWithPassword as jest.Mock).mockResolvedValue({
      data: { user: { id: 'biz' }, session },
      error: null,
    });
    await expect(iniciarSesion('biz@test.com', 'x')).rejects.toThrow('comercio');
    expect(supabase!.auth.signOut).toHaveBeenCalled();
  });

  it('registrarRepartidor guarda pending si falta confirmación de email', async () => {
    (supabase!.auth.signUp as jest.Mock).mockResolvedValue({
      data: { user: { id: 'u1' }, session: null },
      error: null,
    });
    const input = {
      first_name: 'Ana',
      surname: 'Rider',
      email: 'ana@test.com',
      phone: '111',
      password: 'secret',
      identification: '123',
      type: 'MOTORCYCLE' as const,
      license_plate: 'ABC123',
      payout_cbu: '1234567890123456789012',
    };
    const result = await registrarRepartidor(input);
    expect(result.needsEmailConfirmation).toBe(true);
    expect(savePendingRegistration).toHaveBeenCalledWith(input);
  });

  it('registrarRepartidor traduce email duplicado', async () => {
    (supabase!.auth.signUp as jest.Mock).mockResolvedValue({
      data: { user: null, session: null },
      error: { code: 'user_already_exists', message: 'already registered' },
    });
    await expect(
      registrarRepartidor({
        first_name: 'Ana',
        surname: 'Rider',
        email: 'ana@test.com',
        phone: '111',
        password: 'secret',
        identification: '123',
        type: 'MOTORCYCLE',
        license_plate: 'ABC123',
        payout_cbu: '1234567890123456789012',
      }),
    ).rejects.toThrow('ya está registrado');
  });

  it('cerrarSesionSupabase y obtenerSesionActual usan supabase', async () => {
    (supabase!.auth.signOut as jest.Mock).mockResolvedValue({});
    (supabase!.auth.getSession as jest.Mock).mockResolvedValue({ data: { session } });
    await cerrarSesionSupabase();
    await expect(obtenerSesionActual()).resolves.toEqual(session);
  });

  it('onAuthStateChange registra callback y permite unsubscribe', () => {
    const unsubscribe = jest.fn();
    (supabase!.auth.onAuthStateChange as jest.Mock).mockReturnValue({
      data: { subscription: { unsubscribe } },
    });
    const callback = jest.fn();
    const sub = onAuthStateChange(callback);
    expect(supabase!.auth.onAuthStateChange).toHaveBeenCalled();
    sub.unsubscribe();
    expect(unsubscribe).toHaveBeenCalled();
  });

  it('loadPendingRegistration se usa cuando no hay input', async () => {
    (loadPendingRegistration as jest.Mock).mockResolvedValue(null);
    mockApi.get.mockRejectedValue({ response: { status: 404 } });
    mockApi.post.mockRejectedValue({ response: { status: 404 } });
    await expect(asegurarPerfilYVincular()).rejects.toThrow('No se encontró tu perfil');
  });
});
