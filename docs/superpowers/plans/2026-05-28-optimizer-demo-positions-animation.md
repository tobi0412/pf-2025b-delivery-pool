# Optimizer-demo: posiciones + CLI + GIF — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Unificar la demo en un CLI headless que simula local/fifo/random con `scenario_simulator`, escribe `meta.json` + `frames.jsonl` por estrategia, y permite generar GIFs offline con `python -m viz_gif`.

**Architecture:** `PositionRecorder` se engancha a `SimWorld._tick` y muestrea cada `position_sample_interval_sim_min` (default 0.25). `scenario_sim_run` abre/cierra el recorder por corrida. `pipeline.py` escribe `runs/<timestamp>-<escenario>/{strategy}/`. `viz_gif` lee frames e interpola para reproducción fluida. Streamlit se elimina.

**Tech Stack:** Python 3.11+, click, httpx, PyYAML, matplotlib, contextily, imageio, pytest. Backend demo en `api/docker-compose.demo.yml`.

**Design spec:** `docs/superpowers/specs/2026-05-28-optimizer-demo-positions-animation-design.md`

---

## File map

| File | Responsibility |
|------|----------------|
| `tools/optimizer-demo/position_recorder.py` | **Create** — serializa frames a `frames.jsonl`, escribe `meta.json` |
| `tools/optimizer-demo/scenario_simulator.py` | Recorder hook en `_tick` / `attach` |
| `tools/optimizer-demo/scenario_sim_run.py` | Parámetro `positions_dir`, eventos al recorder |
| `tools/optimizer-demo/scenario_builder.py` | Campo `position_sample_interval_sim_min` |
| `tools/optimizer-demo/pipeline.py` | `run_demo_pipeline(out_dir)` + random vía sim |
| `tools/optimizer-demo/result_io.py` | **Create** — `write_result_json`, `write_summary` |
| `tools/optimizer-demo/optimizer_demo/cli.py` | **Create** — `optimizer-demo run`, `validate-env` |
| `tools/optimizer-demo/optimizer_demo/env.py` | **Create** — carga `.env` (patrón bench) |
| `tools/optimizer-demo/pyproject.toml` | **Create** — entrypoint `optimizer-demo` |
| `tools/optimizer-demo/viz_gif.py` | CLI `python -m viz_gif`, lectura positions |
| `tools/optimizer-demo/app.py` | **Delete** |
| `tools/optimizer-demo/requirements.txt` | Quitar streamlit/pandas/plotly |
| `tools/optimizer-demo/README.md` | Documentar CLI + GIF |
| `tools/optimizer-demo/tests/test_position_recorder.py` | **Create** |
| `tools/optimizer-demo/tests/test_viz_gif_positions.py` | **Create** |
| `tools/optimizer-demo/tests/test_demo_pipeline.py` | **Create** (mock API opcional / unidad) |

---

### Task 1: `position_sample_interval_sim_min` en escenario

**Files:**
- Modify: `tools/optimizer-demo/scenario_builder.py`
- Test: `tools/optimizer-demo/tests/test_profiles.py` (o crear `tests/test_scenario_builder_positions.py`)

- [ ] **Step 1: Write failing test**

Create `tools/optimizer-demo/tests/test_scenario_builder_positions.py`:

```python
from scenario_builder import load_scenario
from pathlib import Path

def test_default_position_sample_interval():
    path = Path(__file__).resolve().parents[1] / "scenarios" / "caba-small.yaml"
    s = load_scenario(path)
    assert s.position_sample_interval_sim_min == 0.25

def test_yaml_override():
    raw = {
        "name": "t",
        "position_sample_interval_sim_min": 0.5,
        "businesses": [],
        "riders": [],
        "orders": [],
    }
    from scenario_builder import _from_dict
    s = _from_dict(raw)
    assert s.position_sample_interval_sim_min == 0.5
```

- [ ] **Step 2: Run test — expect FAIL**

Run: `cd tools/optimizer-demo && pytest tests/test_scenario_builder_positions.py -v`  
Expected: `AttributeError` o assert falla.

- [ ] **Step 3: Add field to `ScenarioDef` and `_from_dict`**

En `@dataclass class ScenarioDef` después de `delivery_stop_seconds`:

```python
position_sample_interval_sim_min: float = 0.25
```

En `return ScenarioDef(...)` de `_from_dict`:

```python
position_sample_interval_sim_min=float(raw.get("position_sample_interval_sim_min", 0.25)),
```

- [ ] **Step 4: Run test — PASS**

