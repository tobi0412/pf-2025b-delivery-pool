# Autenticación y roles

Modelo de identidad y permisos. Complementa `SPEC.md` y migración Supabase Auth.

---

## 1. Roles

| Rol | Alcance |
|-----|---------|
| **Admin de pool** | Único rol administrativo de producto. Gestiona un pool: comercios, motos, slots, tarifas, liquidaciones, incidencias, invitaciones. |
| **Comercio** | Crea pedidos, ve su local, liquidación de su pool. **No** asigna riders. |
| **Rider (moto)** | Check-in, ejecuta pedidos asignados, incidencias, disponibilidad. |

**No hay** “admin global” de plataforma en el MVP académico (salvo soporte técnico por BD).

Regla existente: **un usuario no puede ser admin de dos pools** a la vez (`PoolService.joinPool`).

---

## 2. Alta al pool

| Actor | Mecanismo |
|-------|-----------|
| Comercio | Invitación + `POST /api/businesses/me/join-pool` |
| Rider / moto | Invitación + flujo equivalente (misma tabla `pool_invitations` o token por rol) |

Solo el **admin de pool** genera invitaciones y aprueba altas/bajas (`gobierno-pool.md`).

---

## 3. Onboarding rider (mobile)

**Estado actual (legacy):** IDs hardcodeados, `linkAccountByEmail` — **reemplazar**.

**Objetivo:**

1. Registro / login Supabase Auth en mobile.
2. Vincular JWT a `Rider` (`auth_user_id`) por email o código de invitación.
3. Tras join-pool: elegir **slots** + aceptar términos (`honorario.md` §5.12).
4. Sesión persistente; `available` y ubicación vía API backend.

---

## 4. Backend como único escritor

- Clientes **no** escriben pedidos ni estados en Supabase directamente.
- JWT en `Authorization` → Spring Security → `OrderService` / `PoolService`.

---

## 5. RLS (Supabase)

- Lectura vía Realtime según `pool_id` / `business_id` / `rider_id` del usuario.
- Políticas alineadas a roles de §1 (detalle en `realtime.md`).

---

## 6. Referencias

- `gobierno-pool.md` — quién invita y expulsa.
- `realtime.md` — suscripciones.
- `pool-operativa.md` — permisos de asignación.
