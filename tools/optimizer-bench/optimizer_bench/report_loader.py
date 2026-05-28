"""Carga y descubrimiento de carpetas de reporte optimizer-bench."""

from __future__ import annotations

import json
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List, Optional


@dataclass
class BenchReport:
    path: Path
    manifest: Dict[str, Any] = field(default_factory=dict)
    summary: List[Dict[str, Any]] = field(default_factory=list)
    anomalies: List[Dict[str, Any]] = field(default_factory=list)

    @property
    def name(self) -> str:
        return self.path.name

    @property
    def exit_code(self) -> Optional[int]:
        code = self.manifest.get("exit_code")
        return int(code) if code is not None else None

    @property
    def scenario(self) -> str:
        return str(self.manifest.get("scenario", "?"))

    @property
    def profiles(self) -> List[str]:
        return list(self.manifest.get("profiles") or [])

    def duration_seconds(self) -> Optional[float]:
        start = self.manifest.get("started_at")
        end = self.manifest.get("finished_at")
        if not start or not end:
            return None
        try:
            t0 = datetime.fromisoformat(str(start).replace("Z", "+00:00"))
            t1 = datetime.fromisoformat(str(end).replace("Z", "+00:00"))
            return (t1 - t0).total_seconds()
        except ValueError:
            return None

    def list_runs(self) -> List[tuple[str, str, Path]]:
        """(perfil, estrategia, path.json)"""
        runs_dir = self.path / "runs"
        if not runs_dir.is_dir():
            return []
        out: List[tuple[str, str, Path]] = []
        for profile_dir in sorted(runs_dir.iterdir()):
            if not profile_dir.is_dir():
                continue
            for json_file in sorted(profile_dir.glob("*.json")):
                out.append((profile_dir.name, json_file.stem, json_file))
        return out

    def load_run(self, profile: str, strategy: str) -> Dict[str, Any]:
        path = self.path / "runs" / profile / f"{strategy}.json"
        return json.loads(path.read_text(encoding="utf-8"))


def _report_dirs(reports_root: Path) -> List[Path]:
    if not reports_root.is_dir():
        return []
    dirs: List[Path] = []
    for child in reports_root.iterdir():
        if not child.is_dir():
            continue
        if (child / "summary.json").is_file() or (child / "manifest.json").is_file():
            dirs.append(child)
    dirs.sort(key=lambda p: p.stat().st_mtime, reverse=True)
    return dirs


def latest_report_dir(reports_root: Path) -> Optional[Path]:
    """Carpeta del reporte más reciente (por fecha de modificación)."""
    dirs = _report_dirs(reports_root)
    return dirs[0] if dirs else None


def discover_reports(reports_root: Path) -> List[BenchReport]:
    return [load_report(path) for path in _report_dirs(reports_root)]


def load_report(report_dir: Path) -> BenchReport:
    report_dir = report_dir.resolve()
    manifest: Dict[str, Any] = {}
    summary: List[Dict[str, Any]] = []
    anomalies: List[Dict[str, Any]] = []

    manifest_path = report_dir / "manifest.json"
    if manifest_path.is_file():
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))

    summary_path = report_dir / "summary.json"
    if summary_path.is_file():
        summary = json.loads(summary_path.read_text(encoding="utf-8"))

    anomalies_path = report_dir / "anomalies.json"
    if anomalies_path.is_file():
        raw = json.loads(anomalies_path.read_text(encoding="utf-8"))
        anomalies = raw if isinstance(raw, list) else []

    return BenchReport(
        path=report_dir,
        manifest=manifest,
        summary=summary,
        anomalies=anomalies,
    )


def load_events(report: BenchReport, limit: int = 200) -> List[Dict[str, Any]]:
    path = report.path / "events.jsonl"
    if not path.is_file():
        return []
    rows: List[Dict[str, Any]] = []
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line:
            continue
        try:
            rows.append(json.loads(line))
        except json.JSONDecodeError:
            continue
    return rows[-limit:]