Run: `cd tools/optimizer-demo && pytest tests/test_scenario_builder_positions.py -v`

---

### Task 2: `PositionRecorder` (unit, sin REST)

**Files:**
- Create: `tools/optimizer-demo/position_recorder.py`
- Test: `tools/optimizer-demo/tests/test_position_recorder.py`

- [ ] **Step 1: Write failing test**

```python
import json
from pathlib import Path

import pytest

from conftest import mock_geoapify_router
from position_recorder import PositionRecorder
from scenario_builder import ScenarioDef, BusinessSpec, RiderSpec, OrderSpec
from scenario_simulator import build_sim_world
from scenario_timeline import scenario_clock_from
from snapshot import ScenarioSnapshot, SnapshotBusiness, SnapshotOrder, SnapshotRider


@pytest.fixture
def mini_world(tmp_path):
    scenario = ScenarioDef(
        name="mini",
        businesses=[BusinessSpec("b0", "B", -34.602, -58.38)],
        riders=[RiderSpec("r0", -34.604, -58.382, 0)],
        orders=[
            OrderSpec("o0", 0, -34.60, -58.377, 1000, "CARD", 10, ready_at_minutes=0),
        ],
        position_sample_interval_sim_min=0.25,
    )
    snap = ScenarioSnapshot(
        snapshot_id="s1",
        scenario_name="mini",
        pool_id=1,
        pool_center_lat=-34.6037,
        pool_center_lon=-58.3816,
        operation_radius_meters=50_000,
        max_active_orders_per_rider=2,
        seed=1,
        captured_at="now",
        businesses=[SnapshotBusiness("b0", 1, -34.602, -58.38)],
        riders=[SnapshotRider("r0", 1, -34.604, -58.382, 0, 500_000)],
        orders=[
            SnapshotOrder("o0", "b0", 1, -34.602, -58.38, -34.60, -58.377, 1000, "CARD", 10),
        ],
    )
    router = mock_geoapify_router()
    world = build_sim_world(snap, scenario, router)
    clock = scenario_clock_from(scenario)
    out = tmp_path / "local"
    rec = PositionRecorder(out, strategy="local", scenario=scenario, snapshot=snap, clock=clock)
    rec.attach(world)
    return world, rec, out, clock


def test_records_frame_on_advance(mini_world):
    world, rec, out, _clock = mini_world
    world.advance_to(0.25)
    rec.close(world)
    frames_path = out / "frames.jsonl"
    assert frames_path.is_file()
    lines = frames_path.read_text(encoding="utf-8").strip().splitlines()
    assert len(lines) >= 1
    row = json.loads(lines[0])
    assert row["sim_min"] == 0.25
    assert "riders" in row and "orders" in row
    meta = json.loads((out / "meta.json").read_text(encoding="utf-8"))
    assert meta["schema_version"] == 1
    assert meta["strategy"] == "local"
    assert meta["frame_count"] == len(lines)
```

- [ ] **Step 2: Run test — FAIL**

Run: `pytest tools/optimizer-demo/tests/test_position_recorder.py -v`

- [ ] **Step 3: Implement `position_recorder.py`**

Puntos clave:

```python
SCHEMA_VERSION = 1

class PositionRecorder:
    def __init__(self, out_dir: Path, *, strategy: str, scenario: ScenarioDef,
                 snapshot: ScenarioSnapshot, clock) -> None:
        self._out_dir = out_dir
        self._out_dir.mkdir(parents=True, exist_ok=True)
        self._frames_path = out_dir / "frames.jsonl"
        self._strategy = strategy
        self._scenario = scenario
        self._snapshot = snapshot
        self._clock = clock
        self._interval = scenario.position_sample_interval_sim_min
        self._next_sample_at = 0.0
        self._pending_events: list[dict] = []
        self._frame_count = 0
        self._fh = self._frames_path.open("w", encoding="utf-8")

    def attach(self, world: SimWorld) -> None:
        world._position_recorder = self  # type: ignore[attr-defined]

    def note_event(self, kind: str, **fields) -> None:
        self._pending_events.append({"kind": kind, **fields})

    def on_tick(self, world: SimWorld) -> None:
        while world.sim_min + 1e-9 >= self._next_sample_at:
            self._write_frame(world)
            self._next_sample_at += self._interval

    def close(self, world: SimWorld) -> None:
        if world.sim_min + 1e-9 >= self._next_sample_at - self._interval + 1e-9:
            self._write_frame(world)
        self._fh.close()
        meta = self._build_meta(world)
        (self._out_dir / "meta.json").write_text(
            json.dumps(meta, indent=2, ensure_ascii=False), encoding="utf-8"
        )

    def _write_frame(self, world: SimWorld) -> None:
        # riders: position(), phase from current_trip
        # orders: visible if ready_at_sim_min is None or <= world.sim_min
        # events: copy pending, clear
        ...
```

