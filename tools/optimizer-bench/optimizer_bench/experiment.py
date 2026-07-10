"""Experimento Pool-vs-Silo + Optimizador-vs-baselines.

- Experimento A: Pool (1 pool con todo) vs Silo (N pools), solo optimizador `local`.
- Experimento B: optimizador vs baselines, solo en modo pool.

Demanda Poisson + hora pico, sweep de carga (nº de riders), agregación multi-seed
(media ± desvío). Reutiliza el simulador, el seed REST y el router cacheado del demo.
"""

from __future__ import annotations

import logging
import math
import random
import uuid
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Dict, List, Optional

import yaml

from optimizer_bench.demo_path import ensure_demo_on_path

ensure_demo_on_path()

from demand_poisson import BusinessDemand, PeakWindow, generate_poisson_orders  # noqa: E402
from demand_poisson import _offset_from  # noqa: E402
from metrics import StrategyResult  # noqa: E402
from scenario_builder import POOL_LAT, POOL_LON, BusinessSpec, RiderSpec, ScenarioDef  # noqa: E402

log = logging.getLogger(__name__)

PYTHON_BASELINES_DEFAULT = ("random", "stalest", "round_robin", "nearest", "fifo_py")
BACKEND_EXPECTED = {"local": "local-matching", "fifo": "fifo"}
METRIC_KEYS = (
    "mean_creation_to_delivered_min",
    "total_routed_km",
    "mean_rider_utilization",
    "mean_ready_to_assigned_min",
)


# --------------------------------------------------------------------------- #
# Config
# --------------------------------------------------------------------------- #


@dataclass
class DemandCfg:
    lambda_per_min: float
    peak_multiplier: float = 1.0


@dataclass
class ScenarioCfg:
    name: str
    demand: Dict[str, DemandCfg]  # business_key -> demanda


@dataclass
class LoadCfg:
    name: str
    riders: int


@dataclass
class PeakCfg:
    start_min: float
    end_min: float


@dataclass
class ExperimentConfig:
    name: str
    seeds: List[int]
    window_minutes: float
    spread_km: float
    businesses: List[BusinessSpec]
    scenarios: List[ScenarioCfg]
    loads: List[LoadCfg]
    peak: Optional[PeakCfg] = None
    center_lat: float = POOL_LAT
    center_lon: float = POOL_LON
    rider_cash_options: List[float] = field(default_factory=lambda: [0.0, 50_000.0, 200_000.0])
    rider_cash_limit: float = 500_000.0
    rider_speed_kmh: float = 28.0
    operation_radius_meters: int = 50_000
    max_active_orders_per_rider: int = 2
    backend_strategies: List[str] = field(default_factory=lambda: ["local", "fifo"])
    python_baselines: List[str] = field(default_factory=lambda: list(PYTHON_BASELINES_DEFAULT))


def load_experiment_config(path: Path) -> ExperimentConfig:
    raw = yaml.safe_load(Path(path).read_text(encoding="utf-8")) or {}
    return parse_experiment_config(raw)


