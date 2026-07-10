# Optimizer Demo (CLI + UI Streamlit)

Comparación del optimizador **local** (Java), **fifo** (backend) y **random** (Python incremental) sobre el mismo escenario geográfico en CABA. Incluye simulación realista, grabación de posiciones y visualización interactiva.

## Requisitos

- Backend demo en `http://localhost:8080`
- Python 3.11+
- **GEOAPIFY_API_KEY** (routing + tiles del mapa/GIF)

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

## Uso — CLI (headless)

```bash
optimizer-demo validate-env

optimizer-demo run scenarios/caba-small.yaml --out runs/
# → runs/<timestamp>-caba-small/
#      snapshot.json, manifest.json, summary.json
#      local|fifo|random/{meta.json, frames.jsonl, result.json}

optimizer-demo render-gif runs/<timestamp>-caba-small/local -o runs/.../local/delivery.gif
```

Cada estrategia usa `scenario_simulator` + `scenario_sim_run`. `frames.jsonl` muestrea cada `position_sample_interval_sim_min` (default **0.25** min sim).

## Uso — UI Streamlit

Con backend y `.env` configurados:

```bash
cd tools/optimizer-demo
source .venv/bin/activate
streamlit run app.py
```

Flujo guiado:

1. **Escenario** — preset YAML (`caba-small`, `caba-medium`, `caba-starvation`, `caba-backlog`)
2. **Snapshot** — captura automática vía REST al ejecutar
3. **Corrida** — pipeline `local → fifo → random` (optimizador por query param, sin reiniciar backend)
4. **Comparar** — pestañas **Mapas** (3 columnas, mismo zoom), **Tabla**, **Métricas** (barras), **GIF**

También podés **abrir una corrida guardada** desde `runs/` sin volver a simular.

## Verificación manual

```bash
cd tools/optimizer-demo
pytest tests/ -v
optimizer-demo validate-env
optimizer-demo run scenarios/caba-small.yaml --out runs/
streamlit run app.py
```

En la UI: modo «Abrir corrida guardada» → elegir la carpeta recién generada → comparar mapas side-by-side.

## Tests

```bash
cd tools/optimizer-demo
pytest tests/ -v
```

## Specs

- [UI Streamlit](../../docs/superpowers/specs/2026-05-25-optimizer-demo-ui-design.md)
- [Posiciones + animación](../../docs/superpowers/specs/2026-05-28-optimizer-demo-positions-animation-design.md)
- [Simulación realista (bench)](../../docs/superpowers/specs/2026-05-27-bench-realistic-simulation-design.md)

## Identidad visual

- Tiles: Geoapify **osm-bright** (igual que `web/components/Map.tsx`)
- Pins: 🏪 retiro · 📦 entrega · 🛵 repartidor · ⏳ pendiente
- Colores repartidores: `#27ae60`, `#2980b9`, `#d35400`, `#8e44ad`, `#16a085`, `#c0392b`
