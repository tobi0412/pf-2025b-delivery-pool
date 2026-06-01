# Optimizer Demo (CLI)

CLI headless para comparar el optimizador **local** (Java), **fifo** (backend) y **random** (Python incremental), con simulación realista compartida con optimizer-bench. Escribe posiciones por tick para generar GIFs offline.

## Requisitos

- Backend demo en `http://localhost:8080`
- Python 3.11+
- **GEOAPIFY_API_KEY** (routing + tiles del GIF)

## Stack demo (Docker)

```bash
export GEOAPIFY_API_KEY=tu_clave_geoapify
cd api
docker compose -f docker-compose.demo.yml up --build
```

Postgres expone **5433** en el host.

## Instalación

```bash
cd tools/optimizer-demo
python -m venv .venv
source .venv/bin/activate
pip install -e ".[dev]"
cp .env.example .env   # API_BASE_URL + GEOAPIFY_API_KEY
```

## Uso

```bash
optimizer-demo validate-env

optimizer-demo run scenarios/caba-small.yaml --out runs/
# → runs/<timestamp>-caba-small/{local,fifo,random}/
#      meta.json, frames.jsonl, result.json

optimizer-demo render-gif runs/<timestamp>-caba-small/local -o runs/<timestamp>-caba-small/local/delivery.gif
# o:
python viz_gif.py runs/<timestamp>-caba-small/local -o delivery.gif
```

Cada estrategia usa `scenario_simulator` + `scenario_sim_run` (READY escalonado, movimiento en ruta, planning por evento). `frames.jsonl` muestrea cada `position_sample_interval_sim_min` (default **0.25** min sim).

## Tests

```bash
cd tools/optimizer-demo
pytest tests/ -v
```

## Spec

- [Posiciones + animación](../../docs/superpowers/specs/2026-05-28-optimizer-demo-positions-animation-design.md)
- [Simulación realista (bench)](../../docs/superpowers/specs/2026-05-27-bench-realistic-simulation-design.md)
