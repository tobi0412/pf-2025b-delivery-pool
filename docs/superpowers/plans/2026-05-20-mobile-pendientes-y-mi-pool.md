# Mobile pendientes + Mi pool — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement full mobile rider backlog (phases A–E) plus Mi pool hub screen, hybrid availability, and supporting API for rider compliance events.

**Architecture:** Backend owns `available` on check-in/out; mobile exposes Mi pool hub and PATCH availability for pause; Pedidos remains operational home; Supabase realtime extended for shift bookings.

**Tech Stack:** Expo Router, React Native, Spring Boot API, Supabase Realtime, Expo Notifications.

**Design spec:** `docs/superpowers/specs/2026-05-20-mobile-pendientes-y-mi-pool-design.md`

---

## File map

| File | Responsibility |
|------|----------------|
| `api/.../RiderShiftBookingService.java` | Set `available` on check-in/out |
| `api/.../RiderController.java` | `GET /riders/me/compliance-events` (new) |
| `api/.../RiderComplianceService.java` | List events for authenticated rider |
| `mobile/src/services/repartidor.service.ts` | `patchAvailability`, `getPool`, `getComplianceEvents` |
| `mobile/src/services/pool.service.ts` | **Create** — pool + terms + payout |
| `mobile/src/services/api.service.ts` | `obtenerPendientesPool` |
| `mobile/src/screens/MiPoolScreen.tsx` | **Create** — hub |
| `mobile/app/mi-pool.tsx` | **Create** — route |
| `mobile/app/datos-cobro.tsx` | Deprecate route or redirect to mi-pool |
| `mobile/src/screens/PedidosScreen.tsx` | Nav, banner, PENDING, incident modal |
| `mobile/src/screens/MisTurnosScreen.tsx` | Badges, geofence gate, refresh auth |
| `mobile/src/contexts/AuthContext.tsx` | Push on session restore |
| `mobile/src/services/supabase-realtime.service.ts` | `rider_shift_bookings` channel |
| `mobile/src/services/auth.service.ts` | `pool_id: null` on create |
| `mobile/src/utils/geofence.ts` | **Create** — haversine check |

---

## Phase A — Operativa mínima

### Task A1: Backend — available on check-in/out

**Files:**
- Modify: `api/src/main/java/ar/edu/itba/backend/service/RiderShiftBookingService.java`
- Test: `api/src/test/java/ar/edu/itba/backend/integration/ShiftCheckInPlanningIntegrationTest.java`

- [ ] **Step 1: Extend integration test**

Add assertion after `checkIn`: rider `available == true`.

```java
RiderDTO riderAfter = riderService.getById(riderId); // or via DAO
assertTrue(riderAfter.available());
```

- [ ] **Step 2: Run test — expect fail**

Run: `cd api && mvn -q test -Dtest=ShiftCheckInPlanningIntegrationTest`

- [ ] **Step 3: Implement in checkIn**

After `booking.setCheckedInAt(now)`:

```java
Rider rider = booking.getRider();
rider.setAvailable(true);
riderDao.merge(rider);
```

Inject `RiderJpaDao` if not present.

- [ ] **Step 4: Implement in checkOut**

After setting `COMPLETED`:

```java
Rider rider = booking.getRider();
rider.setAvailable(false);
riderDao.merge(rider);
```

- [ ] **Step 5: Run test — PASS**

- [ ] **Step 6: Commit** (if user requests)

---

### Task A2: Mobile — repartidor + pool services

**Files:**
- Create: `mobile/src/services/pool.service.ts`
- Modify: `mobile/src/services/repartidor.service.ts`

- [ ] **Step 1: Add patchAvailability**

```typescript
patchAvailability: async (id: number, available: boolean): Promise<void> => {
  await api.patch(`/riders/${id}/availability`, { available });
},
```

- [ ] **Step 2: Create pool.service.ts**

