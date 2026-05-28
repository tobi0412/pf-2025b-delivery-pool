"""Tests de carga de reportes."""

from __future__ import annotations

import json
from pathlib import Path

from optimizer_bench.report_loader import discover_reports, latest_report_dir, load_report


def test_load_report_from_fixture(tmp_path: Path) -> None:
    report_dir = tmp_path / "20260101T120000-demo"
    report_dir.mkdir()
    (report_dir / "manifest.json").write_text(
        json.dumps({"scenario": "demo", "exit_code": 0, "profiles": ["balanceado"]}),
        encoding="utf-8",
    )
    (report_dir / "summary.json").write_text(
        json.dumps([{"profile": "balanceado", "strategy": "local", "assign_count": 8}]),
        encoding="utf-8",
    )
    (report_dir / "anomalies.json").write_text("[]", encoding="utf-8")

    report = load_report(report_dir)
    assert report.scenario == "demo"
    assert report.exit_code == 0
    assert len(report.summary) == 1

    found = discover_reports(tmp_path)
    assert len(found) == 1
    assert found[0].name == report_dir.name
    assert latest_report_dir(tmp_path) == report_dir
