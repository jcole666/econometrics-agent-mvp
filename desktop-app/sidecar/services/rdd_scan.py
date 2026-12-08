"""数值列断点候选扫描：只做 Python 计算，不调用 LLM。

算法与交付的断点扫描技能对齐：局部线性（HC1）、按候选数做 Bonferroni 校正、
带宽默认 0.5×SD 并写明规则。找不到通过校正的跳跃时返回「未发现」，不挑一个最像的。

行数门槛比技能稿的 200 更宽：教学示例和既有夹具可以小于 200 行，只要两侧样本达到
``min_side_n``。样本偏少时在 ``notes`` 里说明，不把小样本直接当成没有断点。
"""

from __future__ import annotations

import math
import re
from typing import Any, Sequence

import numpy as np
import pandas as pd

from sidecar.services.estimators_rigorous import density_discontinuity_pvalue

MANIPULATION_NOTE = (
    "断点附近若密度显著不对称，存在操纵风险；扫描附带二项近似密度对称检验，"
    "正式论文仍建议报告完整 McCrary 或操控检验图。疑似堆积时需人工核实，不能写成已通过操纵检验。"
)

MIN_UNIQUE = 10
MAX_CUTOFFS = 120
TRIM = (0.05, 0.95)
ALPHA = 0.05
DEDUP_FRAC = 0.05
REFINE_POINTS = 11
REFINE_MIN_SPAN_FRAC = 0.02
PREFERRED_MIN_ROWS = 200
RUNNING_CN = ("分数", "评分", "得分", "成绩", "指标", "指数", "年龄", "人口", "规模", "排名", "门槛", "阈值")
RUNNING_EN = ("score", "grade", "rating", "index", "age", "population", "rank", "threshold")
EXCLUDE_CN = ("年份", "年度", "日期", "时间", "编号", "序号", "编码")
EXCLUDE_EN = ("year", "date", "month", "time", "code", "id", "no", "num")


