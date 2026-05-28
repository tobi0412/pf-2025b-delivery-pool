import os

import pytest

from optimizer_bench.env import api_base_url, load_bench_env
from optimizer_bench.safety import assert_no_supabase_env, validate_api_base_url


def test_validate_localhost_ok():
    validate_api_base_url("http://localhost:8080")


def test_validate_blocks_supabase_host():
    with pytest.raises(SystemExit):
        validate_api_base_url("https://xyz.supabase.co")


def test_load_bench_env_example_file():
    root = os.path.join(os.path.dirname(__file__), "..")
    example = os.path.join(root, ".env.example")
    assert os.path.isfile(example)
    load_bench_env()


def test_api_base_url_default_without_env_file(monkeypatch):
    monkeypatch.delenv("API_BASE_URL", raising=False)
    # Sin .env real cargado en CI: default localhost
    url = api_base_url()
    assert url.startswith("http")


def test_assert_no_supabase_env():
    os.environ["FOO"] = "bar"
    assert_no_supabase_env()
    os.environ["TEST_SUPABASE_URL"] = "x"
    try:
        with pytest.raises(SystemExit):
            assert_no_supabase_env()
    finally:
        del os.environ["TEST_SUPABASE_URL"]
