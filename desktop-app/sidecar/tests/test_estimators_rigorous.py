from __future__ import annotations

import numpy as np
import pandas as pd

from sidecar.services.estimators_rigorous import (
    density_discontinuity_pvalue,
    run_psm_att,
    run_staggered_cs,
    run_synthetic_control,
    run_tobit_mle,
)
from sidecar.services.model_guide_rag import retrieve_model_guide
from sidecar.services.model_runner import run_model


def test_guide_import_ok() -> None:
    guide = retrieve_model_guide("DID")
    assert guide["status"] == "ok"
    assert guide["related_cases"] is not None


def test_tobit_mle_has_se() -> None:
    rng = np.random.default_rng(0)
    n = 400
    x = rng.normal(size=n)
    y_star = 0.5 + 0.8 * x + rng.normal(scale=0.7, size=n)
    y = np.clip(y_star, 0, None)
    df = pd.DataFrame({"y": y, "x": x})
    result, warnings, diag = run_tobit_mle(df, "y", ["x"], [])
    assert result.coefficients
    assert any(c.std_error is not None for c in result.coefficients)
    assert diag["censor_share"] > 0.05


def test_scm_convex_weights() -> None:
    rows = []
    for t in range(1, 11):
        rows.append({"id": "T", "year": t, "treat": 1, "y": 10 + 0.2 * t + (3 if t >= 7 else 0)})
        for j in range(5):
            rows.append({"id": f"D{j}", "year": t, "treat": 0, "y": 9.5 + 0.2 * t + 0.1 * j})
    df = pd.DataFrame(rows)
    result, warnings, diag = run_synthetic_control(df, "y", "id", "year", "treat", 7)
    assert abs(sum(diag["weights"].values()) - 1.0) < 1e-5
    assert all(v >= -1e-9 for v in diag["weights"].values())
    assert any("凸组合" in w for w in warnings)
    assert result.coefficients[0].coefficient is not None


def test_staggered_cs_runs() -> None:
    rows = []
    for e in range(12):
        g = 2019 if e < 4 else (2020 if e < 8 else np.nan)
        for t in range(2017, 2022):
            treat_effect = 2.0 if (isinstance(g, float) and not np.isnan(g) and t >= g) else 0.0
            rows.append(
                {
                    "id": e,
                    "year": t,
                    "adopt": g if not (isinstance(g, float) and np.isnan(g)) else 0,
                    "y": 5 + 0.1 * e + 0.2 * t + treat_effect,
                }
            )
    df = pd.DataFrame(rows)
    # never treated: adopt=0 -> map to nan in CS via adopt_map (vals>0 only)
    result, warnings, diag = run_staggered_cs(df, "y", [], "id", "year", "adopt")
    assert diag["n_cells"] >= 1
    assert result.coefficients[0].variable == "ATT_overall"


def test_psm_bootstrap_se() -> None:
    rng = np.random.default_rng(1)
    n = 300
    x = rng.normal(size=n)
    ps = 1 / (1 + np.exp(-(0.2 + 0.8 * x)))
    d = (rng.uniform(size=n) < ps).astype(int)
    y = 1.0 * d + 0.5 * x + rng.normal(size=n)
    df = pd.DataFrame({"y": y, "d": d, "x": x})
    result, warnings, diag = run_psm_att(df, "y", ["x"], "d")
    att = next(c for c in result.coefficients if c.variable == "ATT")
    assert att.std_error is not None and att.std_error > 0
    assert diag["n_matched"] >= 5


def test_density_p_value() -> None:
    rng = np.random.default_rng(2)
    left = rng.uniform(-1, 0, 200)
    right = rng.uniform(0, 1, 80)
    p = density_discontinuity_pvalue(np.concatenate([left, right]), 0.0, 0.5)
    assert p is not None


def test_run_model_event_study_path() -> None:
    rows = []
    for e in range(10):
        treated = 1 if e >= 5 else 0
        for t in range(2016, 2023):
            rel = t - 2019
            tau = treated * (0.0 if rel < 0 else 1.5)
            rows.append({"id": e, "year": t, "treat": treated, "y": 3 + 0.1 * e + 0.05 * t + tau})
    df = pd.DataFrame(rows)
    out = run_model(
        df,
        "Event Study",
        "y",
        [],
        entity_column="id",
        time_column="year",
        treatment_column="treat",
        policy_period=2019,
    )
    assert out.success, out.error