```typescript
export type PoolInfo = {
  id: number;
  name: string;
  hourly_rate: number | null;
  operation_radius_meters: number | null;
  center_latitude: number | null;
  center_longitude: number | null;
};

export const poolApi = {
  get: async (poolId: number) => {
    const { data } = await api.get<PoolInfo>(`/pools/${poolId}`);
    return data;
  },
  terms: async (poolId: number) => {
    const { data } = await api.get<{ terms_version: string; terms_text: string | null }>(
      `/pools/${poolId}/terms`,
    );
    return data;
  },
  payoutInfo: async (poolId: number) => { /* same as datos-cobro */ },
};
```

- [ ] **Step 3: `npx tsc --noEmit` in mobile**

---

### Task A3: MiPoolScreen + route

**Files:**
- Create: `mobile/src/screens/MiPoolScreen.tsx`
- Create: `mobile/app/mi-pool.tsx`
- Modify: `mobile/src/screens/PedidosScreen.tsx` (nav only in A3)

- [ ] **Step 1: MiPoolScreen skeleton**

Sections: header + back, pool name, hourly rate, Switch availability, payout form (copy from `datos-cobro.tsx`), terms button → Modal.

Use `useAuth()`, load `poolApi.get(poolId)` on mount.

- [ ] **Step 2: Route**

```tsx
// app/mi-pool.tsx
import MiPoolScreen from '../src/screens/MiPoolScreen';
export default function MiPoolRoute() {
  const router = useRouter();
  return <MiPoolScreen onBack={() => router.back()} />;
}
```

- [ ] **Step 3: PedidosScreen — replace CBU button**

In `turnosRow`: remove datos-cobro button; add:

```tsx
onPress={() => router.push('/mi-pool')}
```

Label: "Mi pool".

- [ ] **Step 4: datos-cobro redirect (optional)**

`datos-cobro.tsx` → `router.replace('/mi-pool')` on mount for deep links.

---

### Task A4: Banner cash_settlement_blocked on Pedidos

**Files:**
- Modify: `mobile/src/screens/PedidosScreen.tsx`

- [ ] **Step 1: Add banner below header when `repartidor.cash_settlement_blocked`**

Touchable → `router.push('/mi-pool')`. Style similar to `poolBanner` but error tone.

---

### Task A5: Mis turnos refresh profile

**Files:**
- Modify: `mobile/src/screens/MisTurnosScreen.tsx`
- Modify: `mobile/src/contexts/AuthContext.tsx` — export `recargarRepartidor` already via useAuth

- [ ] **Step 1: Import useAuth, call `recargarRepartidor()` after check-in/out success**

---

## Phase B — UX rider

### Task B1: PENDING read-only

**Files:**
- Modify: `mobile/src/services/api.service.ts`
- Modify: `mobile/src/screens/PedidosScreen.tsx`

- [ ] **Step 1: API helper**

```typescript
obtenerPendientesPool: async (): Promise<PedidoResponse[]> => {
  const { data } = await api.get<PedidoResponse[]>('/orders/pending');
  return data;
},
```

- [ ] **Step 2: State `pendientes`, load in `cargarPedidos` when `enPool`**

- [ ] **Step 3: Render subsection above FlatList activos — cards read-only, no actions**

---

### Task B2: Incident modal with notes

**Files:**
- Modify: `mobile/src/screens/PedidosScreen.tsx`

- [ ] **Step 1: State `incidentModal`, `incidentCode`, `incidentNotes`**

- [ ] **Step 2: Modal UI — Picker/Buttons for codes + TextInput multiline**

- [ ] **Step 3: Submit `pedidosApi.reportarIncidencia(id, code, notes)`**

---

### Task B3: Shift status badges

**Files:**
- Modify: `mobile/src/screens/MisTurnosScreen.tsx`

- [ ] **Step 1: Render `status`, `late_cancel`, hide check-in if `NO_SHOW`**

---

## Phase C — Realtime + push

### Task C1: Realtime shift bookings

**Files:**
- Modify: `mobile/src/services/supabase-realtime.service.ts`
- Modify: `mobile/src/contexts/DeliverySyncContext.tsx`

- [ ] **Step 1: Add optional `onShiftBookingsChange` to subscribe options**