def scan_rdd_candidates(
    df: pd.DataFrame,
    y_column: str | None,
    columns: list[str] | None = None,
    alpha: float = 0.05,
    min_side_n: int = 20,
    bandwidth: float | None = None,
    top: int = 3,
) -> dict[str, Any]:
    if y_column is not None and y_column not in df.columns:
        raise ValueError(f"结果变量不存在：{y_column}")
    alpha = float(alpha)
    if not (0 < alpha <= 0.2):
        raise ValueError("rdd_scan_alpha 须在 (0, 0.2]")
    min_side_n = max(5, int(min_side_n))
    min_rows = max(min_side_n * 2 + 5, 40)

    if columns is None:
        columns = [c for c in df.columns if c != y_column and pd.api.types.is_numeric_dtype(df[c])]

    scanned: list[str] = []
    skipped: list[dict[str, str]] = []
    structural: list[dict[str, Any]] = []
    candidates: list[dict[str, Any]] = []
    tested_total = 0

    for col in columns:
        if col == y_column or col not in df.columns:
            continue
        screen = _screen(df[col], col, min_rows)
        if not screen["ok"]:
            skipped.append({"column": col, "reason": screen["reason"]})
            continue
        scanned.append(col)

        x_all = pd.to_numeric(df[col], errors="coerce")
        if y_column is not None:
            sub = pd.DataFrame({"x": x_all, "y": pd.to_numeric(df[y_column], errors="coerce")}).dropna()
        else:
            sub = pd.DataFrame({"x": x_all}).dropna()
        if len(sub) < min_rows:
            skipped.append({"column": col, "reason": f"与结果变量配对后有效样本仅 {len(sub)}"})
            scanned.pop()
            continue

        x = sub["x"].to_numpy(dtype=float)
        yv = sub["y"].to_numpy(dtype=float) if y_column is not None else None
        h, h_rule = _bandwidth(x, bandwidth, min_side_n * 2)
        cutoffs = _candidate_cutoffs(x)

        fitted: list[dict[str, Any]] = []
        for cutoff in cutoffs:
            if yv is None:
                if not (x.min() + h <= cutoff <= x.max() - h):
                    continue
                dens = _density_check(x, float(cutoff), h)
                if (
                    dens["p"] is not None
                    and dens["p"] < 0.01
                    and min(dens["n_left_density"], dens["n_right_density"]) >= min_side_n
                ):
                    structural.append(
                        {
                            "running_column": col,
                            "cutoff": float(cutoff),
                            "bandwidth": h,
                            "heap_share": dens["heap_share"],
                            "density_p": dens["p"],
                            "sample_n": int(len(sub)),
                            "source": "density",
                        }
                    )
                continue
            fit = _fit_jump(yv, x, float(cutoff), h, min_side_n)
            if fit is None:
                continue
            fitted.append({"cutoff": float(cutoff), **fit})

        tested_total += len(fitted)
        if yv is None or not fitted:
            continue

        k = len(fitted)
        y_sd = float(np.std(yv, ddof=1)) or 1.0
        for item in fitted:
            item["p_adjusted"] = min(1.0, item["p"] * k)
            item["effect_ratio"] = abs(item["jump"]) / y_sd
            item["bandwidth"] = h
            item["bandwidth_rule"] = h_rule
            item["running_column"] = col
            item["sample_n"] = int(len(sub))

        significant = [item for item in fitted if item["p_adjusted"] < alpha]
        if not significant:
            continue

        significant.sort(key=lambda item: -item["effect_ratio"])
        head_n = max(top * 4, 12)
        head, rest = significant[:head_n], significant[head_n:]
        step = float(np.median(np.diff(cutoffs))) if len(cutoffs) > 1 else 0.0
        span = max(step, REFINE_MIN_SPAN_FRAC * screen["sd"])
        refined: list[dict[str, Any]] = []
        for item in head:
            fit = _refine_cutoff(yv, x, item["cutoff"], h, span, min_side_n)
            if fit is None:
                refined.append(item)
                continue
            fit.update(
                {
                    "bandwidth": h,
                    "bandwidth_rule": h_rule,
                    "running_column": col,
                    "sample_n": int(len(sub)),
                    "p_adjusted": min(1.0, fit["p"] * (k + REFINE_POINTS)),
                    "effect_ratio": abs(fit["jump"]) / y_sd,
                }
            )
            refined.append(fit)
        significant = [item for item in refined + rest if item["p_adjusted"] < alpha]

        significant.sort(key=lambda item: (-item["effect_ratio"], -min(item["n_left"], item["n_right"]), -abs(item["t"])))
        kept: list[dict[str, Any]] = []
        gap = max(DEDUP_FRAC * screen["sd"], h)
        for item in significant:
            if all(abs(item["cutoff"] - other["cutoff"]) > gap for other in kept):
                kept.append(item)
        # 默认带宽下，再要求 1.5 倍带宽仍通过同一套校正，避免平滑趋势上的单点起伏被收成候选。
        # 用户指定了带宽时尊重该带宽，不再加这一层。
        user_set_bandwidth = bandwidth is not None and bandwidth > 0
        multiplicity = k + REFINE_POINTS
        for item in kept[:top]:
            if not user_set_bandwidth:
                wider = _fit_jump(yv, x, float(item["cutoff"]), h * 1.5, min_side_n)
                if wider is None or min(1.0, wider["p"] * multiplicity) >= alpha:
                    continue
                item["wider_bandwidth_jump"] = wider["jump"]
                item["wider_bandwidth_p"] = wider["p"]
            candidates.append(item)

    parameters = {
        "alpha": alpha,
        "min_side_n": min_side_n,
        "min_rows": min_rows,
        "preferred_min_rows": PREFERRED_MIN_ROWS,
        "trim": list(TRIM),
        "max_cutoffs": MAX_CUTOFFS,
        "multiple_comparison": "Bonferroni（按变量内候选断点数校正，精修的额外检验一并计入）",
        "p_value": "正态近似，大样本",
        "bandwidth": "用户指定优先，否则 0.5×SD，带宽内样本不足时放大；默认带宽的候选还须在 1.5 倍带宽上通过校正",
    }

    if y_column is None:
        seen = {(item["running_column"], item["cutoff"]) for item in structural}
        for col in scanned:
            values = pd.to_numeric(df[col], errors="coerce").dropna().to_numpy(dtype=float)
            for point in _mass_points(values):
                key = (col, point["cutoff"])
                if key in seen:
                    continue
                structural.append(
                    {
                        "running_column": col,
                        "cutoff": point["cutoff"],
                        "bandwidth": None,
                        "heap_share": point["share"],
                        "density_p": None,
                        "sample_n": int(values.size),
                        "source": "mass_point",
                    }
                )
        structural.sort(key=lambda item: -item["heap_share"])
        found = bool(structural)
        return {
            "status": "structural_only" if found else "none_found",
            "message": (
                "未提供因变量，只做了结构筛查：下列位置存在取值堆积或密度突变，尚未检验跳跃显著性，不能据此认定存在断点。"
                if found
                else "未发现"
            ),
            "candidates": [],
            "structural_candidates": structural[: top * 3],
            "scanned_columns": scanned,
            "skipped_columns": skipped,
            "tested_cutoffs": 0,
            "alpha": alpha,
            "min_side_n": min_side_n,
            "parameters": parameters,
        }

    candidates.sort(key=lambda item: (-item["effect_ratio"], -min(item["n_left"], item["n_right"]), -abs(item["t"])))
    for index, item in enumerate(candidates, 1):
        running = pd.to_numeric(df[item["running_column"]], errors="coerce").dropna().to_numpy(dtype=float)
        item["rank"] = index
        item["jump_p"] = item.pop("p")
        item["recommended"] = False
        item["needs_institutional_check"] = True
        item["density_p"] = density_discontinuity_pvalue(running, float(item["cutoff"]), float(item["bandwidth"]))
        item["manipulation"] = _density_check(running, float(item["cutoff"]), float(item["bandwidth"]))
        item["manipulation_note"] = MANIPULATION_NOTE
        item["notes"] = _notes_for(item, _screen(df[item["running_column"]], item["running_column"], min_rows))

    if candidates:
        message = (
            f"扫描得到 {len(candidates)} 个候选断点（{len(scanned)} 个变量、{tested_total} 个位置，已做 Bonferroni 校正）。"
            "候选只说明附近有不连续，是否可用取决于制度规则，请核实后采用。"
        )
        status = "ok"
    else:
        message = "未发现"
        status = "none_found"

    return {
        "status": status,
        "message": message,
        "candidates": candidates,
        "scanned_columns": scanned,
        "skipped_columns": skipped,
        "tested_cutoffs": tested_total,
        "alpha": alpha,
        "min_side_n": min_side_n,
        "parameters": parameters,
    }


