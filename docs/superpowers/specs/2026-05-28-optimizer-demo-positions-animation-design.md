# Diseño: simulación unificada + posiciones + GIF (optimizer-demo)

**Fecha:** 2026-05-28  
**Estado:** Aprobado en brainstorming  
**Alcance:** `tools/optimizer-demo` (fase 1). Bench adopta el mismo formato en fase 2.

## Problema

1. **Dos modelos de tiempo:** la corrida real usa `scenario_simulator` + `scenario_sim_run` (bench y demo local/fifo), pero el GIF usa `delivery_timeline.py`, que **reconstruye** movimiento desde snapshot + asignaciones finales. La animación no refleja planning por evento, huecos READY, colas de viaje ni estados intermedios.

2. **`random` fuera de la sim:** `compute_random_from_snapshot` asigna al instante sin `SimWorld`, rompiendo comparabilidad con local/fifo.

3. **Streamlit acoplado:** la demo depende de UI para ejecutar el pipeline; no hay artefactos en disco listos para un script de GIF ni para depuración offline.

4. **Bench ya simula bien** pero no persiste posiciones periódicas; la fase 2 reutilizará el mismo formato.

## Objetivo

Un **único flujo de simulación** (el de bench) que, por cada estrategia:

- Ejecuta la corrida realista vía REST o baseline Python incremental.
- Escribe **`meta.json` + `frames.jsonl`** con posiciones y estado cada `position_sample_interval_sim_min` (default **0.25** min sim).
- Escribe **`result.json`** con métricas y asignaciones.
- Permite generar un GIF con un **script Python aparte** que solo lee la carpeta de posiciones.

La demo pasa a ser **CLI headless** (sin Streamlit).

## Decisiones cerradas

| Tema | Decisión |
|------|----------|
| Prioridad | Demo primero; bench en fase 2 con mismo layout de carpetas |
| Muestreo | Intervalo fijo en YAML (`position_sample_interval_sim_min`, default `0.25`) |
| Contenido por frame | Repartidores + pedidos + metadatos de escena + eventos del intervalo |
| Random | `run_simulated_baseline(..., strategy="random")` |
| Formato | Carpeta por estrategia: `meta.json` + `frames.jsonl` |
| Salida demo | `runs/<timestamp>-<escenario>/{local,fifo,random}/` |
| GIF | Script CLI: `python -m viz_gif <dir-estrategia> -o out.gif` |
| Streamlit | Eliminado de optimizer-demo |
| Enfoque técnico | **Recorder dentro de `SimWorld`** (enfoque 1) |

## Arquitectura

```mermaid
flowchart TB
  subgraph cli [optimizer-demo CLI]
    Run[run scenario]
  end
  subgraph sim [Simulación compartida]
    Seed[scenario_seed]
    SimRun[scenario_sim_run]
    SimWorld[scenario_simulator.SimWorld]
    Rec[position_recorder]
  end
  subgraph artifacts [runs/timestamp-scenario/]
    Local[local/meta.json + frames.jsonl + result.json]
    Fifo[fifo/...]
    Random[random/...]
  end
  subgraph viz [Offline]
    Gif[viz_gif CLI]
  end
  Run --> Seed --> SimRun --> SimWorld
  SimWorld --> Rec
  SimRun --> Local
  SimRun --> Fifo
  SimRun --> Random
  Local --> Gif
  Fifo --> Gif
  Random --> Gif
```

### Secuencia por corrida completa

1. `seed_scenario` → snapshot inicial.
2. Por estrategia (`local`, `fifo`, `random`):
   - `reset_from_snapshot`
   - Abrir `PositionRecorder` en `runs/.../<strategy>/`
   - `run_simulated_backend` o `run_simulated_baseline`
   - Cerrar recorder → `meta.json` final
   - Escribir `result.json`
3. Escribir `manifest.json` y `summary.json` en la raíz de la corrida.

## Componentes

### `ScenarioDef` (YAML)

Nuevo campo:

```yaml
position_sample_interval_sim_min: 0.25
```

Default en código: `0.25`. Debe ser > 0 y múltiplo razonable del paso interno de física (`_tick` usa 0.25 min).

### `position_recorder.py` (nuevo)

Responsabilidades:

- Crear directorio de estrategia.
- Append de líneas JSON en `frames.jsonl`.
- Acumular `events` entre frames; vaciar al escribir frame.
- Al cerrar: escribir `meta.json` con conteo de frames, `sim_span_min`, bounds, parámetros del escenario, `schema_version: 1`.

API orientativa:

```python
class PositionRecorder:
    def __init__(self, out_dir: Path, *, strategy: str, scenario: ScenarioDef, snapshot: ScenarioSnapshot, clock): ...
    def attach(self, world: SimWorld) -> None: ...
    def note_event(self, kind: str, **fields) -> None: ...
    def close(self, world: SimWorld) -> None: ...
```

`attach` registra el recorder en `SimWorld` (atributo opcional `_recorder`).

### `SimWorld` (`scenario_simulator.py`)

- Tras cada `_tick(delta_min)` (o al cruzar umbral de `position_sample_interval_sim_min`), si hay recorder: llamar `recorder.capture(world, clock)`.
- `capture` serializa riders (posición, `active_load`, fase de viaje activo), orders (status, coords, asignación, `visible` según `ready_at_sim_min`), y `events` del intervalo.
- Sin recorder: sin overhead relevante.

`visible` en pedidos: `false` hasta que `ready_at_sim_min <= sim_min` del frame (o status distinto de pre-READY).

### `scenario_sim_run.py`

