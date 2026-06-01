"""CLI optimizer-demo."""

from __future__ import annotations

import sys
from pathlib import Path

import click

DEMO_ROOT = Path(__file__).resolve().parents[1]
if str(DEMO_ROOT) not in sys.path:
    sys.path.insert(0, str(DEMO_ROOT))

from optimizer_demo.env import api_base_url, load_demo_env, require_geoapify_api_key
from optimizer_demo.health import require_backend_reachable


@click.group()
def main() -> None:
    """Demo headless: simula local/fifo/random y escribe posiciones + métricas."""


@main.command("validate-env")
def validate_env() -> None:
    """Comprueba GEOAPIFY_API_KEY y backend /health."""
    load_demo_env()
    require_geoapify_api_key()
    require_backend_reachable()
    click.echo(f"OK — API {api_base_url()}")


@main.command("run")
@click.argument("scenario", type=click.Path(exists=True, path_type=Path))
@click.option(
    "--out",
    "out_dir",
    type=click.Path(path_type=Path),
    default=Path("runs"),
    show_default=True,
    help="Directorio raíz para corridas",
)
def run_cmd(scenario: Path, out_dir: Path) -> None:
    """Ejecuta seed + local + fifo + random; escribe runs/<timestamp>-<escenario>/."""
    load_demo_env()
    require_geoapify_api_key()
    require_backend_reachable()

    from api_client import ApiClient
    from pipeline import run_demo_pipeline
    from scenario_builder import load_scenario

    api = ApiClient(api_base_url())
    try:
        run_path, code = run_demo_pipeline(api, load_scenario(scenario), out_dir)
        click.echo(f"Run written to {run_path}")
        raise SystemExit(code)
    finally:
        api.close()


@main.command("render-gif")
@click.argument("positions_dir", type=click.Path(exists=True, file_okay=False, path_type=Path))
@click.option("-o", "--output", "output_path", type=click.Path(path_type=Path), default=None)
@click.option("--fps", default=10, show_default=True)
@click.option("--watch-sec", default=60.0, show_default=True)
def render_gif(positions_dir: Path, output_path: Path | None, fps: int, watch_sec: float) -> None:
    """Genera delivery.gif desde carpeta con meta.json + frames.jsonl."""
    load_demo_env()
    require_geoapify_api_key()
    from viz_gif import build_gif_from_positions

    out = output_path or (positions_dir / "delivery.gif")
    result = build_gif_from_positions(positions_dir, fps=fps, watch_sec=watch_sec)
    out.write_bytes(result.data)
    click.echo(f"GIF {out} ({result.frame_count} frames)")


if __name__ == "__main__":
    main()
