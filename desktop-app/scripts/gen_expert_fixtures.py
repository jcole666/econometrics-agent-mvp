"""Generate expert-round golden/RDD/RAG fixtures (synthetic, no external data)."""

from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[2]
DOCS = ROOT / "docs" / "expert-round-2026-12"
GUIDES = ROOT / "desktop-app" / "sidecar" / "model_guides"
RAG = DOCS / "03-models" / "rag-corpus"
RAG_FIX = DOCS / "03-models" / "rag-fixtures"


def _write_json(path: Path, payload: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")


def main() -> None:
    rng = np.random.default_rng(42)
    RAG.mkdir(parents=True, exist_ok=True)
    RAG_FIX.mkdir(parents=True, exist_ok=True)

    # DID
    years = [2018, 2019, 2020, 2021, 2022]
    rows = []
    for i in range(40):
        treated = 1 if i < 20 else 0
        for y in years:
            post = 1 if y >= 2020 else 0
            base = 2 + 0.1 * (y - 2018) + 0.4 * treated
            yv = base + 1.2 * treated * post + rng.normal(0, 0.35)
            rows.append(
                {
                    "entity": f"u{i}",
                    "year": y,
                    "treat": treated,
                    "y": yv,
                    "x1": float(rng.normal()),
                    "x2": float(rng.normal()),
                }
            )
    did = pd.DataFrame(rows)
    did_dir = DOCS / "03-models" / "did" / "golden"
    did_dir.mkdir(parents=True, exist_ok=True)
    did.to_csv(did_dir / "data.csv", index=False)
    _write_json(
        did_dir / "expected.json",
        {
            "model": "DID",
            "focus_coef": "did",
            "sign": "positive",
            "approx_value": 1.2,
            "tol": 0.4,
            "n_obs": len(did),
        },
    )

    # RDD golden + scan
    n = 400
    rv = rng.uniform(-2, 2, n)
    above = (rv >= 0).astype(float)
    y = 1.0 + 0.5 * rv + 2.0 * above + rng.normal(0, 0.4, n)
    rdd = pd.DataFrame({"running": rv, "y": y, "x1": rng.normal(size=n)})
    rdd_dir = DOCS / "03-models" / "rdd" / "golden"
    rdd_dir.mkdir(parents=True, exist_ok=True)
    rdd.to_csv(rdd_dir / "data.csv", index=False)
    _write_json(
        rdd_dir / "expected.json",
        {
            "model": "RDD",
            "focus_coef": "above",
            "sign": "positive",
            "approx_value": 2.0,
            "tol": 0.6,
            "cutoff": 0.0,
        },
    )

    scan_jump = DOCS / "04-rdd-candidates" / "fixtures" / "rdd-scan" / "with-jump"
    scan_none = DOCS / "04-rdd-candidates" / "fixtures" / "rdd-scan" / "no-jump"
    scan_jump.mkdir(parents=True, exist_ok=True)
    scan_none.mkdir(parents=True, exist_ok=True)
    rdd.to_csv(scan_jump / "data.csv", index=False)
    rv2 = rng.uniform(-2, 2, n)
    y2 = 1.0 + 0.8 * rv2 + rng.normal(0, 0.35, n)
    pd.DataFrame({"running": rv2, "y": y2, "noise": rng.normal(size=n)}).to_csv(
        scan_none / "data.csv", index=False
    )
    _write_json(
        scan_jump / "expected.json",
        {
            "status": "ok",
            "min_candidates": 1,
            "running_column": "running",
            "approx_cutoff": 0.0,
            "tol_cutoff": 0.35,
        },
    )
    _write_json(scan_none / "expected.json", {"status": "none_found", "message": "未发现"})

    # IV
    n = 300
    z = rng.normal(size=n)
    u = rng.normal(size=n)
    endog = 0.8 * z + 0.6 * u + rng.normal(0, 0.3, n)
    y = 1.5 * endog + u + rng.normal(0, 0.3, n)
    iv = pd.DataFrame({"y": y, "endog": endog, "z": z, "x1": rng.normal(size=n)})
    iv_dir = DOCS / "03-models" / "iv-2sls" / "golden"
    iv_dir.mkdir(parents=True, exist_ok=True)
    iv.to_csv(iv_dir / "data.csv", index=False)
    _write_json(
        iv_dir / "expected.json",
        {
            "model": "IV-2SLS",
            "focus_coef": "endog",
            "sign": "positive",
            "approx_value": 1.5,
            "tol": 0.5,
        },
    )

    # Probit
    n = 400
    x = rng.normal(size=n)
    lat = -0.2 + 1.1 * x + rng.normal(0, 1, n)
    y = (lat > 0).astype(int)
    probit = pd.DataFrame({"y": y, "x1": x, "x2": rng.normal(size=n)})
    probit_dir = DOCS / "03-models" / "probit" / "golden"
    probit_dir.mkdir(parents=True, exist_ok=True)
    probit.to_csv(probit_dir / "data.csv", index=False)
    _write_json(
        probit_dir / "expected.json",
        {
            "model": "Probit",
            "focus_coef": "x1",
            "sign": "positive",
            "approx_value": 1.1,
            "tol": 0.5,
        },
    )

    # Spatial
    m = 8
    n = m * m
    coords = np.array([(i // m, i % m) for i in range(n)], dtype=float)
    w = np.zeros((n, n))
    for i, (r, c) in enumerate(coords):
        for j, (rr, cc) in enumerate(coords):
            if abs(r - rr) + abs(c - cc) == 1:
                w[i, j] = 1
    rs = w.sum(1, keepdims=True)
    rs[rs == 0] = 1
    wn = w / rs
    x1 = rng.normal(size=n)
    rho = 0.45
    e = rng.normal(0, 0.4, n)
    xb = 0.5 + 1.2 * x1
    y = np.linalg.solve(np.eye(n) - rho * wn, xb + e)
    spat = pd.DataFrame({"id": np.arange(n), "y": y, "x1": x1, "row": coords[:, 0], "col": coords[:, 1]})
    edges = [{"i": i, "j": j} for i in range(n) for j in range(i + 1, n) if w[i, j] == 1]
    for name, yv, approx in [
        ("spatial-lag", y, 1.2),
        (
            "spatial-error",
            0.5
            + 1.0 * x1
            + np.linalg.solve(np.eye(n) - 0.5 * wn, rng.normal(0, 0.4, n)),
            1.0,
        ),
    ]:
        d = DOCS / "03-models" / name / "golden"
        d.mkdir(parents=True, exist_ok=True)
        frame = spat.copy()
        frame["y"] = yv
        frame.to_csv(d / "data.csv", index=False)
        pd.DataFrame(edges).to_csv(d / "weights_edges.csv", index=False)
        _write_json(
            d / "expected.json",
            {
                "model": "SpatialLag" if "lag" in name else "SpatialError",
                "focus_coef": "x1",
                "sign": "positive",
                "approx_value": approx,
                "tol": 0.6,
            },
        )

    # DoubleML
    n = 500
    xmat = rng.normal(size=(n, 5))
    treat = (xmat[:, 0] + rng.normal(0, 1, n) > 0).astype(float)
    y = 2.0 * treat + xmat[:, 0:3].sum(1) + rng.normal(0, 1, n)
    dml = pd.DataFrame({"y": y, "treat": treat, **{f"x{i}": xmat[:, i] for i in range(5)}})
    for name, model in [("doubleml-plr", "DoubleML-PLR"), ("doubleml-irm", "DoubleML-IRM")]:
        d = DOCS / "03-models" / name / "golden"
        d.mkdir(parents=True, exist_ok=True)
        dml.to_csv(d / "data.csv", index=False)
        _write_json(
            d / "expected.json",
            {
                "model": model,
                "focus_coef": "treat",
                "sign": "positive",
                "approx_value": 2.0,
                "tol": 0.8,
            },
        )

    (DOCS / "04-rdd-candidates" / "defaults-rdd-params.md").write_text(
        """# RDD 默认参数

| 参数 | 字段名 | 默认 | 允许范围 | 写入检查点 |
|---|---|---|---|---|
| 带宽 | `rdd_bandwidth` | running 列样本标准差 | >0；上限 = 变量全距 | 是 |
| 显著性水平 | `rdd_scan_alpha` | 0.05 | (0, 0.2] | 是 |
| 单侧最小 n | `rdd_min_side_n` | 20 | ≥5 | 是 |
| 核 | `rdd_kernel` | `triangular` | triangular / uniform | 是 |

## 断点扫描网格（本轮钉死）

对每个候选执行变量（数值列，且非 Y）：

1. 取该列有限值，去掉与 Y 同时缺失的行。
2. 候选 cutoff = 该列的 **10%、20%、…、90% 分位数**（共 9 个），若分位数彼此距离 < 1e-9 则去重。
3. 另加入 **等距网格**：`linspace(min, max, 11)` 的内点（去掉两端），与分位数合并去重。
4. 每个 cutoff 在带宽 = `std(running)`（不足则用 IQR/1.35）内，要求左右各至少 `rdd_min_side_n` 个观测，否则丢弃。
5. 用局部线性（左右各回归 `y ~ 1 + (r-c)`）估计跳跃 `jump = a_right - a_left`，用合并残差方差近似 `se`，双侧 p 值；`p < rdd_scan_alpha` 才入选。
6. 若无一入选：`status=none_found`，消息固定「未发现」。

UI：展示默认值，允许修改；改后的值进入检查点 `model_defaults` 与结果卡。
""",
        encoding="utf-8",
    )

    (DOCS / "03-models" / "rag-retrieval-spec.md").write_text(
        """# 模型选定后 RAG 检索规格

## 触发
用户（或推荐流程）选定某个 `model` 之后触发一次检索，用于填充：适用前提、必报检验、结果解释卡、报告写法。不替代真实估计。

## 语料
运行时只索引 `desktop-app/sidecar/model_guides/*.md`。文档镜像：`docs/expert-round-2026-12/03-models/rag-corpus/`。禁止临时上网抓文献。

## HTTP
`GET /models/guide/{model_id}`

## 返回字段
| 字段 | 说明 |
|---|---|
| status | `ok` / `not_found` |
| model | 目录 id |
| sections.assumptions / required_tests / result_card / report_writing | 本地章节正文 |
| citations[] | `文件名#字段` |
| message | not_found 时的固定降级句 |

`not_found` 固定文案：「资料库中未找到该模型的教学说明，请先补交 model guide，系统不编造。」

## 硬约束
- 数值系数、检验统计量只来自估计结果，RAG 不得冒充
- 不生成 DOI / 文献条目
- 与 IV skill 并存：识别策略走 skill，四件套走 RAG
""",
        encoding="utf-8",
    )

    if GUIDES.exists():
        for path in GUIDES.glob("*.md"):
            (RAG / path.name).write_text(path.read_text(encoding="utf-8"), encoding="utf-8")

    _write_json(
        RAG_FIX / "did-ok.json",
        {
            "query_model": "DID",
            "expect_status": "ok",
            "must_section_keys": [
                "assumptions",
                "required_tests",
                "result_card",
                "report_writing",
            ],
        },
    )
    _write_json(
        RAG_FIX / "not-found.json",
        {"query_model": "TotallyFakeModel", "expect_status": "not_found"},
    )
    print("generated fixtures under", DOCS)


if __name__ == "__main__":
    main()