def parse_experiment_config(raw: Dict[str, Any]) -> ExperimentConfig:
    businesses = [
        BusinessSpec(key=b["key"], name=b.get("name", b["key"]), lat=float(b["lat"]), lon=float(b["lon"]))
        for b in raw.get("businesses", [])
    ]
    if not businesses:
        raise ValueError("La config necesita al menos un comercio")

    scenarios: List[ScenarioCfg] = []
    for s in raw.get("scenarios", []):
        demand = {
            k: DemandCfg(
                lambda_per_min=float(v["lambda_per_min"]),
                peak_multiplier=float(v.get("peak_multiplier", 1.0)),
            )
            for k, v in (s.get("demand") or {}).items()
        }
        scenarios.append(ScenarioCfg(name=s["name"], demand=demand))
    if not scenarios:
        raise ValueError("La config necesita al menos un escenario")

    loads = [LoadCfg(name=l["name"], riders=int(l["riders"])) for l in raw.get("loads", [])]
    if not loads:
        raise ValueError("La config necesita al menos un nivel de carga")

    peak_raw = raw.get("peak")
    peak = (
        PeakCfg(start_min=float(peak_raw["start_min"]), end_min=float(peak_raw["end_min"]))
        if peak_raw
        else None
    )

    center_raw = raw.get("center") or {}
    rider_raw = raw.get("rider") or {}
    return ExperimentConfig(
        name=raw.get("name", "experiment"),
        seeds=[int(x) for x in raw.get("seeds", [1])],
        window_minutes=float(raw.get("window_minutes", 120.0)),
        spread_km=float(raw.get("spread_km", 4.0)),
        businesses=businesses,
        scenarios=scenarios,
        loads=loads,
        peak=peak,
        center_lat=float(center_raw.get("lat", POOL_LAT)),
        center_lon=float(center_raw.get("lon", POOL_LON)),
        rider_cash_options=[float(x) for x in rider_raw.get("cash_options", [0.0, 50_000.0, 200_000.0])],
        rider_cash_limit=float(rider_raw.get("cash_limit", 500_000.0)),
        rider_speed_kmh=float(rider_raw.get("speed_kmh", 28.0)),
        operation_radius_meters=int(raw.get("operation_radius_meters", 50_000)),
        max_active_orders_per_rider=int(raw.get("max_active_orders_per_rider", 2)),
        backend_strategies=[str(x) for x in raw.get("backend_strategies", ["local", "fifo"])],
        python_baselines=[str(x) for x in raw.get("python_baselines", list(PYTHON_BASELINES_DEFAULT))],
    )


# --------------------------------------------------------------------------- #
# Construcción de ScenarioDef
# --------------------------------------------------------------------------- #


def _build_riders(config: ExperimentConfig, n: int, seed: int) -> List[RiderSpec]:
    rng = random.Random(seed * 31 + n)
    riders: List[RiderSpec] = []
    for i in range(n):
        lat, lon = _offset_from(
            config.center_lat, config.center_lon, rng.uniform(0.2, config.spread_km * 0.8), rng.uniform(0, 2 * math.pi)
        )
        cash = rng.choice(config.rider_cash_options)
        riders.append(
            RiderSpec(key=f"r{i}", lat=lat, lon=lon, current_cash=cash, cash_limit=config.rider_cash_limit)
        )
    return riders


def build_scenario_def(
    config: ExperimentConfig,
    scenario_cfg: ScenarioCfg,
    load_cfg: LoadCfg,
    seed: int,
) -> ScenarioDef:
    """Construye el ScenarioDef del modo POOL (1 pool con todos los comercios)."""
    demands = [
        BusinessDemand(
            lambda_per_min=scenario_cfg.demand[b.key].lambda_per_min if b.key in scenario_cfg.demand else 0.0,
            peak_multiplier=scenario_cfg.demand[b.key].peak_multiplier if b.key in scenario_cfg.demand else 1.0,
        )
        for b in config.businesses
    ]
    peak = PeakWindow(config.peak.start_min, config.peak.end_min) if config.peak else None
    orders = generate_poisson_orders(
        config.businesses,
        demands,
        seed=seed,
        window_minutes=config.window_minutes,
        spread_km=config.spread_km,
        peak=peak,
        pool_lat=config.center_lat,
        pool_lon=config.center_lon,
        amounts=None,
    )
    riders = _build_riders(config, load_cfg.riders, seed)
    return ScenarioDef(
        name=f"{config.name}-{scenario_cfg.name}-{load_cfg.name}-s{seed}",
        pool_center_lat=config.center_lat,
        pool_center_lon=config.center_lon,
        operation_radius_meters=config.operation_radius_meters,
        max_active_orders_per_rider=config.max_active_orders_per_rider,
        businesses=list(config.businesses),
        riders=riders,
        orders=orders,
        seed=seed,
        ready_mode="staggered",
        ready_schedule="explicit",
        ready_advance_mode="timestamps",
        rider_speed_kmh=config.rider_speed_kmh,
    )


# --------------------------------------------------------------------------- #
# Métricas y agregación (puro, testeable)
# --------------------------------------------------------------------------- #