Channel filter: `rider_shift_bookings` with `rider_id=eq.{riderId}`.

- [ ] **Step 2: MisTurnosScreen registerListener on mount**

---

### Task C2: Push token on session restore

**Files:**
- Modify: `mobile/src/contexts/AuthContext.tsx`

- [ ] **Step 1: After successful `cargarRepartidorSesion`, call `registerRiderPushToken().catch(console.warn)`**

---

## Phase D — Geofence, compliance, onboarding

### Task D1: Geofence util + check-in gate

**Files:**
- Create: `mobile/src/utils/geofence.ts`
- Modify: `mobile/src/screens/MisTurnosScreen.tsx`

- [ ] **Step 1: haversine + `isWithinPoolRadius(lat, lng, center, radiusMeters)`**

- [ ] **Step 2: Before checkIn, `locationService.getCurrentLocation()` + `poolApi.get` or `fetch public geo`**

- [ ] **Step 3: Block with Alert if outside radius**

---

### Task D2: Backend rider compliance events

**Files:**
- Modify: `api/src/main/java/ar/edu/itba/backend/service/RiderComplianceService.java`
- Modify: `api/src/main/java/ar/edu/itba/backend/controller/RiderController.java`
- Test: new or extend `RiderComplianceIntegrationTest`

- [ ] **Step 1: `listForRider(String authUserId, int limit)`**

- [ ] **Step 2: `GET /api/riders/me/compliance-events`**

- [ ] **Step 3: Integration test rider sees own events only**

---

### Task D3: Mi pool — Avisos section

**Files:**
- Modify: `mobile/src/services/repartidor.service.ts`
- Modify: `mobile/src/screens/MiPoolScreen.tsx`

- [ ] **Step 1: `getMyComplianceEvents()`**

- [ ] **Step 2: FlatList of events in Mi pool**

---

### Task D4: Remove DEFAULT_POOL_ID

**Files:**
- Modify: `mobile/src/services/auth.service.ts`
- Modify: `mobile/.env.example` — comment that DEFAULT_POOL_ID is deprecated

- [ ] **Step 1: `crearPerfilRepartidor` omit `pool_id` or `pool_id: null`**

- [ ] **Step 2: Pedidos empty state for rider without pool unchanged**

---

## Phase E — Opcionales

### Task E1: Delivered orders history (collapsible)

**Files:**
- Modify: `mobile/src/services/api.service.ts`
- Modify: `mobile/src/screens/PedidosScreen.tsx`

- [ ] **Step 1: `obtenerHistorial` filter DELIVERED last 7 days**

- [ ] **Step 2: Collapsible section at bottom**

---

### Task E2: Edit profile minimal

**Files:**
- Create: `mobile/src/screens/EditarPerfilScreen.tsx` or section in Mi pool

- [ ] **Step 1: Form phone + license_plate → PUT `/riders/{id}`**

---

### Task E3: Push SHIFT deep link highlight

**Files:**
- Modify: `mobile/app/mis-turnos.tsx` + `MisTurnosScreen` accept `bookingId` param

- [ ] **Step 1: Query param from push navigation**

---

## Plan self-review

| Spec section | Task |
|--------------|------|
| A disponibilidad | A1, A2, A5 |
| A Mi pool + cobro | A3 |
| A banner blocked | A4 |
| B PENDING | B1 |
| B incidencias notas | B2 |
| B turno estados | B3 |
| C realtime turnos | C1 |
| C push restore | C2 |
| D geocerca | D1 |
| D compliance | D2, D3 |
| D DEFAULT_POOL | D4 |
| E opcionales | E1–E3 |

No TBD placeholders in task steps. Geofence backend validation explicitly deferred (mobile-only MVP).

---

## Execution handoff

Plan saved to `docs/superpowers/plans/2026-05-20-mobile-pendientes-y-mi-pool.md`.

**Opciones de ejecución:**

1. **Subagent-Driven** — un subagent por fase (A→E), revisión entre fases.
2. **Inline** — implementar en esta sesión fase por fase con checkpoints.

¿Con cuál seguimos?
