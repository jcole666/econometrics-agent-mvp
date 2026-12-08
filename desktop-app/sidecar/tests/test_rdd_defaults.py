"""RDD 默认带宽与推荐文案的口径，防止文档和实现再次漂移。"""

from __future__ import annotations

import numpy as np
import pandas as pd

from sidecar.schemas import ModelRequest
from sidecar.services.model_runner import run_model
from sidecar.services.model_selector import select_model


def _rdd_frame() -> tuple[pd.DataFrame, float]:
    rng = np.random.default_rng(5)
    score = rng.uniform(300, 700, 600)
    outcome = 0.3 + 0.25 * (score >= 500) + rng.normal(0, 0.05, 600)
    return pd.DataFrame({"分数": score, "结果": outcome}), float(score.std(ddof=1))


def test_rdd_default_bandwidth_is_half_sd() -> None:
    frame, sd = _rdd_frame()
    result = run_model(
        frame,
        model_type="RDD",
        dependent_variable="结果",
        independent_variables=[],
        running_variable="分数",
        cutoff=500,
    )

    assert result.success
    expected = f"带宽={0.5 * sd:g}"
    assert any(expected in item for item in result.warnings)
    assert any("默认 0.5×SD" in item for item in result.warnings)


def test_rdd_user_bandwidth_is_labelled() -> None:
    frame, _ = _rdd_frame()
    result = run_model(
        frame,
        model_type="RDD",
        dependent_variable="结果",
        independent_variables=[],
        running_variable="分数",
        cutoff=500,
        bandwidth=120,
    )

    assert result.success
    assert any("带宽=120（用户指定）" in item for item in result.warnings)


def test_rdd_default_bandwidth_still_recovers_jump() -> None:
    frame, _ = _rdd_frame()
    result = run_model(
        frame,
        model_type="RDD",
        dependent_variable="结果",
        independent_variables=[],
        running_variable="分数",
        cutoff=500,
    )

    jump = next(item for item in result.results.coefficients if item.variable == "above")
    assert abs((jump.coefficient or 0) - 0.25) < 0.08


def test_recommendations_do_not_claim_executed_models_are_planned() -> None:
    cases = [
        "用模糊断点估计录取线对入学的影响",
        "交错 DID 评估分批试点政策",
        "动态面板 GMM 估计",
        "合成控制法评估政策",
        "空间计量看溢出",
        "高维控制用 doubleml",
        "样本选择 heckman",
        "倾向得分匹配",
        "归并数据 tobit",
        "计数 过度分散 负二项",
        "分位数回归 中位数",
    ]
    for question in cases:
        model, reason, _ = select_model(ModelRequest(research_question=question, columns=["y", "x"]))
        assert "规划中" not in reason, f"{model} 仍说规划中：{reason}"
        assert "仅模板" not in reason, f"{model} 仍说仅模板：{reason}"