def extract_metrics(result: StrategyResult, *, rider_count: Optional[int] = None) -> Dict[str, Any]:
    m = result.metrics or {}
    dt = m.get("delivery_timing") or {}
    return {
        "mean_creation_to_delivered_min": dt.get("mean_creation_to_delivered_min"),
        "total_routed_km": m.get("total_routed_km"),
        "mean_rider_utilization": dt.get("mean_rider_utilization"),
        "mean_ready_to_assigned_min": dt.get("mean_ready_to_assigned_min"),
        "delivered_count": dt.get("delivered_count") or 0,
        "rider_count": rider_count,
        "error": result.error,
    }


def aggregate_silo_metrics(per_pool: List[Dict[str, Any]]) -> Dict[str, Any]:
    """Combina las métricas de los N pools del silo en un único conjunto agregado."""
    total_delivered = sum(p.get("delivered_count") or 0 for p in per_pool)
    total_riders = sum(p.get("rider_count") or 0 for p in per_pool)

    def weighted(metric: str, weight_key: str, total_weight: float) -> Optional[float]:
        if total_weight <= 0:
            return None
        acc = 0.0
        seen = False
        for p in per_pool:
            val = p.get(metric)
            w = p.get(weight_key) or 0
            if val is None or w <= 0:
                continue
            acc += float(val) * float(w)
            seen = True
        return round(acc / total_weight, 4) if seen else None

    total_km = sum(float(p["total_routed_km"]) for p in per_pool if p.get("total_routed_km") is not None)
    return {
        "mean_creation_to_delivered_min": weighted(
            "mean_creation_to_delivered_min", "delivered_count", total_delivered
        ),
        "total_routed_km": round(total_km, 2),
        "mean_rider_utilization": weighted("mean_rider_utilization", "rider_count", total_riders),
        "mean_ready_to_assigned_min": weighted(
            "mean_ready_to_assigned_min", "delivered_count", total_delivered
        ),
        "delivered_count": total_delivered,
        "rider_count": total_riders,
        "error": next((p["error"] for p in per_pool if p.get("error")), None),
    }


def _mean_std(values: List[float]) -> tuple[Optional[float], Optional[float]]:
    clean = [float(v) for v in values if v is not None]
    if not clean:
        return None, None
    mean = sum(clean) / len(clean)
    if len(clean) < 2:
        return round(mean, 4), 0.0
    var = sum((v - mean) ** 2 for v in clean) / (len(clean) - 1)
    return round(mean, 4), round(math.sqrt(var), 4)


def aggregate_seeds(metric_dicts: List[Dict[str, Any]]) -> Dict[str, Any]:
    """Agrega una lista de métricas (una por seed) en media ± desvío por métrica."""
    out: Dict[str, Any] = {"n_seeds": len(metric_dicts)}
    for key in METRIC_KEYS:
        mean, std = _mean_std([d.get(key) for d in metric_dicts])
        out[f"{key}_mean"] = mean
        out[f"{key}_std"] = std
    out["delivered_count_mean"] = _mean_std([d.get("delivered_count") for d in metric_dicts])[0]
    out["errors"] = [d.get("error") for d in metric_dicts if d.get("error")]
    return out


# --------------------------------------------------------------------------- #
# Orquestación (requiere backend real)
# --------------------------------------------------------------------------- #


@dataclass
class ExperimentRecord:
    experiment: str  # "A_pool_vs_silo" | "B_opt_vs_baselines"
    scenario: str
    load: str
    key: str  # "pool" | "silo" | nombre de estrategia
    seed: int
    metrics: Dict[str, Any]

    def as_row(self) -> Dict[str, Any]:
        return {
            "experiment": self.experiment,
            "scenario": self.scenario,
            "load": self.load,
            "key": self.key,
            "seed": self.seed,
            **self.metrics,
        }


def _error_records_for_config(
    config: ExperimentConfig, scenario: str, load: str, seed: int, error: str
) -> List["ExperimentRecord"]:
    recs: List[ExperimentRecord] = []
    for strategy in list(config.backend_strategies) + list(config.python_baselines):
        recs.append(ExperimentRecord("B_opt_vs_baselines", scenario, load, strategy, seed, extract_metrics(StrategyResult(strategy=strategy, error=error))))
    recs.append(ExperimentRecord("A_pool_vs_silo", scenario, load, "pool", seed, extract_metrics(StrategyResult(strategy="local", error=error))))
    recs.append(ExperimentRecord("A_pool_vs_silo", scenario, load, "silo", seed, extract_metrics(StrategyResult(strategy="local", error=error))))
    return recs


