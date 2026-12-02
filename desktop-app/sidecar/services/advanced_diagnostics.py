"""进阶诊断：VIF、残差摘要、二值类别平衡。数值只来自本地统计，不编造。"""

from __future__ import annotations

from typing import Any

import numpy as np
import pandas as pd


def compute_advanced_diagnostics(
    *,
    model_type: str,
    y: pd.Series | None = None,
    x: pd.DataFrame | None = None,
    residuals: np.ndarray | pd.Series | None = None,
    fitted_values: np.ndarray | pd.Series | None = None,
) -> tuple[dict[str, Any], list[str]]:
    """返回 (diagnostics, warning_lines)。失败时返回空诊断，不阻断估计。"""
    diagnostics: dict[str, Any] = {"model_type": model_type}
    warnings: list[str] = []

    try:
        if y is not None and _is_binary_like(y):
            balance = _class_balance(y)
            diagnostics["class_balance"] = balance
            if balance.get("min_share") is not None and balance["min_share"] < 0.05:
                warnings.append(
                    f"类别平衡：少数类约占 {balance['min_share']:.1%}（n={balance.get('n')}），Logit/Probit 需警惕分离与不稳定。"
                )
            elif balance.get("counts"):
                parts = "、".join(f"{k}={v}" for k, v in balance["counts"].items())
                warnings.append(f"类别平衡：{parts}。")

        if x is not None and x.shape[1] >= 1:
            vif_rows = _vif_table(x)
            if vif_rows:
                diagnostics["vif"] = vif_rows
                high = [row for row in vif_rows if row.get("vif") is not None and row["vif"] >= 10]
                if high:
                    names = "、".join(row["variable"] for row in high[:5])
                    warnings.append(f"VIF≥10 提示多重共线性偏高：{names}。")
                else:
                    top = max(vif_rows, key=lambda row: row.get("vif") or 0)
                    if top.get("vif") is not None:
                        warnings.append(f"VIF 最高为 {top['variable']}≈{top['vif']:.2f}（常用警戒线 10）。")

        if residuals is not None:
            residual_summary = _residual_summary(residuals, fitted_values)
            diagnostics["residuals"] = residual_summary
            mean = residual_summary.get("mean")
            if mean is not None and abs(mean) > 1e-6:
                warnings.append(f"残差均值≈{mean:.4g}（线性模型理想接近 0；大偏离需检查设定）。")
            skew = residual_summary.get("skewness")
            if skew is not None and abs(skew) >= 1.5:
                warnings.append(f"残差偏度≈{skew:.2f}，分布可能明显偏斜。")
            bp = residual_summary.get("breusch_pagan_p")
            if bp is not None and bp < 0.05:
                warnings.append(f"Breusch–Pagan 异方差检验 p≈{bp:.4g}，建议继续使用稳健标准误并核对设定。")
            elif bp is not None:
                warnings.append(f"Breusch–Pagan 异方差检验 p≈{bp:.4g}。")
    except Exception as exc:
        diagnostics["error"] = str(exc)
        warnings.append(f"进阶诊断未完整算出：{exc}")

    return diagnostics, warnings


def _is_binary_like(y: pd.Series) -> bool:
    values = set(pd.Series(y).dropna().unique().tolist())
    return values.issubset({0, 1, 0.0, 1.0}) and len(values) <= 2


def _class_balance(y: pd.Series) -> dict[str, Any]:
    counts_raw = pd.Series(y).dropna().value_counts().to_dict()
    counts = {str(k): int(v) for k, v in counts_raw.items()}
    total = sum(counts.values()) or 1
    shares = {k: v / total for k, v in counts.items()}
    return {
        "counts": counts,
        "shares": shares,
        "n": int(total),
        "min_share": min(shares.values()) if shares else None,
    }


def _vif_table(x: pd.DataFrame) -> list[dict[str, Any]]:
    from statsmodels.stats.outliers_influence import variance_inflation_factor

    frame = x.apply(pd.to_numeric, errors="coerce").dropna(axis=0, how="any")
    if frame.empty or frame.shape[1] < 1:
        return []
    # 常数列不报 VIF
    cols = [c for c in frame.columns if str(c).lower() not in {"const", "intercept", "截距"}]
    if not cols:
        return []
    matrix = frame[cols].to_numpy(dtype=float)
    if matrix.shape[0] <= matrix.shape[1] + 1:
        return [{"variable": c, "vif": None, "note": "样本量相对变量过少，跳过 VIF"} for c in cols]

    rows: list[dict[str, Any]] = []
    for index, name in enumerate(cols):
        try:
            value = float(variance_inflation_factor(matrix, index))
            if not np.isfinite(value):
                value = None
        except Exception:
            value = None
        rows.append({"variable": str(name), "vif": value})
    rows.sort(key=lambda item: (item["vif"] is None, -(item["vif"] or 0)))
    return rows


def _residual_summary(
    residuals: np.ndarray | pd.Series,
    fitted_values: np.ndarray | pd.Series | None = None,
) -> dict[str, Any]:
    resid = np.asarray(pd.Series(residuals).dropna(), dtype=float)
    summary: dict[str, Any] = {
        "n": int(resid.size),
        "mean": float(np.mean(resid)) if resid.size else None,
        "std": float(np.std(resid, ddof=1)) if resid.size > 1 else None,
        "skewness": None,
        "breusch_pagan_p": None,
    }
    if resid.size >= 8:
        try:
            from scipy.stats import skew

            summary["skewness"] = float(skew(resid))
        except Exception:
            pass
    if fitted_values is not None and resid.size >= 12:
        try:
            import statsmodels.api as sm
            from statsmodels.stats.diagnostic import het_breuschpagan

            fitted = np.asarray(pd.Series(fitted_values).iloc[: resid.size], dtype=float)
            if fitted.size == resid.size:
                exog = sm.add_constant(fitted, has_constant="add")
                _lm, p_value, _f, _fp = het_breuschpagan(resid, exog)
                summary["breusch_pagan_p"] = float(p_value)
        except Exception:
            pass
    return summary
