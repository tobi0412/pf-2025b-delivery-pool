# Gobierno del pool

Quién decide altas, bajas y parámetros económicos. Solo **admin de pool**.

---

## 1. Admin de pool

- Crea invitaciones (`POST /api/pools/{id}/invitations`).
- Aprueba o ejecuta **alta/baja de comercios** en el pool.
- **Expulsa** motos por faltas (escalamiento `honorario.md` §5.11 / §6).
- Define y edita:
  - `PoolShiftSlot` (grilla, cupos)
  - `hourly_rate` (misma para todos los vehículos)
  - `pool_cost_equal_share_ratio` (α)
- Cierra **liquidaciones** del pool.

---

## 2. Comercios

| Acción | Quién |
|--------|-------|
| Unirse | Invitación + join |
| Salir del pool | Solicitud o decisión admin |
| Crear pedidos | Comercio (auto-assign después) |
| Asignar rider manual | **Nadie** |

### Un solo comercio en el pool

**Válido** operativamente (α igualitario = 100 % del tramo fijo a ese local; dinámico según sus propios \(n_b\)).

---

## 3. Motos / riders

| Acción | Quién |
|--------|-------|
| Unirse | Invitación + elegir slots |
| Cambiar slots | Rider con antelación; admin puede override |
| Baja por faltas | Admin |
| `cash_settlement_blocked` | Sistema (efectivo) + admin puede levantar |

---

## 4. Cambios de tarifa y α

- Solo **admin de pool**.
- Efecto: **próximo período de liquidación** (no retroactivo sobre snapshot cerrado).
- Comunicar en UI al guardar.

---

## 5. Referencias

- `auth-roles.md`
- `honorario.md` §4, §5
- `dinero-liquidacion.md`