`_rider_phase(rider: SimRider) -> str`: `idle` si no trip activo; si no `trip.phase.value`.

Bounds: min/max lat/lon de riders + orders visibles + pool center.

- [ ] **Step 4: Run test — PASS**

---

### Task 3: Hook en `SimWorld._tick`

**Files:**
- Modify: `tools/optimizer-demo/scenario_simulator.py:279-320` (aprox. `_tick`)

- [ ] **Step 1: Extend test** — en `test_position_recorder.py` verificar que dos `advance_to(0.5)` producen 2 líneas si interval=0.25.

- [ ] **Step 2: Al final de `_tick`, después de actualizar `sim_min` interno:**

Al inicio de `_tick`, guardar `prev = self.sim_min`. Al final (donde ya se incrementó tiempo dentro del tick), el recorder usa `self.sim_min` post-tick.

Patrón en `_tick`:

```python
def _tick(self, delta_min: float) -> None:
    # ... lógica existente ...
    self.sim_min += delta_min  # si hoy el incremento está al final; respetar código actual
    rec = getattr(self, "_position_recorder", None)
    if rec is not None:
        rec.on_tick(self)
```

**Importante:** leer `_tick` actual — hoy `advance_to` hace `self.sim_min = target_sim_min` solo al final del while; dentro del loop `_tick` probablemente no mueve `sim_min` global hasta acumular. Verificar: si `sim_min` solo cambia en `advance_to`, llamar `rec.on_tick(self)` al **final de cada `_tick`** con un `self.sim_min` incremental temporal, o acumular `phase_elapsed` y exponer `sim_min` parcial.

**Solución recomendada:** al inicio de `_tick`, hacer `self.sim_min += delta_min` al final del método (mover incremento desde `advance_to` si hace falta) para que el recorder vea tiempo continuo. Revisar `advance_to`:

```python
def advance_to(self, target_sim_min: float) -> None:
    ...
    while remaining > 1e-9:
        step = min(remaining, 0.25)
        self._tick(step)
        remaining -= step
    self.sim_min = target_sim_min
```

Si `_tick` no actualiza `sim_min`, el recorder debe usar un acumulador interno `world._sim_min_partial` o mover `self.sim_min += delta_min` dentro de `_tick` y eliminar la asignación redundante al final de `advance_to` (solo setear si target difiere por redondeo). **Ajuste mínimo:** al final de cada `_tick`, antes de return:

```python
self.sim_min += delta_min
rec = getattr(self, "_position_recorder", None)
if rec is not None:
    rec.on_tick(self)
```

Y en `advance_to`, quitar `self.sim_min = target_sim_min` final si ya quedó alineado, o dejarlo como corrección de epsilon.

- [ ] **Step 3: Run** `pytest tests/test_position_recorder.py tests/test_sim_advance_until_idle.py -v`

---

### Task 4: Integrar recorder en `scenario_sim_run`

**Files:**
- Modify: `tools/optimizer-demo/scenario_sim_run.py`

- [ ] **Step 1: Añadir parámetro `positions_dir: Optional[Path] = None` a `run_simulated_timeline`, `run_simulated_backend`, `run_simulated_baseline`.**

Al inicio de `run_simulated_timeline`:

```python
recorder = None
if positions_dir is not None:
    from position_recorder import PositionRecorder
    positions_dir.mkdir(parents=True, exist_ok=True)
    clock = scenario_clock_from(scenario)
    recorder = PositionRecorder(
        positions_dir,
        strategy=strategy if hasattr(...) else "sim",  # pasar strategy explícito
        scenario=scenario,
        snapshot=snap,
        clock=clock,
    )
```

Mejor: añadir `strategy: str` a `run_simulated_timeline` (default `"sim"`).

Tras `world = build_sim_world(...)`: `if recorder: recorder.attach(world)`.

En bloques `_log_step` / mark_ready / planning: `if recorder: recorder.note_event(...)`.

En `finally` o antes de return: `if recorder: recorder.close(world)`.

- [ ] **Step 2: Pasar `positions_dir` desde backend/baseline**