- Parámetro opcional `positions_dir: Path | None`.
- Si está definido, instancia `PositionRecorder` por corrida y lo cierra al final.
- `note_event` en puntos existentes: `order_ready`, `planning`, `planning_drain`, `baseline_assign`, transiciones de estado relevantes.

### `pipeline.py` → invocado por CLI

- Reemplazar `compute_random_from_snapshot` por `run_simulated_baseline(..., "random")`.
- Aceptar `out_dir: Path` y escribir las tres estrategias bajo subcarpetas.
- Devolver código de salida según errores en alguna estrategia.

### CLI `optimizer-demo` (nuevo, `click`)

Comandos mínimos fase 1:

```bash
optimizer-demo run scenarios/caba-small.yaml --out runs/
optimizer-demo validate-env   # API + GEOAPIFY, opcional
```

Salida ejemplo:

```
runs/20260528T143022-caba-small/
  manifest.json
  summary.json
  local/meta.json
  local/frames.jsonl
  local/result.json
  fifo/...
  random/...
```

`summary.json`: filas por estrategia (assign_count, km, wall_sec, sim_span, error) — análogo a bench sin perfiles.

### `viz_gif.py` (refactor)

Nuevo entrypoint CLI:

```bash
python -m viz_gif runs/.../local/ -o runs/.../local/delivery.gif --fps 10 --watch-sec 60
```

Comportamiento:

- Lee `meta.json` + stream `frames.jsonl`.
- Interpola linealmente lat/lon entre frames consecutivos para densificar a `fps × watch_sec` frames de salida.
- Dibuja mapa Geoapify (como hoy), riders, pedidos visibles, leyenda de estrategia desde `meta.strategy`.
- **No** llama a `build_delivery_timeline`.

Parámetros:

| Flag | Default | Uso |
|------|---------|-----|
| `--fps` | 10 | Frames del GIF |
| `--watch-sec` | 60 | Duración de reproducción |
| `-o` | `<input>/delivery.gif` | Salida |

### Eliminaciones / deprecación fase 1

| Artefacto | Acción |
|-----------|--------|
| `app.py` | Eliminar |
| Streamlit en `requirements.txt` / README | Eliminar |
| `build_delivery_gif(snapshot, result)` como API principal | Reemplazar por lectura de positions; mantener función legacy solo si tests lo exigen temporalmente |
| GIF en caliente desde UI | Fuera de alcance |

`delivery_timeline.py` se mantiene para **métricas de km** en baselines y tests existentes, no para animación.

## Esquema `frames.jsonl` (v1)

Cada línea:

```json
{
  "sim_min": 12.5,
  "sim_instant_iso": "2026-01-15T10:12:30.000Z",
  "riders": [
    {
      "rider_id": 1,
      "spec_key": "r0",
      "lat": -34.604,
      "lon": -58.382,
      "active_load": 1,
      "phase": "to_dest",
      "trip_spec_key": "o2"
    }
  ],
  "orders": [
    {
      "spec_key": "o2",
      "status": "IN_TRAVEL",
      "assigned_rider_id": 1,
      "pickup_lat": -34.602,
      "pickup_lon": -58.38,
      "dest_lat": -34.612,
      "dest_lon": -58.392,
      "visible": true
    }
  ],
  "events": [
    {"kind": "order_ready", "spec_key": "o3", "sim_min": 12.5},
    {"kind": "planning", "new_assignments": 1, "sim_min": 12.5}
  ]
}
```

`phase` en rider: `idle` | `to_pickup` | `pickup_stop` | `to_dest` | `delivery_stop` según `SimTrip` activo.

## Esquema `meta.json` (v1)

```json
{
  "schema_version": 1,
  "strategy": "local",
  "scenario": "caba-small",
  "snapshot_id": "...",
  "pool_id": 42,
  "seed": 42,
  "position_sample_interval_sim_min": 0.25,
  "sim_span_min": 87.5,
  "frame_count": 350,
  "pool_center": {"lat": -34.6037, "lon": -58.3816},
  "bounds": {"min_lat": ..., "max_lat": ..., "min_lon": ..., "max_lon": ...},
  "rider_speed_kmh": 28,
  "ready_mode": "staggered",
  "frames_file": "frames.jsonl"
}
```

## Manejo de errores

- Si una estrategia falla: escribir `result.json` con `error`, frames parciales si la sim alcanzó a grabar; marcar en `summary.json` y exit code ≠ 0.
- Si falta `GEOAPIFY_API_KEY`: fallar en `validate-env` y al generar GIF (tiles).
- `frames.jsonl` corrupto / vacío: `viz_gif` sale con mensaje claro y código ≠ 0.

## Tests

| Test | Qué verifica |
|------|----------------|
| `test_position_recorder.py` | N frames tras avance manual; schema de línea |
| `test_viz_gif_positions.py` | Fixture mínima → al menos 1 frame PNG/GIF bytes |
| Actualizar `test_sim_scenario_complete` / pipeline | Random vía sim; archivos bajo `tmp_path` |
| Mantener tests de `delivery_timeline` | Sin regresión en métricas km |

## Fase 2 (fuera de alcance)

- `optimizer-bench` escribe el mismo `meta.json` + `frames.jsonl` bajo `reports/.../runs/<profile>/<strategy>/`.
- Visor bench opcional: enlace a GIF generado offline.

## Criterios de éxito

1. `optimizer-demo run scenarios/caba-small.yaml` produce tres carpetas con `frames.jsonl` no vacíos y `result.json` coherentes con la sim.
2. `python -m viz_gif runs/.../local/` genera un GIF donde los riders se mueven suavemente y los pedidos aparecen al READY simulado.
3. No queda dependencia de Streamlit en optimizer-demo.
4. Random y local/fifo comparten la misma línea temporal de simulación.
