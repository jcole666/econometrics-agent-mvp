"""数值列断点候选扫描：只做 Python 计算，不调用 LLM。"""

from __future__ import annotations

from typing import Any

import numpy as np
import pandas as pd
from scipy import stats

MANIPULATION_NOTE = (
    "断点附近若密度显著不对称，存在操纵风险；扫描附带二项近似密度对称检验，"
    "正式论文仍建议报告完整 McCrary 或操控检验图。"
)


def scan_rdd_candidates(
    df: pd.DataFrame,
    y_column: str,
    columns: list[str] | None = None,
    alpha: float = 0.05,
    min_side_n: int = 20,
    bandwidth: float | None = None,
) -> dict[str, Any]:
    if y_column not in df.columns:
        raise ValueError(f"结果变量不存在：{y_column}")
    alpha = float(alpha)
    if not (0 < alpha <= 0.2):
        raise ValueError("rdd_scan_alpha 须在 (0, 0.2]")
    min_side_n = max(5, int(min_side_n))

    y = pd.to_numeric(df[y_column], errors="coerce")
    candidates: list[dict[str, Any]] = []
    scan_cols = columns or [c for c in df.columns if c != y_column]
    for col in scan_cols:
        if col == y_column or col not in df.columns:
            continue
        running = pd.to_numeric(df[col], errors="coerce")
        frame = pd.DataFrame({"r": running, "y": y}).dropna()
        if len(frame) < min_side_n * 2 + 5:
            continue
        bw = float(bandwidth) if bandwidth and bandwidth > 0 else _default_bandwidth(frame["r"].to_numpy())
        for cutoff in _cutoff_grid(frame["r"].to_numpy()):
            item = _evaluate_cutoff(frame, float(cutoff), bw, min_side_n)
            if item is None:
                continue
            if item["jump_p"] is not None and item["jump_p"] < alpha:
                from sidecar.services.estimators_rigorous import density_discontinuity_pvalue

                dens_p = density_discontinuity_pvalue(frame["r"].to_numpy(dtype=float), float(cutoff), bw)
                candidates.append(
                    {
                        "running_column": col,
                        "cutoff": item["cutoff"],
                        "n_left": item["n_left"],
                        "n_right": item["n_right"],
                        "jump": item["jump"],
                        "jump_p": item["jump_p"],
                        "density_p": dens_p,
                        "bandwidth": bw,
                        "manipulation_note": MANIPULATION_NOTE,
                        "recommended": False,
                    }
                )

    if not candidates:
        return {"status": "none_found", "message": "未发现", "candidates": [], "alpha": alpha, "min_side_n": min_side_n}

    candidates.sort(key=lambda row: (row["jump_p"], -abs(row["jump"] or 0)))
    candidates[0]["recommended"] = True
    return {
        "status": "ok",
        "message": None,
        "candidates": candidates,
        "alpha": alpha,
        "min_side_n": min_side_n,
    }


def _default_bandwidth(running: np.ndarray) -> float:
    std = float(np.nanstd(running, ddof=1)) if len(running) > 1 else 0.0
    if std > 1e-12:
        return std
    q75, q25 = np.nanpercentile(running, [75, 25])
    iqr = float(q75 - q25)
    if iqr > 1e-12:
        return iqr / 1.35
    span = float(np.nanmax(running) - np.nanmin(running))
    return max(span / 10.0, 1e-3)


def _cutoff_grid(running: np.ndarray) -> list[float]:
    qs = [float(np.nanquantile(running, q)) for q in np.linspace(0.1, 0.9, 9)]
    lo, hi = float(np.nanmin(running)), float(np.nanmax(running))
    if hi - lo < 1e-12:
        return []
    grid = list(np.linspace(lo, hi, 11)[1:-1])
    merged: list[float] = []
    for value in sorted(qs + grid):
        if not merged or abs(value - merged[-1]) > 1e-9:
            merged.append(float(value))
    return merged


def _evaluate_cutoff(frame: pd.DataFrame, cutoff: float, bandwidth: float, min_side_n: int) -> dict[str, Any] | None:
    local = frame.loc[(frame["r"] - cutoff).abs() <= bandwidth].copy()
    left = local.loc[local["r"] < cutoff]
    right = local.loc[local["r"] >= cutoff]
    if len(left) < min_side_n or len(right) < min_side_n:
        return None
    a_l, se_l, n_l = _local_intercept(left["r"].to_numpy(), left["y"].to_numpy(), cutoff)
    a_r, se_r, n_r = _local_intercept(right["r"].to_numpy(), right["y"].to_numpy(), cutoff)
    if a_l is None or a_r is None:
        return None
    jump = float(a_r - a_l)
    se = float(np.sqrt((se_l or 0) ** 2 + (se_r or 0) ** 2))
    if se <= 1e-12:
        p_value = 0.0 if abs(jump) > 1e-8 else 1.0
    else:
        p_value = float(2 * (1 - stats.norm.cdf(abs(jump) / se)))
    return {
        "cutoff": cutoff,
        "n_left": int(n_l),
        "n_right": int(n_r),
        "jump": jump,
        "jump_p": p_value,
    }


def _local_intercept(r: np.ndarray, y: np.ndarray, cutoff: float) -> tuple[float | None, float | None, int]:
    if len(r) < 3:
        return None, None, len(r)
    x = np.column_stack([np.ones(len(r)), r - cutoff])
    try:
        beta, *_ = np.linalg.lstsq(x, y, rcond=None)
        resid = y - x @ beta
        dof = max(len(y) - 2, 1)
        sigma2 = float(np.sum(resid**2) / dof)
        cov = sigma2 * np.linalg.pinv(x.T @ x)
        return float(beta[0]), float(np.sqrt(max(cov[0, 0], 0.0))), len(r)
    except Exception:
        return None, None, len(r)
