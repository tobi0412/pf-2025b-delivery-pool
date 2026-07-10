# Seed demo DeliveryPool

Carga usuarios Auth + datos de dominio realistas en Supabase (aditivo / idempotente).

## Requisitos

Variables en `.env` de la raíz:

- `SPRING_DATASOURCE_URL`
- `SPRING_DATASOURCE_USERNAME`
- `SPRING_DATASOURCE_PASSWORD`

## Uso

```bash
cd scripts/seed-demo
npm install
node seed.mjs
```

## Credenciales

Password de todos: `juancruz`

| Rol | Email |
|-----|-------|
| Admin | `jboullosagutierrez+51@itba.edu.ar` |
| Comercios | `+10` … `+17` |
| Riders | `+110` … `+119` |

Pools: **Pool Palermo–Belgrano** (5 comercios, 6 riders) y **Pool Colegiales–Chacarita** (3 comercios, 4 riders).
