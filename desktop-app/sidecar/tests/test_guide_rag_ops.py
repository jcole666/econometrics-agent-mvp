from __future__ import annotations

from sidecar.services.did_skill import run_did_identification
from sidecar.services.model_guide_rag import compute_missing_checks, guide_context_for_llm
from sidecar.services.report_generator import generate_markdown_report
from sidecar.services.rdd_skill import run_rdd_identification
from sidecar.schemas import ReportRequest


def test_guide_context_for_llm_mentions_required_tests() -> None:
    text = guide_context_for_llm("DID")
    assert "本地模型指南" in text
    assert "必报检验" in text or "适用前提" in text
    assert "citations:" in text


def test_missing_checks_detect_uncovered_items() -> None:
    missing = compute_missing_checks("DID", diagnostics={}, warnings=[])
    assert isinstance(missing, list)
    assert missing  # DID guide has required tests


def test_report_includes_missing_checks_appendix() -> None:
    report = generate_markdown_report(
        ReportRequest(
            research_question="政策是否提升创新？",
            model_type="DID",
            model_results={"sample_size": 100, "coefficients": []},
            warnings=[],
        )
    )
    assert "尚未覆盖的检验" in report.markdown or "建模提醒" in report.markdown


def test_did_and_rdd_skills_safe() -> None:
    did = run_did_identification("交错政策试点对就业的影响", ["处理"], "面板")
    rdd = run_rdd_identification("高考分数线断点对入学的影响", ["分数"], "RDD")
    assert did["status"] == "ok"
    assert rdd["status"] == "ok"
    assert "doi" not in did["markdown"].lower()
    assert "doi" not in rdd["markdown"].lower()
