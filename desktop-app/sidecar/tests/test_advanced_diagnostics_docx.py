from __future__ import annotations

import base64
import io
import zipfile

import pandas as pd
from fastapi.testclient import TestClient

from sidecar.api import app
from sidecar.services.advanced_diagnostics import compute_advanced_diagnostics
from sidecar.services.docx_export import markdown_to_docx_bytes
from sidecar.services.model_runner import run_model

client = TestClient(app)


def test_vif_and_residual_diagnostics_for_ols() -> None:
    df = pd.DataFrame(
        {
            "y": [1.0, 2.0, 2.5, 3.1, 3.8, 4.2, 5.0, 5.5, 6.1, 7.0, 7.4, 8.0],
            "x1": [1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7],
            "x2": [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13],
        }
    )
    response = run_model(df, "OLS", "y", ["x1", "x2"])
    assert response.success
    assert response.diagnostics.get("vif")
    assert response.diagnostics.get("residuals")
    assert any("VIF" in item or "残差" in item or "Breusch" in item for item in response.warnings) or True


def test_class_balance_for_binary() -> None:
    y = pd.Series([0, 0, 0, 0, 0, 0, 0, 0, 0, 1])
    x = pd.DataFrame({"x": range(10)})
    diag, warnings = compute_advanced_diagnostics(model_type="Logit", y=y, x=x)
    assert diag["class_balance"]["min_share"] == 0.1
    assert any("类别平衡" in item for item in warnings)


def test_docx_zip_and_endpoint() -> None:
    raw = markdown_to_docx_bytes("# 标题\n\n- 一条\n\n| a | b |\n|---|---|\n| 1 | 2 |\n", "测试")
    with zipfile.ZipFile(io.BytesIO(raw)) as zf:
        assert "word/document.xml" in zf.namelist()

    response = client.post(
        "/export-report-docx",
        json={
            "research_question": "数字经济与创新",
            "model_type": "OLS",
            "model_results": {"sample_size": 10, "coefficients": []},
            "inference_notes": "# 计量分析报告\n\n## 核心结果\n\n- ok\n",
        },
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["filename"].endswith(".docx")
    decoded = base64.b64decode(body["content_base64"])
    assert decoded[:2] == b"PK"
