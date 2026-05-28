# Optimizer Demo (Streamlit)

UI de demostración para comparar el optimizador **local** (Java, zona congelada) contra **fifo** (backend) y **random** (Python), usando solo REST. Sin Supabase.

## Requisitos

- Backend en `http://localhost:8080`
- PostgreSQL (`deliverypool`)
- Python 3.11+
- **API key de Geoapify** (`GEOAPIFY_API_KEY`) — obligatoria, modo estricto sin fallback
- **Docker Desktop en ejecución** (si usás contenedores)

## Todo en Docker (recomendado si tenés Docker Desktop)

No hace falta Postgres ni Java en el host. Desde `api/`:

```bash
export GEOAPIFY_API_KEY=tu_clave_geoapify
cd api
docker compose -f docker-compose.demo.yml up --build
```

Eso levanta **Postgres + backend** con `PLANNING_TRAVEL_COST_PROVIDER=geoapify` (sin Supabase, sin JWT, `AUTO_ASSIGN_ENABLED=false`). Postgres expone **5433** en el host (por si 5432 ya está en uso).

La UI Streamlit corre en el Mac:

```bash
cd tools/optimizer-demo
source .venv/bin/activate
cp .env.example .env   # API_BASE_URL + GEOAPIFY_API_KEY
streamlit run app.py
```

**local y fifo en la misma sesión:** el backend acepta `POST /api/pools/{id}/planning/run?optimizer=local|fifo`. En Streamlit usá **「Ejecutar pipeline completo」** (seed + local + reset + fifo + random).

## Configuración manual del `.env` (raíz del repo)

Copiá este bloque en el `.env` de la **raíz** del repositorio (el agente/CI no lo edita por vos):

```env
# --- Demo local optimizador (sin Supabase) ---
SPRING_DATASOURCE_URL=jdbc:postgresql://localhost:5432/deliverypool
SPRING_DATASOURCE_USERNAME=postgres
SPRING_DATASOURCE_PASSWORD=postgres
SPRING_JPA_HIBERNATE_DDL_AUTO=create
SPRING_SQL_INIT_MODE=always

APP_SECURITY_REQUIRE_AUTH=false

AUTO_ASSIGN_ENABLED=false
PLANNING_OPTIMIZER_PROVIDER=local
PLANNING_TRAVEL_COST_PROVIDER=geoapify
GEOAPIFY_API_KEY=tu_clave_geoapify
```

**Pipeline en un clic:** en Streamlit, **「Ejecutar pipeline completo」** (no requiere reiniciar el backend entre local y fifo).

## UI Python

```bash
cd tools/optimizer-demo
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
streamlit run app.py
```

## Flujo wizard

**Recomendado:** **「Ejecutar pipeline completo」** en el paso 0 (seed + local + fifo + random + comparación).

Paso a paso manual:

1. **Seed** — preset o custom → pool + pedidos READY  
2. **Snapshot** — JSON inmutable para random/reset  
3. **local** — `POST planning/run?optimizer=local`  
4. **fifo** — reset REST → `POST planning/run?optimizer=fifo`  
5. **random** — Python sobre snapshot (reglas duras: cupo, geofence, cash)  
6. **Comparar** — GIF pre-renderizado: pedidos entran a intervalo fijo, rutas por calle (Geoapify), mapas estáticos Plotly, tablas, métricas  

**Estrategias:** *local* = optimizador propio (matching por costo con rutas Geoapify); *cola (fifo)* = antigüedad + menor carga; *random* = baseline aleatorio en Python.

**Animación:** la pestaña «Animación entregas» genera un GIF al abrir (cache en sesión). Usa **tiles Geoapify osm-bright** (mismo estilo que la web) y routing Geoapify; reproducción **×2**. Escenarios custom exigen destinos a ≥300 m entre sí.

## Tests Python

```bash
cd tools/optimizer-demo
pytest tests/
```

## Tests Java (optimizador congelado)

```bash
./mvnw -pl api test -Dtest="ar.edu.itba.backend.planning.*"
```

## Limitaciones v1

- **Grace settlement** no replicado en baseline random.  
- Métricas backend: solo última corrida en memoria (se pierde al reiniciar).  
- Con `APP_SECURITY_REQUIRE_AUTH=false` el backend usa `DemoDevAuthenticationFilter` para autorizar seed REST.
- Sin API key de Geoapify el demo no arranca (modo estricto).

## Spec

Ver [docs/superpowers/specs/2026-05-25-optimizer-demo-ui-design.md](../../docs/superpowers/specs/2026-05-25-optimizer-demo-ui-design.md).
