from optimizer_bench.anomalies import detect_anomalies, has_errors


def test_no_assignments_error():
    anomalies = detect_anomalies(
        "local",
        {"assign_count": 0},
        {"ready_total_in_pool": 5, "assign_persisted": 0},
        expected_orders=8,
    )
    assert has_errors(anomalies)
    assert any(a.id == "no_assignments" for a in anomalies)


def test_clean_run_no_errors():
    anomalies = detect_anomalies(
        "random",
        {"assign_count": 8, "unassigned_count": 0},
        None,
        expected_orders=8,
    )
    assert not has_errors(anomalies)