def _run_one_config(api, config, scenario_cfg, load_cfg, seed, scenario, router) -> List["ExperimentRecord"]:
    """Corre una configuración (pool + silo). Aísla fallos por estrategia y por seed del pool."""
    from scenario_seed import seed_scenario
    from scenario_seed_silo import seed_scenario_silo
    from scenario_sim_run import run_simulated_backend, run_simulated_baseline
    from snapshot import capture_from_seed_result

    sc, ld = scenario_cfg.name, load_cfg.name
    recs: List[ExperimentRecord] = []

    # --- Modo POOL ---
    pool_ok = False
    pool_seed_error: Optional[str] = None
    pool_snap = None
    pool_id = None
    try:
        seed_res = seed_scenario(api, scenario)
        pool_snap = capture_from_seed_result(
            scenario, seed_res.pool_id, seed_res.business_ids, seed_res.rider_ids, seed_res.orders_api
        )
        pool_id = seed_res.pool_id
        pool_ok = True
    except Exception as ex:  # noqa: BLE001
        log.exception("pool seed falló")
        pool_seed_error = str(ex)

    pool_local_metrics: Optional[Dict[str, Any]] = None
    if pool_ok:
        for strategy in config.backend_strategies:
            expected = BACKEND_EXPECTED.get(strategy, strategy)
            try:
                res, _, pool_snap = run_simulated_backend(
                    api, pool_id, pool_snap, scenario, strategy, strategy, expected, router,
                    run_id=str(uuid.uuid4()),
                )
                metrics = extract_metrics(res, rider_count=len(scenario.riders))
            except Exception as ex:  # noqa: BLE001
                log.exception("pool %s falló", strategy)
                metrics = extract_metrics(StrategyResult(strategy=strategy, error=str(ex)))
            recs.append(ExperimentRecord("B_opt_vs_baselines", sc, ld, strategy, seed, metrics))
            if strategy == "local":
                pool_local_metrics = metrics

        for strategy in config.python_baselines:
            try:
                res, _, pool_snap = run_simulated_baseline(
                    api, pool_snap, scenario, strategy, router, seed=pool_snap.seed
                )
                metrics = extract_metrics(res, rider_count=len(scenario.riders))
            except Exception as ex:  # noqa: BLE001
                log.exception("baseline %s falló", strategy)
                metrics = extract_metrics(StrategyResult(strategy=strategy, error=str(ex)))
            recs.append(ExperimentRecord("B_opt_vs_baselines", sc, ld, strategy, seed, metrics))
    else:
        for strategy in list(config.backend_strategies) + list(config.python_baselines):
            recs.append(ExperimentRecord("B_opt_vs_baselines", sc, ld, strategy, seed, extract_metrics(StrategyResult(strategy=strategy, error=pool_seed_error))))

    recs.append(
        ExperimentRecord(
            "A_pool_vs_silo", sc, ld, "pool", seed,
            pool_local_metrics if pool_local_metrics is not None else extract_metrics(StrategyResult(strategy="local", error=pool_seed_error)),
        )
    )

    # --- Modo SILO (solo local) ---
    try:
        silo = seed_scenario_silo(api, scenario)
        per_pool: List[Dict[str, Any]] = []
        for pool in silo.pools:
            res, _, _ = run_simulated_backend(
                api, pool.pool_id, pool.snapshot, pool.scenario,
                "local", "local", "local-matching", router,
                run_id=str(uuid.uuid4()),
            )
            per_pool.append(extract_metrics(res, rider_count=len(pool.rider_keys)))
        silo_metrics = aggregate_silo_metrics(per_pool)
    except Exception as ex:  # noqa: BLE001
        log.exception("silo falló")
        silo_metrics = extract_metrics(StrategyResult(strategy="local", error=str(ex)))
    recs.append(ExperimentRecord("A_pool_vs_silo", sc, ld, "silo", seed, silo_metrics))
    return recs


