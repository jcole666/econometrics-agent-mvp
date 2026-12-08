"""断点扫描自检：真断点、双阈值、纯噪声、无因变量时的结构筛查。"""

from __future__ import annotations

import numpy as np
import pandas as pd

from sidecar.services.rdd_scan import scan_rdd_candidates


def test_single_threshold_recovers_cutoff() -> None:
    rng = np.random.default_rng(20261208)
    n = 4000
    score = np.clip(rng.normal(60, 12, n), 0, 100)
    outcome = 0.01 * score + 0.25 * (score >= 60) + rng.normal(0, 0.08, n)
    result = scan_rdd_candidates(pd.DataFrame({"score": score, "innovation": outcome}), "innovation")

    assert result["status"] == "ok"
    assert result["candidates"]
    best = result["candidates"][0]
    assert best["running_column"] == "score"
    assert abs(best["cutoff"] - 60) <= 1.0
    assert abs(best["jump"] - 0.25) / 0.25 <= 0.10
    assert best["p_adjusted"] < 0.05
    assert best["recommended"] is False
    assert best["needs_institutional_check"] is True
    assert "density_p" in best
    assert best["bandwidth_rule"]


def test_two_thresholds_both_reported() -> None:
    rng = np.random.default_rng(20261208)
    n = 4000
    score = rng.uniform(0, 100, n)
    outcome = 0.01 * score + 0.25 * (score >= 60) + 0.35 * (score >= 90) + rng.normal(0, 0.08, n)
    result = scan_rdd_candidates(pd.DataFrame({"score": score, "innovation": outcome}), "innovation")
    found = [(item["cutoff"], item["jump"]) for item in result["candidates"]]

    assert any(abs(cutoff - 60) <= 1.5 and abs(jump - 0.25) <= 0.05 for cutoff, jump in found)
    assert any(abs(cutoff - 90) <= 1.5 and abs(jump - 0.35) <= 0.07 for cutoff, jump in found)


def test_noise_returns_not_found() -> None:
    rng = np.random.default_rng(7)
    n = 4000
    score = np.clip(rng.normal(60, 12, n), 0, 100)
    result = scan_rdd_candidates(pd.DataFrame({"score": score, "innovation": rng.normal(0, 1, n)}), "innovation")

    assert result["status"] == "none_found"
    assert result["message"] == "未发现"
    assert result["candidates"] == []


def test_structural_scan_without_outcome() -> None:
    rng = np.random.default_rng(11)
    score = np.concatenate([rng.normal(58, 10, 1200), np.full(160, 60.0), rng.uniform(60, 60.5, 120)])
    result = scan_rdd_candidates(pd.DataFrame({"score": score}), None)

    assert result["status"] == "structural_only"
    assert result["candidates"] == []
    assert any(abs(item["cutoff"] - 60) < 2 for item in result["structural_candidates"])
    assert "尚未检验跳跃显著性" in result["message"]


def test_time_column_is_skipped_and_small_sample_still_runs() -> None:
    rng = np.random.default_rng(3)
    n = 120
    frame = pd.DataFrame(
        {
            "year": np.repeat(np.arange(2010, 2022), 10),
            "score": np.clip(rng.normal(60, 8, n), 0, 100),
            "innovation": rng.normal(size=n),
        }
    )
    result = scan_rdd_candidates(frame, "innovation", columns=["year", "score"])

    assert result["status"] in {"ok", "none_found"}
    assert any(item["column"] == "year" for item in result["skipped_columns"])
    assert "score" in result["scanned_columns"]
