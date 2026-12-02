from __future__ import annotations

import base64
import json
from pathlib import Path

import pandas as pd
import pytest

from sidecar.schemas import VariableDictEntry
from sidecar.services.checkpoint_batch import create_checkpoint, submit_batch
from sidecar.services.iv_skill import IV_FOOTER, run_iv_identification
from sidecar.services.model_catalog import executed_model_ids
from sidecar.services.model_guide_rag import retrieve_model_guide
from sidecar.services.model_runner import run_model
from sidecar.services.rdd_scan import scan_rdd_candidates
from sidecar.services import project_store

ROOT = Path(__file__).resolve().parents[3]
DOCS = ROOT / "docs" / "expert-round-2026-12"


def test_unit_display_pending_until_confirmed():
    entry = VariableDictEntry(column="gdp", unit="万元", confirmed=False)
    assert entry.unit_display() == "待核"
    entry2 = VariableDictEntry(column="gdp", unit="万元", confirmed=True)
    assert entry2.unit_display() == "万元"


def test_guides_rag_ok_and_not_found():
    ok = retrieve_model_guide("DID")
    assert ok["status"] == "ok"
    for key in ("assumptions", "required_tests", "result_card", "report_writing"):
        assert key in ok["sections"]
        assert ok["sections"][key].strip()
    assert ok["assumptions"] and ok["required_tests"]
    missing = retrieve_model_guide("TotallyFakeModel")
    assert missing["status"] == "not_found"


def test_all_catalog_models_have_full_guides():
    from sidecar.services.model_catalog import MODEL_CATALOG

    required = ("assumptions", "required_tests", "result_card", "report_writing")
    for item in MODEL_CATALOG:
        guide = retrieve_model_guide(item["id"])
        assert guide["status"] == "ok", item["id"]
        for key in required:
            assert (guide["sections"].get(key) or "").strip(), f"{item['id']} missing {key}"
        joined = " ".join(guide.get("citations") or []).lower()
        assert "doi.org" not in joined and "10." not in joined


def test_rdd_scan_with_jump_and_none(tmp_path, monkeypatch):
    jump = pd.read_csv(DOCS / "04-rdd-candidates" / "fixtures" / "rdd-scan" / "with-jump" / "data.csv")
    none = pd.read_csv(DOCS / "04-rdd-candidates" / "fixtures" / "rdd-scan" / "no-jump" / "data.csv")
    hit = scan_rdd_candidates(jump, "y", columns=["running"], alpha=0.05, min_side_n=15)
    assert hit["status"] == "ok"
    assert hit["candidates"]
    miss = scan_rdd_candidates(none, "y", columns=["running"], alpha=0.01, min_side_n=30)
    assert miss["status"] == "none_found"
    assert miss["message"] == "未发现"


def test_iv_skill_footer_and_no_doi():
    card = run_iv_identification("数字经济如何影响创新？是否存在内生性与工具变量？", ["数字经济发展指数"])
    assert IV_FOOTER in card["markdown"]
    assert "doi" not in card["markdown"].lower()
    assert card["card"]["promises_validated_iv"] is False
    assert "第一层：内生性诊断" in card["markdown"]
    assert "识别策略卡" in card["markdown"]
    assert card["card"]["layer2_strategies"]
    assert "instrument_type" in card["card"]["layer2_strategies"][0]


def test_checkpoint_batch_parallel(tmp_path, monkeypatch):
    from sidecar.services.checkpoint_batch import compare_batch, export_batch

    monkeypatch.setenv("XIAOJI_PROJECT_DATA_DIR", str(tmp_path))
    df = pd.DataFrame(
        {
            "y": [1.0, 2.0, 2.5, 3.1, 3.8, 4.2, 5.0, 5.5, 6.1, 6.8],
            "x1": [0.2, 0.4, 0.5, 0.7, 0.8, 1.0, 1.1, 1.3, 1.4, 1.6],
            "x2": [1, 0, 1, 0, 1, 0, 1, 0, 1, 0],
        }
    )
    cp = create_checkpoint(
        project_id="demo",
        dataset_id="demo_batch",
        dataset_hash="h1",
        research_question="x1 对 y 的影响",
    )
    batch = submit_batch(
        checkpoint_id=cp.checkpoint_id,
        intent="exploratory",
        specs=[
            {"spec_id": "s1", "model": "OLS", "y": "y", "x": ["x1"], "controls": []},
            {"spec_id": "s2", "model": "OLS", "y": "y", "x": ["x1", "x2"], "controls": []},
        ],
        df=df,
        max_workers=2,
    )
    assert batch.spec_count == 2
    assert batch.expected_false_positives == pytest.approx(0.1)
    assert batch.status in {"completed", "partial"}
    assert all(spec.run_id for spec in batch.specs if spec.status == "completed")
    compared = compare_batch(batch)
    assert compared["batch_id"] == batch.batch_id
    assert len(compared["rows"]) == 2
    exported = export_batch(batch)
    assert exported["export_version"] == 1
    assert exported["compare"]["rows"]


def test_spatial_and_catalog_executed():
    assert {"SpatialLag", "SpatialError", "DoubleML-PLR", "DoubleML-IRM"} <= executed_model_ids()
    spat = pd.read_csv(DOCS / "03-models" / "spatial-lag" / "golden" / "data.csv")
    edges = pd.read_csv(DOCS / "03-models" / "spatial-lag" / "golden" / "weights_edges.csv")
    weights = {"edges": edges.to_dict(orient="records")}
    result = run_model(
        spat,
        "SpatialLag",
        "y",
        ["x1"],
        spatial_weights=weights,
    )
    assert result.success
    assert result.execution_status == "executed"


@pytest.mark.skipif(
    __import__("importlib").util.find_spec("doubleml") is None,
    reason="doubleml not installed",
)
def test_doubleml_plr_golden():
    df = pd.read_csv(DOCS / "03-models" / "doubleml-plr" / "golden" / "data.csv")
    expected = json.loads((DOCS / "03-models" / "doubleml-plr" / "golden" / "expected.json").read_text(encoding="utf-8"))
    result = run_model(
        df,
        "DoubleML-PLR",
        "y",
        ["x0", "x1", "x2", "x3", "x4"],
        treatment_column="treat",
        doubleml_learner="lasso_cv",
        doubleml_n_folds=3,
    )
    assert result.success
    coef = next(c for c in result.results.coefficients if c.variable == "treat")
    assert coef.coefficient is not None
    if expected["sign"] == "positive":
        assert coef.coefficient > 0
    assert abs(coef.coefficient - expected["approx_value"]) < expected["tol"]


def test_did_golden_sign():
    df = pd.read_csv(DOCS / "03-models" / "did" / "golden" / "data.csv")
    expected = json.loads((DOCS / "03-models" / "did" / "golden" / "expected.json").read_text(encoding="utf-8"))
    result = run_model(
        df,
        "DID",
        "y",
        ["x1"],
        entity_column="entity",
        time_column="year",
        treatment_column="treat",
        policy_period=2020,
    )
    assert result.success
    coef = next(c for c in result.results.coefficients if c.variable == "did")
    assert coef.coefficient is not None and coef.coefficient > 0
    assert abs(coef.coefficient - expected["approx_value"]) < expected["tol"]
