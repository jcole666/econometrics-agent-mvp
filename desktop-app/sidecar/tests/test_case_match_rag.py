from __future__ import annotations

from fastapi.testclient import TestClient

from sidecar.api import app
from sidecar.schemas import InferVariablesResponse
from sidecar.services.case_match_rag import (
    assert_catalog_case_coverage,
    match_cases,
    merge_apply_with_infer,
)
from sidecar.services.model_guide_rag import retrieve_model_guide
from sidecar.services.variable_inferrer import infer_variables
from sidecar.schemas import ColumnInfo, InferVariablesRequest


client = TestClient(app)


def test_catalog_case_coverage() -> None:
    assert_catalog_case_coverage()


def test_match_did_and_rdd_top() -> None:
    did = match_cases(
        "政策试点双重差分评估就业",
        columns=["y", "treat", "year", "id", "x1"],
        model_id="DID",
        top_k=3,
    )
    assert did["status"] == "ok"
    assert did["matches"]
    assert did["matches"][0]["model_id"] == "DID"
    assert isinstance(did["matches"][0]["study"], dict)
    assert did["apply_payload"] is not None
    assert did["matches"][0]["similarity"] == 1.0
    assert did.get("llm_context")

    rdd = match_cases(
        "用断点回归评估分数线对成绩的影响",
        columns=["考试分数", "成绩", "x1"],
        model_id="RDD",
        top_k=3,
    )
    assert rdd["status"] == "ok"
    assert rdd["matches"][0]["model_id"] == "RDD"
    assert rdd["apply_payload"]["running_variable"] == "考试分数"


def test_table_only_similarity_ranks_cases() -> None:
    """读表格列名即可与案例库比相似度，不一定要有研究问题。"""
    hit = match_cases(
        "",
        columns=["考试分数", "成绩", "treat", "year", "id"],
        top_k=5,
        structure_hints={"panel_hint": True, "column_tokens": ["考试分数", "成绩", "year", "id"]},
    )
    assert hit["status"] == "ok"
    assert len(hit["matches"]) >= 2
    sims = [float(m["similarity"]) for m in hit["matches"]]
    assert sims[0] == 1.0
    assert sims == sorted(sims, reverse=True)
    assert "本地案例库相似度检索结果" in (hit.get("llm_context") or "")


def test_cases_match_http_ok() -> None:
    response = client.post(
        "/cases/match",
        json={
            "research_question": "最低工资政策双重差分",
            "columns": ["employment", "treat", "year", "store"],
            "model_id": "DID",
        },
    )
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["matches"]
    assert body["matches"][0]["case_id"]
    assert isinstance(body["matches"][0]["study"], dict)


def test_infer_running_hints_and_merge() -> None:
    req = InferVariablesRequest(
        research_question="断点回归看分数线效应",
        columns=[
            ColumnInfo(name="考试分数"),
            ColumnInfo(name="成绩"),
            ColumnInfo(name="x1"),
        ],
        model_id="RDD",
        merge_case_match=False,
    )
    inferred = infer_variables(req)
    assert inferred.running_variable == "考试分数"
    assert inferred.hints
    assert any("断点" in h or "执行" in h for h in inferred.hints)

    matched = match_cases(req.research_question, ["考试分数", "成绩", "x1"], model_id="RDD")
    merged = merge_apply_with_infer(matched["apply_payload"], inferred)
    assert merged.matched_case_id
    assert merged.running_variable == "考试分数"


def test_guide_related_cases_and_no_doi() -> None:
    guide = retrieve_model_guide("RDD")
    assert guide["status"] == "ok"
    assert guide.get("related_cases")
    assert guide.get("detailed_explanation") or guide["sections"].get("detailed_explanation")
    joined = " ".join(guide.get("citations") or []).lower()
    assert "doi.org" not in joined
