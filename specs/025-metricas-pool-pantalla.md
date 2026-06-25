# Spec 025 — Métricas pool (comercio + admin)

## Endpoints

### Comercio

```
GET /api/pools/{poolId}/metrics/business
  ?business_id={required}
  &period=7d|30d|liquidation
  &liquidation_id={optional}
  &part=summary|charts|financial|cash|trust
```

Respuesta (`BusinessMetricsResponseDTO`):

| Campo | Part | Descripción |
|-------|------|-------------|
| `operational` | summary, charts | KPIs operativos, series y histogramas |
| `financial` | financial | Costo del período, costo/entrega, equidad |
| `cash` | cash | Cobrado, rendido, saldo, pendientes |
| `trust` | trust | Motos en turno, cobertura pico, tendencia tiempos |

Sin bloque `pool` en contrato comercio.

### Admin

```
GET /api/pools/{poolId}/metrics/admin
  ?period=7d|30d|liquidation
  &liquidation_id={optional}
  &part=operations|capacity|quality|equity|financial|governance
```

Auth: admin del pool (`PoolAuthorization.isPoolAdmin`).

| Part | Contenido |
|------|-----------|
| `operations` | Entregas/cancelaciones pool, backlog READY, p50/p95, demanda/hora |
| `capacity` | Turnos, no-shows, flota activa/bloqueada |
| `quality` | Tabla calidad por comercio |
| `equity` | Uso vs costo por comercio, concentración |
| `financial` | Honorarios, penalizaciones, efectivo, compensación pendiente |
| `governance` | Join requests, cupos, expulsiones, radio operativo |

### Legacy (deprecado)

```
GET /api/pools/{poolId}/metrics?business_id=&part=summary|charts|pool
```

## Frontend `/metricas`

| Rol | UI | Carga |
|-----|-----|-------|
| Comercio | Scroll: Operación → Costo → Efectivo → Resumen servicio | summary → charts + financial + cash + trust |
| Admin | Tabs: Operación \| Capacidad \| Socios \| Dinero \| Gobierno + selector pool | operations → resto en paralelo |

Comercio: secciones costo/efectivo colapsables en mobile. Admin: ítem Métricas en nav.