`run_simulated_backend(..., positions_dir: Optional[Path] = None, strategy: str = ...)`  
`run_simulated_baseline(..., positions_dir, strategy=strategy)`.

- [ ] **Step 3: Test de integración ligero** — mock `ApiClient` es pesado; cubrir en Task 6 con fixture. Por ahora: `pytest tests/test_position_recorder.py -v`.

---

### Task 5: `result_io.py` y escritura de artefactos

**Files:**
- Create: `tools/optimizer-demo/result_io.py`

```python
def strategy_result_to_dict(result: StrategyResult) -> dict:
    return {
        "strategy": result.strategy,
        "assignments": result.assignments,
        "metrics": result.metrics,
        "backend_report": result.backend_report,
        "error": result.error,
    }

def write_result_json(path: Path, result: StrategyResult) -> None:
    path.write_text(json.dumps(strategy_result_to_dict(result), indent=2, ensure_ascii=False), encoding="utf-8")

def write_manifest(path: Path, manifest: dict) -> None:
    path.write_text(json.dumps(manifest, indent=2, ensure_ascii=False), encoding="utf-8")

def write_summary_json(path: Path, rows: list[dict]) -> None:
    path.write_text(json.dumps(rows, indent=2, ensure_ascii=False), encoding="utf-8")
```

---

### Task 6: Refactor `pipeline.py` → corrida demo con salida en disco

**Files:**
- Modify: `tools/optimizer-demo/pipeline.py`

- [ ] **Step 1: Write failing test** `tests/test_demo_pipeline.py` — mockear `_run_backend_strategy` y verificar que `run_demo_pipeline` crea subdirs (unit, sin API):

```python
from unittest.mock import MagicMock, patch
from pathlib import Path
from pipeline import run_demo_pipeline
from metrics import StrategyResult

@patch("pipeline.seed_scenario")
@patch("pipeline._run_strategy")
def test_run_demo_pipeline_layout(mock_run, mock_seed, tmp_path):
    mock_seed.return_value = MagicMock(pool_id=1, business_ids=[], rider_ids=[1], orders_api=[])
    mock_run.return_value = (StrategyResult("local", assignments=[]), None)
    # configurar side_effect para 3 estrategias...
```

Simplificar: test solo `result_io` + helper `_run_dir_name`.

- [ ] **Step 2: Implementar `run_demo_pipeline`**

```python
def run_demo_pipeline(
    api: ApiClient,
    scenario: ScenarioDef,
    out_root: Path,
    *,
    random_seed: Optional[int] = None,
) -> tuple[Path, int]:
    ts = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S")
    run_dir = out_root / f"{ts}-{scenario.name}"
    run_dir.mkdir(parents=True, exist_ok=True)
    # seed once
    # for strategy in ("local", "fifo", "random"):
    #   sub = run_dir / strategy
    #   if strategy == "random":
    #       result, _, snap = run_simulated_baseline(api, snap, scenario, "random", router, seed=..., positions_dir=sub)
    #   else:
    #       result, _, snap = run_simulated_backend(..., positions_dir=sub)
    #   write_result_json(sub / "result.json", result)
    # write summary.json, manifest.json
    # return run_dir, exit_code
```

Eliminar `compute_random_from_snapshot` del pipeline.

Mantener `run_full_pipeline` como alias deprecado que llama `run_demo_pipeline` sin `out_root` opcional, o eliminarlo si solo usa CLI.

- [ ] **Step 3: Run tests**

---

### Task 7: CLI `optimizer-demo`

**Files:**
- Create: `tools/optimizer-demo/optimizer_demo/__init__.py`
- Create: `tools/optimizer-demo/optimizer_demo/env.py`
- Create: `tools/optimizer-demo/optimizer_demo/cli.py`
- Create: `tools/optimizer-demo/pyproject.toml`

`env.py` — copiar patrón de bench con `DEMO_ROOT = tools/optimizer-demo`.

`cli.py`:

```python
@click.group()
def main(): ...

@main.command("validate-env")
def validate_env():
    require_geoapify_api_key()
    require_backend_reachable(api_base_url())

@main.command("run")
@click.argument("scenario", type=click.Path(exists=True, path_type=Path))
@click.option("--out", "out_dir", type=click.Path(path_type=Path), default=Path("runs"))
def run_cmd(scenario, out_dir):
    load_demo_env()
    from scenario_builder import load_scenario
    from pipeline import run_demo_pipeline
    api = ApiClient(api_base_url())
    try:
        run_dir, code = run_demo_pipeline(api, load_scenario(scenario), out_dir)
        click.echo(f"Run written to {run_dir}")
        raise SystemExit(code)
    finally:
        api.close()
```

