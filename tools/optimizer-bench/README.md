# optimizer-bench

CLI headless para comparar el optimizador **real** del backend contra baselines y barrer **perfiles** de tuning.

## Restricciones

- **Sin Supabase** (ni variables `*SUPABASE*` en el entorno).
- **Sin BD de producción** — solo `docker-compose.demo.yml` (Postgres local en puerto **5433**).

## Requisitos

- Backend demo: `cd api && docker compose -f docker-compose.demo.yml up --build`
- `GEOAPIFY_API_KEY` en el entorno
- Python 3.11+

## Instalación

```bash
cd tools/optimizer-bench
python -m venv .venv
source .venv/bin/activate
pip install -e .
pip install -r ../optimizer-demo/requirements.txt
cp .env.example .env   # API_BASE_URL + GEOAPIFY_API_KEY
```

El CLI lee **`tools/optimizer-bench/.env`** al arrancar (no hace falta `export` si usás ese archivo).

## Uso

```bash
optimizer-bench validate-env

optimizer-bench run ../optimizer-demo/scenarios/caba-small.yaml \
  --profiles profiles/sweep.yaml \
  --out reports/
```

Salida en `reports/<timestamp>-<escenario>/`: `summary.csv`, `anomalies.json`, `events.jsonl`, `runs/<perfil>/<estrategia>.json` (con trace si el backend tiene `APP_PLANNING_BENCH_MODE=true`).

En cada reset del escenario se llama `POST /api/pools/{id}/bench/purge-completed-orders` para borrar pedidos `DELIVERED`/`CANCELLED` huérfanos (requiere bench mode y API reconstruida).

## Simulación realista (v1)

Cada corrida usa `scenario_simulator` + `scenario_sim_run` **sin dormir** entre pedidos (`ready_advance_mode: timestamps`):

| Mecanismo | Qué hace |
|-----------|----------|
| `ready_schedule: gaps` | Huecos **5–15 min sim** entre cada `mark-ready` |
| `simulation_now` en `planning/run` | Único workaround de reloj: el optimizador usa ese instante como “ahora” |
| `PATCH .../simulation-timestamps` | `creationDate` y `estimatedReadyTime` alineados al escenario |
| Movimiento en ruta | `patch_rider_location` + estados de pedido como en operación (workaround de GPS/viaje) |
| `local` / `fifo` | **Un** `POST planning/run` por evento (READY, flush GPS, entrega simulada), igual que la app — no ráfagas de 8 pasadas |
| Baselines Python | Misma secuencia temporal; asignación incremental en cada evento |
| Cierre del escenario | Avance sim + planning por tick hasta `DELIVERED` en todos |

`ready_time_scale` escala **minutos del escenario en timestamps**, no segundos de espera (salvo `ready_advance_mode: sleep` para debug).

**Tiempo wall aproximado (caba-small, 3 perfiles):** ~15–40 min según Geoapify y planning (antes eran horas por `sleep`).

## Estrategias

| ID | Motor |
|----|--------|
| `local` | Backend — optimizador real |
| `fifo` | Backend — cola Java (`FifoPickupDeliveryOptimizer`) |
| `random`, `stalest`, `round_robin`, `nearest`, `fifo_py` | Python en la misma simulación incremental |

## Perfiles

Editá `profiles/*.yaml` y listalos en `profiles/sweep.yaml`. Overrides se envían en cada `POST .../planning/run` (requiere `APP_PLANNING_BENCH_MODE=true` en el backend).

## Visualizar reportes

Los JSON/CSV en `reports/` son difíciles de leer a mano. Usá el visor web:

```bash
pip install -e ".[view]"

optimizer-bench view
# sin argumentos abre el reporte más reciente en tools/optimizer-bench/reports/
# o abrir uno concreto:
optimizer-bench view --report reports/20260527T192409-caba-small
```

Muestra tabla resumen, gráficos de km y asignaciones, anomalías, asignaciones por estrategia y línea de tiempo de eventos.

## Tests

```bash
cd tools/optimizer-bench
pytest tests/
```
