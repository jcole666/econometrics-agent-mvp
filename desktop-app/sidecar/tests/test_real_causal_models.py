from __future__ import annotations

import numpy as np
import pandas as pd

from sidecar.services.model_catalog import catalog_payload, executed_model_ids
from sidecar.services.model_guide_rag import retrieve_model_guide
from sidecar.services.model_runner import run_model


def test_catalog_has_executed_and_planned() -> None:
    payload = catalog_payload()
    assert payload["executed_count"] >= 20
    assert payload["planned_count"] == 0
    assert "DID" in executed_model_ids()
    for name in (
        "Negative Binomial",
        "Tobit",
        "Heckman",
        "PSM",
        "Event Study",
        "Staggered DID",
        "Synthetic Control",
        "Fuzzy RDD",
        "Quantile Regression",
        "GMM",
    ):
        assert name in executed_model_ids()


def test_guide_rag_returns_sections_for_did() -> None:
    guide = retrieve_model_guide("DID")
    assert guide["status"] == "ok"
    assert "assumptions" in guide["sections"]
    assert guide["citations"]


def test_guide_rag_unknown_model() -> None:
    guide = retrieve_model_guide("NotARealModel")
    assert guide["status"] == "not_found"


def test_did_recovers_effect() -> None:
    rng = np.random.default_rng(7)
    rows = []
    for city in range(1, 11):
        treated = 1 if city >= 6 else 0
        for year in range(2018, 2022):
            post = 1 if year >= 2020 else 0
            rows.append(
                {
                    "城市": f"C{city:02d}",
                    "年份": year,
                    "处理组": treated,
                    "创新指数": 20 + city * 0.5 + year * 0.2 + 6.0 * treated * post + rng.normal(0, 0.3),
                }
            )
    df = pd.DataFrame(rows)
    result = run_model(
        df,
        model_type="DID",
        dependent_variable="创新指数",
        independent_variables=[],
        entity_column="城市",
        time_column="年份",
        treatment_column="处理组",
        policy_period=2020,
    )
    assert result.success
    assert result.execution_status == "executed"
    did_coef = next(item for item in result.results.coefficients if item.variable == "did")
    assert abs((did_coef.coefficient or 0) - 6.0) < 0.8


def test_rdd_recovers_jump() -> None:
    rng = np.random.default_rng(11)
    scores = rng.uniform(300, 700, 800)
    y = 0.3 + 0.25 * (scores >= 500) + rng.normal(0, 0.05, 800)
    df = pd.DataFrame({"考试分数": scores, "录取率": y})
    result = run_model(
        df,
        model_type="RDD",
        dependent_variable="录取率",
        independent_variables=[],
        running_variable="考试分数",
        cutoff=500,
        bandwidth=120,
    )
    assert result.success
    jump = next(item for item in result.results.coefficients if item.variable == "above")
    assert abs((jump.coefficient or 0) - 0.25) < 0.08


def test_iv_runs() -> None:
    rng = np.random.default_rng(3)
    n = 400
    z = rng.normal(size=n)
    endog = 0.8 * z + rng.normal(scale=0.5, size=n)
    y = 1.5 * endog + rng.normal(scale=0.5, size=n)
    df = pd.DataFrame({"y": y, "x": endog, "z": z})
    result = run_model(
        df,
        model_type="IV-2SLS",
        dependent_variable="y",
        independent_variables=[],
        treatment_column="x",
        instrument_variable="z",
    )
    assert result.success
    coef = next(item for item in result.results.coefficients if item.variable == "x")
    assert abs((coef.coefficient or 0) - 1.5) < 0.25


def test_probit_and_poisson() -> None:
    rng = np.random.default_rng(5)
    n = 300
    x = rng.normal(size=n)
    latent = 0.2 + 0.8 * x + rng.normal(size=n)
    y_bin = (latent > 0).astype(int)
    y_count = rng.poisson(np.exp(0.1 + 0.3 * x))
    df = pd.DataFrame({"x": x, "y_bin": y_bin, "y_count": y_count})

    probit = run_model(df, "Probit", "y_bin", ["x"])
    assert probit.success
    poisson = run_model(df, "Poisson", "y_count", ["x"])
    assert poisson.success


def test_negative_binomial_and_quantile() -> None:
    rng = np.random.default_rng(9)
    x = rng.normal(size=200)
    y_nb = rng.negative_binomial(n=5, p=0.4, size=200)
    y_lin = 1.0 + 0.6 * x + rng.normal(0, 0.5, size=200)
    df = pd.DataFrame({"x": x, "y_nb": y_nb, "y_lin": y_lin})
    nb = run_model(df, "Negative Binomial", "y_nb", ["x"])
    assert nb.success
    qr = run_model(df, "Quantile Regression", "y_lin", ["x"], quantile=0.5)
    assert qr.success


def test_psm_att() -> None:
    rng = np.random.default_rng(1)
    x = rng.normal(size=120)
    p = 1 / (1 + np.exp(-(x)))
    treat = (rng.uniform(size=120) < p).astype(int)
    y = 2 + treat * 1.5 + x + rng.normal(0, 0.3, 120)
    df = pd.DataFrame({"y": y, "treat": treat, "x": x})
    out = run_model(df, "PSM", "y", ["x"], treatment_column="treat")
    assert out.success
    att = next(c for c in out.results.coefficients if c.variable == "ATT")
    assert att.coefficient is not None and att.coefficient > 0