`pyproject.toml`:

```toml
[project.scripts]
optimizer-demo = "optimizer_demo.cli:main"
```

Instalación: `cd tools/optimizer-demo && pip install -e .`

- [ ] **Manual smoke** (con backend demo arriba):

```bash
optimizer-demo run scenarios/caba-small.yaml --out runs/
ls runs/*/local/frames.jsonl
```

---

### Task 8: `viz_gif` desde positions

**Files:**
- Modify: `tools/optimizer-demo/viz_gif.py`
- Create: `tools/optimizer-demo/tests/test_viz_gif_positions.py`

- [ ] **Step 1: Write failing test** con fixture `tmp_path/meta.json` + 3 líneas `frames.jsonl` mínimas (sin contextily si se mockea render):

```python
def test_load_positions_frames(tmp_path):
    from viz_gif import load_position_frames
    # escribir meta + frames
    frames = load_position_frames(tmp_path)
    assert len(frames) == 3

def test_interpolate_rider_position():
    from viz_gif import interpolate_frames
    ...
```

- [ ] **Step 2: Implementar**

Funciones nuevas:

- `load_position_frames(dir: Path) -> tuple[dict, list[dict]]`
- `interpolate_frames(meta, frames, *, fps: int, watch_sec: float) -> list[dict]` — cada item `{sim_min, riders, orders}` densificado
- `build_gif_from_positions(positions_dir: Path, *, fps=10, watch_sec=60) -> GifBuildResult`
- `if __name__ == "__main__":` o `def main():` con click:

```bash
python -m viz_gif runs/.../local -o delivery.gif --fps 10 --watch-sec 60
```

Reutilizar `_render_frames` adaptado: en lugar de `DeliveryTimeline`, dibujar desde frame interpolado (riders en lat/lon, orders visibles con iconos ⏳/✓ según status).

Mantener `build_delivery_gif(snapshot, result)` marcada **deprecated** redirigiendo a error con mensaje "use positions dir", o dejar para tests viejos hasta Task 9.

- [ ] **Step 3: Actualizar `tests/test_viz_gif.py`** — si se depreca API vieja, migrar a `build_gif_from_positions` con fixture sintética.

---

### Task 9: Eliminar Streamlit y actualizar docs

**Files:**
- Delete: `tools/optimizer-demo/app.py`
- Modify: `tools/optimizer-demo/requirements.txt`
- Modify: `tools/optimizer-demo/README.md`
- Modify: `tools/optimizer-demo/.gitignore` — añadir `runs/`

`requirements.txt` — quitar `streamlit`, `pandas`, `plotly`; añadir `click>=8.1`.

README — reemplazar sección Streamlit por:

```bash
cd tools/optimizer-demo && pip install -e . && cp .env.example .env
optimizer-demo validate-env
optimizer-demo run scenarios/caba-small.yaml --out runs/
python -m viz_gif runs/<latest>/local -o runs/<latest>/local/delivery.gif
```

- [ ] **Grep** referencias a `app.py` / streamlit en repo y limpiar.

---

### Task 10: Verificación final

- [ ] **Unit tests**

```bash
cd tools/optimizer-demo && pytest tests/ -v --ignore=tests/test_geoapify_routing.py
```

- [ ] **Corrida E2E** (backend demo + GEOAPIFY):

```bash
optimizer-demo run scenarios/caba-small.yaml --out runs/
python -m viz_gif runs/$(ls -t runs | head -1)/local -o /tmp/local.gif
file /tmp/local.gif  # GIF image data
```

- [ ] **Comprobar random** usa sim: `jq .metrics.advance_mode runs/*/random/result.json` → `"timestamps"`.

---

## Spec coverage (self-review)

| Spec requirement | Task |
|------------------|------|
| Recorder en SimWorld | 2, 3 |
| YAML interval 0.25 | 1 |
| meta.json + frames.jsonl | 2, 4 |
| random vía run_simulated_baseline | 6 |
| runs/ layout | 6, 7 |
| CLI optimizer-demo | 7 |
| viz_gif script | 8 |
| Sin Streamlit | 9 |
| Tests | 1–8, 10 |
| Fase 2 bench | Out of scope |

## Fuera de alcance en este plan

- Integración en `optimizer-bench/runner.py`
- Cambios al backend Java
- Visor web bench para GIF
