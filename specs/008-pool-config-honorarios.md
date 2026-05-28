# Spec 008 — Configuración de honorarios en Pool

**Estado:** pendiente  
**Docs:** [`honorario.md`](../documentacion/honorario.md), [`gobierno-pool.md`](../documentacion/gobierno-pool.md), [`dinero-liquidacion.md`](../documentacion/dinero-liquidacion.md)

## Objetivo

Persistir **tarifa horaria única** (todos los vehículos) y **α** (reparto igual/dinámico). Sin cálculo aún: solo configuración editable por admin pool.

## Prerrequisitos

- Spec 004 (slots para futuro cómputo de horas).

## Entregables

### Backend

- [ ] Campos en `Pool`: `hourly_rate` (BigDecimal ARS/h), `cost_equal_share_ratio` (α, default 0.5).
- [ ] `PATCH /api/pools/{id}` — admin pool actualiza tarifa y α (efecto **próximo** período; no retroactivo).
- [ ] Validaciones: α ∈ [0,1], hourly_rate ≥ 0.
- [ ] DTOs expuestos en `GET /api/pools/{id}`.

### Web

- [ ] Formulario admin pool: tarifa $/h y slider α 50/50.

## Criterios de aceptación

1. Admin cambia tarifa → persiste → visible en API.
2. Resto del sistema (assign, pedidos) sin regresiones.
3. Migración JPA aplicada en docker compose up.

## Verificación

```bash
cd api && mvn -q test
```

## Fuera de alcance

- `HonorarioService` (009).
- Fee plataforma (no aplica).

## Commit sugerido

```text
feat(spec-008): hourly_rate y alpha en Pool
```
