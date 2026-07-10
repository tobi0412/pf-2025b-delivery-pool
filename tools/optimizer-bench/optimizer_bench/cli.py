"""CLI optimizer-bench."""

from __future__ import annotations

import logging
from datetime import datetime, timezone
from pathlib import Path

import click

from optimizer_bench.demo_path import ensure_demo_on_path
from optimizer_bench.env import api_base_url, load_bench_env, require_geoapify_api_key
from optimizer_bench.health import require_backend_reachable
from optimizer_bench.profiles import load_profiles_file
from optimizer_bench.report_loader import latest_report_dir
from optimizer_bench.runner import execute_bench
from optimizer_bench.safety import assert_no_supabase_env, validate_api_base_url

load_bench_env()
ensure_demo_on_path()

from api_client import ApiClient  # noqa: E402


def _setup_logging(level: str, log_file: Path | None) -> None:
    numeric = getattr(logging, level.upper(), logging.INFO)
    handlers: list[logging.Handler] = [logging.StreamHandler()]
    if log_file:
        log_file.parent.mkdir(parents=True, exist_ok=True)
        handlers.append(logging.FileHandler(log_file, encoding="utf-8"))
    logging.basicConfig(
        level=numeric,
        format="%(asctime)s %(levelname)s %(name)s: %(message)s",
        handlers=handlers,
    )


@click.group()
def main() -> None:
    """Bench headless del optimizador (sin Supabase, solo stack demo)."""


@main.command("run")
@click.argument("scenario", type=click.Path(exists=True, path_type=Path))
@click.option(
    "--profiles",
    "profiles_file",
    type=click.Path(exists=True, path_type=Path),
    default=None,
    help="sweep.yaml o un perfil suelto (ej. profiles/balanceado.yaml)",
)
@click.option("--out", "out_root", type=click.Path(path_type=Path), default=Path("reports"))
@click.option("--log-level", default="INFO", show_default=True)
def run_cmd(
    scenario: Path,
    profiles_file: Path | None,
    out_root: Path,
    log_level: str,
) -> None:
    """Ejecuta escenario × perfiles × estrategias."""
    assert_no_supabase_env()
    base_url = api_base_url()
    validate_api_base_url(base_url)
    require_geoapify_api_key()
    require_backend_reachable()

    bench_root = Path(__file__).resolve().parents[1]
    if profiles_file is None:
        profiles_file = bench_root / "profiles" / "sweep.yaml"
    profile_list = load_profiles_file(profiles_file)
    if not profile_list:
        raise click.ClickException(f"Sin perfiles en {profiles_file}")

    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S")
    out_dir = out_root / f"{stamp}-{scenario.stem}"
    _setup_logging(log_level, out_dir / "bench.log")

    api = ApiClient(base_url=base_url)
    try:
        code = execute_bench(api, scenario, profile_list, out_dir)
    finally:
        api.close()
    raise SystemExit(code)


@main.command("experiment")
@click.argument("config", type=click.Path(exists=True, path_type=Path))
@click.option("--out", "out_root", type=click.Path(path_type=Path), default=Path("reports"))
@click.option(
    "--cache",
    "cache_path",
    type=click.Path(path_type=Path),
    default=None,
    help="Archivo de caché de routing (default: reports/.routing-cache.json)",
)
@click.option("--log-level", default="INFO", show_default=True)
def experiment_cmd(
    config: Path,
    out_root: Path,
    cache_path: Path | None,
    log_level: str,
) -> None:
    """Experimento Pool-vs-Silo + optimizador-vs-baselines (tablas CSV + Markdown)."""
    assert_no_supabase_env()
    base_url = api_base_url()
    validate_api_base_url(base_url)
    require_geoapify_api_key()
    require_backend_reachable()

    from optimizer_bench.experiment import execute_experiment

    stamp = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S")
    out_dir = out_root / f"{stamp}-{config.stem}"
    _setup_logging(log_level, out_dir / "experiment.log")

    if cache_path is None:
        out_root.mkdir(parents=True, exist_ok=True)
        cache_path = out_root / ".routing-cache.json"

    api = ApiClient(base_url=base_url)
    try:
        code = execute_experiment(api, config, out_dir, cache_path=cache_path)
    finally:
        api.close()
    click.echo(f"Reporte: {out_dir / 'report.md'}")
    click.echo(f"CSV: {out_dir / 'summary.csv'}")
    raise SystemExit(code)


@main.command("validate-env")
def validate_env_cmd() -> None:
    """Comprueba .env del bench, API_BASE_URL y GEOAPIFY_API_KEY."""
    env_file = load_bench_env()
    assert_no_supabase_env()
    base_url = api_base_url()
    validate_api_base_url(base_url)
    require_geoapify_api_key()
    require_backend_reachable()
    if env_file:
        click.echo(f"OK: {env_file}")
    else:
        click.echo("OK: sin .env (variables del shell)")
    click.echo(f"  API_BASE_URL={base_url}")
    click.echo("  GEOAPIFY_API_KEY=***")


@main.command("view")
@click.option(
    "--report",
    "report_dir",
    type=click.Path(exists=True, file_okay=False, path_type=Path),
    default=None,
    help="Carpeta de un reporte (p. ej. reports/20260527T192409-caba-small)",
)
@click.option(
    "--reports-dir",
    type=click.Path(file_okay=False, path_type=Path),
    default=Path("reports"),
    show_default=True,
    help="Directorio raíz donde buscar reportes",
)
def view_cmd(report_dir: Path | None, reports_dir: Path) -> None:
    """Abre el visualizador web de reportes (Streamlit)."""
    import os
    import subprocess
    import sys

    try:
        import streamlit  # noqa: F401
    except ImportError as exc:
        raise click.ClickException(
            "Faltan dependencias del visualizador. Instalá con:\n"
            '  pip install -e ".[view]"'
        ) from exc

    bench_root = Path(__file__).resolve().parents[1]
    app = bench_root / "optimizer_bench" / "view_app.py"

    if not reports_dir.is_absolute():
        from_bench = bench_root / reports_dir
        reports_dir = from_bench if from_bench.is_dir() else reports_dir.resolve()
    else:
        reports_dir = reports_dir.resolve()

    env = os.environ.copy()
    env["BENCH_REPORTS_DIR"] = str(reports_dir)

    if report_dir is not None:
        env["BENCH_REPORT_DIR"] = str(report_dir.resolve())
    else:
        latest = latest_report_dir(reports_dir)
        if latest is not None:
            env["BENCH_REPORT_DIR"] = str(latest)
            click.echo(f"Reporte más reciente: {latest.name}")
        elif not reports_dir.is_dir():
            raise click.ClickException(
                f"No existe la carpeta de reportes: {reports_dir}\n"
                "Ejecutá primero `optimizer-bench run ... --out reports/`"
            )

    cmd = [
        sys.executable,
        "-m",
        "streamlit",
        "run",
        str(app),
        "--server.headless",
        "true",
    ]
    raise SystemExit(subprocess.call(cmd, env=env))


@main.command("list-profiles")
@click.option(
    "--profiles",
    "profiles_file",
    type=click.Path(exists=True, path_type=Path),
    default=None,
)
def list_profiles_cmd(profiles_file: Path | None) -> None:
    load_bench_env()
    bench_root = Path(__file__).resolve().parents[1]
    if profiles_file is None:
        profiles_file = bench_root / "profiles" / "sweep.yaml"
    for p in load_profiles_file(profiles_file):
        click.echo(f"{p.name}: {p.description or '(sin descripción)'}")
