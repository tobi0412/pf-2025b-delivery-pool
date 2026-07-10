"""Arma un PDF de presentación unificado a partir de artefactos ya generados.

Orden de páginas:
  1. One-pager por escenario (onepager-<escenario>.png)
  2. Dashboard técnico (Tablas A + B)
  3. Reporte compuesto (si existe en reports/_composed/)

También puede regenerar los visuales antes de mergear.

Uso:
    python build_presentation.py reports/20260623T002001-experiment-quick
    python build_presentation.py reports/20260623T002001-experiment-quick --compose
    python build_presentation.py --latest
"""

from __future__ import annotations

import subprocess
import sys
from pathlib import Path

from PIL import Image

REPORTS = Path(__file__).resolve().parent / "reports"
COMPOSED = REPORTS / "_composed"


def _latest_report() -> Path:
    dirs = sorted(REPORTS.glob("*-experiment-*"), key=lambda p: p.stat().st_mtime, reverse=True)
    for d in dirs:
        if (d / "records.json").exists():
            return d
    raise SystemExit("No hay reportes con records.json en reports/")


def _img_to_rgb(path: Path) -> Image.Image:
    img = Image.open(path)
    if img.mode in ("RGBA", "P"):
        bg = Image.new("RGB", img.size, "white")
        if img.mode == "P":
            img = img.convert("RGBA")
        bg.paste(img, mask=img.split()[-1] if img.mode == "RGBA" else None)
        return bg
    return img.convert("RGB")


def _scenario_onepagers(report_dir: Path) -> list[Path]:
    manifest_path = report_dir / "manifest.json"
    if manifest_path.exists():
        import json

        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        scenarios = manifest.get("scenarios") or []
    else:
        scenarios = []
    if not scenarios:
        return sorted(report_dir.glob("onepager-*.png"))
    return [report_dir / f"onepager-{sc}.png" for sc in scenarios]


def _ensure_visuals(report_dir: Path, compose: bool) -> list[Path]:
    bench = Path(__file__).resolve().parent
    pages: list[Path] = []

    subprocess.run([sys.executable, str(bench / "executive_onepager.py"), str(report_dir)], check=True)
    pages.extend(p for p in _scenario_onepagers(report_dir) if p.exists())

    dashboard = report_dir / "dashboard.jpg"
    if not dashboard.exists():
        subprocess.run([sys.executable, str(bench / "dashboard.py"), str(report_dir)], check=True)
    pages.append(dashboard)

    if compose:
        if not (COMPOSED / "composed.png").exists():
            subprocess.run([sys.executable, str(bench / "compose_report.py"), str(report_dir)], check=True)
        pages.append(COMPOSED / "composed.png")

    return pages


def build(report_dir: Path, *, compose: bool = False, regenerate: bool = False) -> Path:
    if regenerate:
        bench = Path(__file__).resolve().parent
        subprocess.run([sys.executable, str(bench / "executive_onepager.py"), str(report_dir)], check=True)
        subprocess.run([sys.executable, str(bench / "dashboard.py"), str(report_dir)], check=True)
        if compose:
            subprocess.run([sys.executable, str(bench / "compose_report.py"), str(report_dir)], check=True)

    page_paths = _ensure_visuals(report_dir, compose)
    images = [_img_to_rgb(p) for p in page_paths if p.exists()]
    if not images:
        raise SystemExit(f"Sin imágenes para mergear en {report_dir}")

    out_pdf = report_dir / "presentation.pdf"
    first, *rest = images
    first.save(out_pdf, "PDF", resolution=200, save_all=True, append_images=rest)
    return out_pdf


if __name__ == "__main__":
    args = sys.argv[1:]
    compose = "--compose" in args
    regenerate = "--regenerate" in args
    args = [a for a in args if not a.startswith("--")]

    if not args or args[0] == "--latest":
        rd = _latest_report()
    else:
        rd = Path(args[0])

    pdf = build(rd, compose=compose, regenerate=regenerate)
    print(pdf)