def _has_hint(name: str, cn: Sequence[str], en: Sequence[str]) -> bool:
    if any(hint in name for hint in cn):
        return True
    tokens = {token for token in re.split(r"[^a-z0-9]+", name.lower()) if token}
    return any(hint in tokens for hint in en)


def _norm_two_sided_p(z: float) -> float:
    return math.erfc(abs(z) / math.sqrt(2.0))


def _ols_hc1(design: np.ndarray, outcome: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    n, k = design.shape
    xtx_inv = np.linalg.pinv(design.T @ design)
    beta = xtx_inv @ (design.T @ outcome)
    resid = outcome - design @ beta
    meat = (design * (resid ** 2)[:, None]).T @ design
    scale = n / (n - k) if n > k else 1.0
    cov = scale * (xtx_inv @ meat @ xtx_inv)
    se = np.sqrt(np.clip(np.diag(cov), 0.0, None))
    return beta, se


def _screen(series: pd.Series, name: str, min_rows: int) -> dict[str, Any]:
    numeric = pd.to_numeric(series, errors="coerce").dropna()
    n = int(numeric.size)
    if _has_hint(name, EXCLUDE_CN, EXCLUDE_EN):
        return {"ok": False, "reason": "列名像时间或标识列，不作为执行变量"}
    if n < min_rows:
        return {"ok": False, "reason": f"有效观测仅 {n} 个，少于 {min_rows}"}
    nunique = int(numeric.nunique())
    if nunique < MIN_UNIQUE:
        return {"ok": False, "reason": f"仅 {nunique} 个不同取值，更像离散或分类变量"}
    values = numeric.to_numpy(dtype=float)
    as_int = bool(np.allclose(values, np.round(values)))
    monotone = bool(numeric.is_monotonic_increasing or numeric.is_monotonic_decreasing)
    if nunique == n and as_int and monotone:
        return {"ok": False, "reason": "取值唯一且随行号单调，像编号而非连续变量"}
    sd = float(numeric.std(ddof=1))
    if not np.isfinite(sd) or sd <= 0:
        return {"ok": False, "reason": "该列无变异"}
    return {
        "ok": True,
        "reason": "",
        "n": n,
        "unique": nunique,
        "sd": sd,
        "name_hint": _has_hint(name, RUNNING_CN, RUNNING_EN),
    }


def _bandwidth(x: np.ndarray, user_h: float | None, min_bw_n: int) -> tuple[float, str]:
    if user_h is not None and user_h > 0:
        return float(user_h), "用户指定"
    h = 0.5 * float(np.std(x, ddof=1))
    reason = "默认 0.5×SD"
    for _ in range(4):
        if int((np.abs(x - np.median(x)) <= h).sum()) >= min_bw_n:
            break
        h *= 1.5
        reason = "默认 0.5×SD，因带宽内样本不足已放大"
    return float(h), reason


def _candidate_cutoffs(x: np.ndarray) -> np.ndarray:
    lo, hi = np.quantile(x, TRIM)
    vals = np.unique(x[(x >= lo) & (x <= hi)])
    if vals.size > MAX_CUTOFFS:
        idx = np.linspace(0, vals.size - 1, MAX_CUTOFFS).round().astype(int)
        vals = vals[np.unique(idx)]
    return vals


def _fit_jump(y: np.ndarray, x: np.ndarray, c: float, h: float, min_side_n: int) -> dict[str, float] | None:
    centered = x - c
    window = np.abs(centered) <= h
    if int(window.sum()) < min_side_n * 2:
        return None
    rc = centered[window]
    yy = y[window]
    above = (rc >= 0).astype(float)
    if above.sum() < min_side_n or (above == 0).sum() < min_side_n:
        return None
    design = np.column_stack([np.ones_like(rc), above, rc, above * rc])
    beta, se = _ols_hc1(design, yy)
    tau, tau_se = float(beta[1]), float(se[1])
    if not np.isfinite(tau) or not np.isfinite(tau_se) or tau_se <= 0:
        return None
    t_stat = tau / tau_se
    return {
        "jump": tau,
        "se": tau_se,
        "t": t_stat,
        "p": _norm_two_sided_p(t_stat),
        "n_left": int((above == 0).sum()),
        "n_right": int(above.sum()),
    }


def _refine_cutoff(
    y: np.ndarray,
    x: np.ndarray,
    c0: float,
    h: float,
    span: float,
    min_side_n: int,
) -> dict[str, float] | None:
    best: dict[str, float] | None = None
    for cutoff in np.linspace(c0 - span, c0 + span, REFINE_POINTS):
        fit = _fit_jump(y, x, float(cutoff), h, min_side_n)
        if fit is None:
            continue
        if best is None or abs(fit["t"]) > abs(best["t"]):
            best = {**fit, "cutoff": float(cutoff)}
    return best


def _density_check(x: np.ndarray, c: float, h: float) -> dict[str, Any]:
    left = x[(x < c) & (x >= c - h)]
    right = x[(x >= c) & (x <= c + h)]
    n_left, n_right = int(left.size), int(right.size)
    out: dict[str, Any] = {
        "n_left_density": n_left,
        "n_right_density": n_right,
        "heap_share": 0.0,
        "p": None,
        "flag": "低",
    }
    if n_left == 0 or n_right == 0:
        out["flag"] = "高"
        return out
    log_ratio = math.log(n_left / n_right)
    z_stat = log_ratio / math.sqrt(1.0 / n_left + 1.0 / n_right)
    p_value = _norm_two_sided_p(z_stat)
    heap = float(np.isclose(x, c, atol=1e-9).sum()) / float(n_left + n_right)
    out.update({"p": p_value, "heap_share": heap})
    if p_value < 0.05 or heap > 0.05:
        out["flag"] = "高"
    elif p_value < 0.15:
        out["flag"] = "中"
    return out


def _mass_points(x: np.ndarray, min_share: float = 0.02, min_count: int = 30) -> list[dict[str, Any]]:
    vals, counts = np.unique(x, return_counts=True)
    thresh = max(min_count, int(min_share * x.size))
    hits = [
        {"cutoff": float(value), "count": int(count), "share": float(count / x.size)}
        for value, count in zip(vals, counts)
        if count >= thresh
    ]
    hits.sort(key=lambda item: -item["share"])
    return hits[:10]


def _notes_for(item: dict[str, Any], screen: dict[str, Any]) -> list[str]:
    notes: list[str] = []
    cutoff = float(item["cutoff"])
    bandwidth = float(item["bandwidth"])
    if abs(cutoff - round(cutoff)) < 1e-6 and round(cutoff) % 10 == 0:
        notes.append("断点接近整数且是 10 的倍数，常见于制度线，请核实规则来源")
    if screen.get("name_hint"):
        notes.append("变量名含执行变量的常见词，只作提示，不能据此认定断点")
    if screen.get("sd") and bandwidth > 0.5 * float(screen["sd"]):
        notes.append("带宽超过 0.5×SD，局部性偏弱，建议同时看更小带宽")
    if int(item.get("sample_n") or screen.get("n") or 0) < PREFERRED_MIN_ROWS:
        notes.append("有效样本少于 200，局部线性标准误偏粗，候选只作提示")
    if item.get("manipulation", {}).get("flag") == "高":
        notes.append("疑似取值堆积或两侧密度差异较大，需人工核实，不是操纵检验结论")
    return notes