def run_experiment(
    api,
    config: ExperimentConfig,
    out_dir: Path,
    router,
    *,
    emit=None,
    cache_path: Optional[Path] = None,
) -> List[ExperimentRecord]:
    """Corre el experimento completo contra el backend. Devuelve registros por (config, seed)."""

    def _emit(event: str, **data: Any) -> None:
        if emit:
            emit(event, **data)
        log.info("%s %s", event, data)

    records: List[ExperimentRecord] = []

    for scenario_cfg in config.scenarios:
        for load_cfg in config.loads:
            for seed in config.seeds:
                scenario = build_scenario_def(config, scenario_cfg, load_cfg, seed)
                _emit(
                    "config_start",
                    scenario=scenario_cfg.name,
                    load=load_cfg.name,
                    seed=seed,
                    orders=len(scenario.orders),
                    riders=len(scenario.riders),
                )

                # Aislar cada config: un fallo (p. ej. seed transitorio del backend)
                # no debe tirar el experimento completo.
                try:
                    records.extend(_run_one_config(api, config, scenario_cfg, load_cfg, seed, scenario, router))
                except Exception as ex:  # noqa: BLE001
                    log.exception("config %s/%s/s%s falló entera", scenario_cfg.name, load_cfg.name, seed)
                    _emit("config_error", scenario=scenario_cfg.name, load=load_cfg.name, seed=seed, error=str(ex))
                    records.extend(_error_records_for_config(config, scenario_cfg.name, load_cfg.name, seed, str(ex)))

                # Persistir caché de routing por configuración (reuso + resiliencia).
                if cache_path is not None:
                    try:
                        router.save_cache(cache_path)
                    except OSError:
                        log.warning("no se pudo guardar la caché de routing")

                _emit("config_done", scenario=scenario_cfg.name, load=load_cfg.name, seed=seed)

    return records


def execute_experiment(
    api,
    config_path: Path,
    out_dir: Path,
    *,
    cache_path: Optional[Path] = None,
) -> int:
    """Corre el experimento, persiste cachés y escribe summary.csv + report.md + manifest."""
    import json
    from datetime import datetime, timezone

    from geoapify_routing import create_router

    from optimizer_bench.experiment_report import (
        aggregate_records,
        write_markdown_report,
        write_summary_csv,
    )

    config = load_experiment_config(config_path)
    out_dir.mkdir(parents=True, exist_ok=True)
    router = create_router(cache_path=cache_path)
    # Throttle conservador: deja margen frente al rate-limit del tier free de Geoapify.
    router.min_interval_sec = max(router.min_interval_sec, 0.35)
    # Defensa: si un punto queda irruteable (p. ej. borde de zona), usar recta en vez de
    # tirar toda la configuración. Solo aplica como último recurso tras agotar reintentos.
    router.allow_straight_fallback = True

    manifest: Dict[str, Any] = {
        "name": config.name,
        "config_path": str(config_path),
        "seeds": config.seeds,
        "scenarios": [s.name for s in config.scenarios],
        "loads": [{"name": l.name, "riders": l.riders} for l in config.loads],
        "window_minutes": config.window_minutes,
        "backend_strategies": config.backend_strategies,
        "python_baselines": config.python_baselines,
        "started_at": datetime.now(timezone.utc).isoformat(),
    }

    events_path = out_dir / "events.jsonl"

    def emit(event: str, **data: Any) -> None:
        with events_path.open("a", encoding="utf-8") as f:
            f.write(json.dumps({"event": event, **data}, ensure_ascii=False) + "\n")

    records = run_experiment(api, config, out_dir, router, emit=emit, cache_path=cache_path)

    if cache_path is not None:
        router.save_cache(cache_path)

    rows = aggregate_records(records)
    write_summary_csv(out_dir / "summary.csv", rows)
    write_markdown_report(out_dir / "report.md", rows, title=f"Experimento {config.name}")
    (out_dir / "records.json").write_text(
        json.dumps([r.as_row() for r in records], indent=2, ensure_ascii=False), encoding="utf-8"
    )

    errors = [r for r in records if r.metrics.get("error")]
    manifest["finished_at"] = datetime.now(timezone.utc).isoformat()
    manifest["records"] = len(records)
    manifest["error_records"] = len(errors)
    (out_dir / "manifest.json").write_text(
        json.dumps(manifest, indent=2, ensure_ascii=False), encoding="utf-8"
    )
    return 1 if errors else 0
