"""更接近应用计量惯例的估计实现（供 model_runner 调用）。"""

from __future__ import annotations

import math
from typing import Any

import numpy as np
import pandas as pd
import statsmodels.api as sm
from linearmodels.iv import IV2SLS
from scipy import optimize, stats
from sidecar.schemas import CoefficientResult, ModelRunResults


def results_from_params(
    names: list[str],
    beta: np.ndarray,
    se: np.ndarray | None,
    n: int,
    *,
    r2: float | None = None,
    diagnostics: dict | None = None,
) -> ModelRunResults:
    coefs: list[CoefficientResult] = []
    for i, name in enumerate(names):
        b = float(beta[i])
        s = float(se[i]) if se is not None and i < len(se) and np.isfinite(se[i]) else None
        t = (b / s) if s and s > 1e-12 else None
        p = float(2 * (1 - stats.norm.cdf(abs(t)))) if t is not None else None
        coefs.append(
            CoefficientResult(
                variable=str(name),
                coefficient=b,
                std_error=s,
                t_statistic=t,
                p_value=p,
            )
        )
    payload: dict[str, Any] = {"sample_size": int(n), "coefficients": coefs, "r_squared": r2}
    # diagnostics 暂放 warnings 侧由调用方合并；结果对象保持 schema 兼容
    return ModelRunResults(**payload)


def run_tobit_mle(
    df: pd.DataFrame, y_name: str, x_names: list[str], base_warnings: list[str]
) -> tuple[ModelRunResults, list[str], dict]:
    y = pd.to_numeric(df[y_name], errors="coerce")
    x = sm.add_constant(df[x_names], has_constant="add")
    work = pd.concat([y.rename("_y"), x], axis=1).replace([np.inf, -np.inf], np.nan).dropna()
    if len(work) < 12:
        raise ValueError("Tobit 样本过少。")
    lower = float(work["_y"].min())
    # 若最小值出现频率过低，改用 0 作为常见左归并点（工资/工时）
    share_min = float((work["_y"] <= lower + 1e-9).mean())
    if share_min < 0.05 and (work["_y"] <= 0).mean() >= 0.05:
        lower = 0.0
    yv = work["_y"].to_numpy(dtype=float)
    xv = work.drop(columns="_y").to_numpy(dtype=float)
    names = list(work.drop(columns="_y").columns)
    cens = yv <= lower + 1e-9
    if cens.mean() < 0.02:
        raise ValueError("归并比例过低，更像未归并连续结果；请改用 OLS 或确认归并点。")

    def nll(theta: np.ndarray) -> float:
        beta = theta[:-1]
        sigma = math.exp(theta[-1])
        mu = xv @ beta
        ll = np.zeros(len(yv))
        obs = ~cens
        ll[obs] = stats.norm.logpdf(yv[obs], loc=mu[obs], scale=sigma)
        z = (lower - mu[cens]) / sigma
        ll[cens] = stats.norm.logcdf(z)
        return -float(np.sum(ll))

    ols = np.linalg.lstsq(xv, yv, rcond=None)[0]
    start = np.concatenate([ols, [math.log(max(float(np.std(yv)), 1e-3))]])
    opt = optimize.minimize(nll, start, method="L-BFGS-B")
    if not opt.success:
        raise ValueError(f"Tobit MLE 未收敛：{opt.message}")
    beta = opt.x[:-1]
    sigma = math.exp(opt.x[-1])
    # 数值 Hessian → 渐近 SE
    hess = optimize.approx_fprime(opt.x, lambda t: optimize.approx_fprime(t, nll, 1e-5), 1e-5)
    try:
        cov = np.linalg.pinv(hess)
        se = np.sqrt(np.clip(np.diag(cov)[:-1], 0, None))
    except Exception:
        se = np.full(len(beta), np.nan)
    warnings = list(base_warnings) + [
        f"左归并 Tobit MLE（归并点={lower:g}，归并比例={cens.mean():.1%}，σ={sigma:.4g}）。",
        "系数在潜变量尺度；条件于未归并的边际效应需另算。",
    ]
    diag = {"censor_point": lower, "censor_share": float(cens.mean()), "sigma": sigma, "converged": True}
    return results_from_params(names, beta, se, len(work)), warnings, diag


def run_psm_att(
    df: pd.DataFrame, y_name: str, independent_variables: list[str], treatment_column: str | None
) -> tuple[ModelRunResults, list[str], dict]:
    treat_col = (treatment_column or "").strip()
    if not treat_col:
        raise ValueError("PSM 需要 treatment_column（0/1）。")
    y = y_name.strip()
    x_names = [n.strip() for n in independent_variables if n.strip() and n.strip() not in {y, treat_col}]
    if not x_names:
        raise ValueError("PSM 需要控制变量用于倾向得分。")
    work = df[[y, treat_col, *x_names]].copy()
    for c in work.columns:
        work[c] = pd.to_numeric(work[c], errors="coerce")
    work = work.replace([np.inf, -np.inf], np.nan).dropna()
    if set(work[treat_col].unique()) - {0, 1, 0.0, 1.0}:
        raise ValueError("处理列须 0/1。")
    x = sm.add_constant(work[x_names], has_constant="add")
    logit = sm.Logit(work[treat_col], x).fit(disp=False)
    work = work.assign(_ps=logit.predict(x))
    # 共同支撑：修剪两侧极端
    t_ps = work.loc[work[treat_col] > 0.5, "_ps"]
    c_ps = work.loc[work[treat_col] <= 0.5, "_ps"]
    lo, hi = float(max(t_ps.min(), c_ps.min())), float(min(t_ps.max(), c_ps.max()))
    support = work[(work["_ps"] >= lo) & (work["_ps"] <= hi)].copy()
    caliper = 0.2 * float(support["_ps"].std(ddof=1) or 0.05)
    treated = support[support[treat_col] > 0.5]
    control = support[support[treat_col] <= 0.5]
    if len(treated) < 5 or len(control) < 5:
        raise ValueError("共同支撑内处理/对照过少。")

    used_control: set[Any] = set()
    pairs: list[tuple[float, float]] = []
    for idx, row in treated.iterrows():
        diffs = (control["_ps"] - row["_ps"]).abs()
        diffs = diffs[~diffs.index.isin(used_control)]
        if diffs.empty:
            continue
        j = diffs.idxmin()
        if float(diffs.loc[j]) > caliper:
            continue
        used_control.add(j)
        pairs.append((float(row[y]), float(control.loc[j, y])))
    if len(pairs) < 5:
        raise ValueError("卡尺匹配后对数过少，请放宽协变量或检查重叠。")
    gaps = np.array([a - b for a, b in pairs], dtype=float)
    att = float(gaps.mean())
    # 配对 bootstrap SE
    rng = np.random.default_rng(0)
    boots = []
    for _ in range(200):
        draw = gaps[rng.integers(0, len(gaps), size=len(gaps))]
        boots.append(draw.mean())
    se = float(np.std(boots, ddof=1))
    # 平衡性：匹配后倾向得分 SMD
    matched_t = np.array([p[0] for p in pairs])  # noqa: F841 - kept for clarity
    smd_ps = float(
        (treated["_ps"].mean() - control.loc[list(used_control), "_ps"].mean())
        / max(support["_ps"].std(ddof=1), 1e-8)
    )
    warnings = [
        f"1:1 最近邻 PSM（无放回），卡尺={caliper:.4g}，共同支撑 [{lo:.3f},{hi:.3f}]。",
        f"匹配对数={len(pairs)}；ATT bootstrap SE（200 次）。",
        "可观测选择假设仍须制度论证；未做多近邻/核匹配稳健性。",
    ]
    diag = {
        "n_matched": len(pairs),
        "caliper": caliper,
        "support": [lo, hi],
        "ps_smd_after": smd_ps,
        "common_support_share": float(len(support) / len(work)),
    }
    result = results_from_params(["ATT"], np.array([att]), np.array([se]), len(support))
    return result, warnings, diag


def run_synthetic_control(
    df: pd.DataFrame,
    y_name: str,
    entity_column: str | None,
    time_column: str | None,
    treatment_column: str | None,
    policy_period: float | None,
) -> tuple[ModelRunResults, list[str], dict]:
    if policy_period is None:
        raise ValueError("合成控制需要 policy_period（处理开始时点）。")
    entity = (entity_column or "").strip()
    time = (time_column or "").strip()
    treat = (treatment_column or "").strip()
    y = y_name.strip()
    if not entity or not time or not treat:
        raise ValueError("合成控制需要 entity、time、treatment(0/1)。")
    work = df[[entity, time, treat, y]].copy()
    work["_t"] = pd.to_numeric(work[time], errors="coerce")
    work["_y"] = pd.to_numeric(work[y], errors="coerce")
    work["_tr"] = pd.to_numeric(work[treat], errors="coerce")
    work = work.replace([np.inf, -np.inf], np.nan).dropna()
    pre = work[work["_t"] < float(policy_period)].copy()
    post = work[work["_t"] >= float(policy_period)].copy()
    treated_ids = pre.loc[pre["_tr"] > 0.5, entity].unique()
    if len(treated_ids) != 1:
        raise ValueError("经典合成控制要求恰好 1 个处理单位（treatment=1）。")
    tid = treated_ids[0]
    donors = [e for e in pre[entity].unique() if e != tid]
    if len(donors) < 2:
        raise ValueError("供体池单位过少。")

    # 对齐预处理期
    pre_times = sorted(pre["_t"].unique())
    y1 = []
    y0 = []
    for t in pre_times:
        v1 = pre.loc[(pre[entity] == tid) & (pre["_t"] == t), "_y"]
        if v1.empty:
            continue
        row = []
        ok = True
        for d in donors:
            vd = pre.loc[(pre[entity] == d) & (pre["_t"] == t), "_y"]
            if vd.empty:
                ok = False
                break
            row.append(float(vd.iloc[0]))
        if ok:
            y1.append(float(v1.iloc[0]))
            y0.append(row)
    if len(y1) < 3:
        raise ValueError("预处理期可对齐时点过少。")
    y1_arr = np.asarray(y1, dtype=float)
    y0_arr = np.asarray(y0, dtype=float)  # T x J

    def loss(w: np.ndarray) -> float:
        return float(np.sum((y1_arr - y0_arr @ w) ** 2))

    j = y0_arr.shape[1]
    cons = {"type": "eq", "fun": lambda w: np.sum(w) - 1.0}
    bounds = [(0.0, 1.0)] * j
    start = np.full(j, 1.0 / j)
    opt = optimize.minimize(loss, start, method="SLSQP", bounds=bounds, constraints=cons)
    w = np.clip(opt.x, 0, 1)
    w = w / w.sum()
    pre_fit = float(np.sqrt(loss(w) / len(y1_arr)))

    post_times = sorted(post["_t"].unique())
    gaps = []
    for t in post_times:
        v1 = post.loc[(post[entity] == tid) & (post["_t"] == t), "_y"]
        if v1.empty:
            continue
        donor_vals = []
        ok = True
        for d in donors:
            vd = post.loc[(post[entity] == d) & (post["_t"] == t), "_y"]
            if vd.empty:
                ok = False
                break
            donor_vals.append(float(vd.iloc[0]))
        if not ok:
            continue
        synth = float(np.dot(w, donor_vals))
        gaps.append(float(v1.iloc[0]) - synth)
    if not gaps:
        raise ValueError("处理后时期无法对齐。")
    att = float(np.mean(gaps))
    # 供体安慰剂：每个供体轮流当「假处理」估预处理拟合与效应（简版）
    placebo = []
    for i, fake in enumerate(donors):
        others = [d for d in donors if d != fake]
        if len(others) < 2:
            continue
        # reuse weights proportional on others for speed
        ww = np.full(len(others), 1.0 / len(others))
        # post gap for fake
        g = []
        for t in post_times:
            vf = post.loc[(post[entity] == fake) & (post["_t"] == t), "_y"]
            if vf.empty:
                continue
            vals = []
            ok = True
            for d in others:
                vd = post.loc[(post[entity] == d) & (post["_t"] == t), "_y"]
                if vd.empty:
                    ok = False
                    break
                vals.append(float(vd.iloc[0]))
            if ok:
                g.append(float(vf.iloc[0]) - float(np.dot(ww, vals)))
        if g:
            placebo.append(abs(float(np.mean(g))))
    p_placebo = None
    if placebo:
        p_placebo = float(np.mean(np.asarray(placebo) >= abs(att)))
    top = sorted(zip(donors, w, strict=False), key=lambda z: -z[1])[:5]
    warnings = [
        f"Abadie 风格合成控制：凸组合权重（SLSQP），处理单位={tid}，政策时点={policy_period:g}。",
        f"预处理 RMSPE={pre_fit:.4g}；主要供体权重："
        + ", ".join(f"{a}:{b:.2f}" for a, b in top if b > 0.01),
    ]
    if p_placebo is not None:
        warnings.append(f"供体安慰剂经验 p≈{p_placebo:.3f}（|效应|不小于真实效应的供体占比）。")
    diag = {
        "treated_unit": str(tid),
        "pre_rmspe": pre_fit,
        "weights": {str(a): float(b) for a, b in zip(donors, w, strict=False) if b > 1e-6},
        "placebo_p": p_placebo,
        "post_gaps": gaps,
    }
    result = results_from_params(["ATT_scm"], np.array([att]), None, len(work))
    return result, warnings, diag


def run_staggered_cs(
    df: pd.DataFrame,
    y_name: str,
    independent_variables: list[str],
    entity_column: str | None,
    time_column: str | None,
    treatment_column: str | None,
) -> tuple[ModelRunResults, list[str], dict]:
    """Callaway–Sant'Anna 风格组-时 ATT（从未处理为对照），再做规模加权汇总。"""
    entity = (entity_column or "").strip()
    time = (time_column or "").strip()
    adopt_col = (treatment_column or "").strip()
    y = y_name.strip()
    if not entity or not time or not adopt_col:
        raise ValueError("交错 DID 需要 entity、time 及 treatment 列（各单位采纳年份；从未处理填空/0）。")
    work = df[[entity, time, adopt_col, y]].copy()
    work["_t"] = pd.to_numeric(work[time], errors="coerce")
    work["_y"] = pd.to_numeric(work[y], errors="coerce")
    # 单位级采纳年：取该单位非零采纳年众数/首个
    adopt_map = {}
    for e, sub in work.groupby(entity):
        vals = pd.to_numeric(sub[adopt_col], errors="coerce")
        vals = vals[vals > 0]
        adopt_map[e] = float(vals.iloc[0]) if len(vals) else np.nan
    work["_g"] = work[entity].map(adopt_map)
    work = work.replace([np.inf, -np.inf], np.nan).dropna(subset=["_t", "_y"])
    cohorts = sorted({g for g in work["_g"].dropna().unique()})
    never = work[work["_g"].isna()]
    if never[entity].nunique() < 2:
        # 退化为尚未处理对照
        controls_by_t = None
    else:
        controls_by_t = never
    if not cohorts:
        raise ValueError("未识别到任何采纳队列（treatment 列应为采纳年份）。")

    cells: list[dict[str, Any]] = []
    for g in cohorts:
        g = float(g)
        cohort = work[work["_g"] == g]
        base_t = g - 1
        base_y = cohort.loc[cohort["_t"] == base_t].groupby(entity)["_y"].mean()
        if base_y.empty:
            continue
        times = sorted(t for t in cohort["_t"].unique() if t >= g)
        for t in times:
            y_gt = cohort.loc[cohort["_t"] == t].groupby(entity)["_y"].mean()
            common = base_y.index.intersection(y_gt.index)
            if len(common) < 2:
                continue
            delta_g = (y_gt.loc[common] - base_y.loc[common]).mean()
            if controls_by_t is not None:
                c_base = controls_by_t.loc[controls_by_t["_t"] == base_t].groupby(entity)["_y"].mean()
                c_t = controls_by_t.loc[controls_by_t["_t"] == t].groupby(entity)["_y"].mean()
                cc = c_base.index.intersection(c_t.index)
                if len(cc) < 2:
                    continue
                delta_c = (c_t.loc[cc] - c_base.loc[cc]).mean()
            else:
                # not-yet-treated: g' > t
                nyt = work[(work["_g"].notna()) & (work["_g"] > t)]
                c_base = nyt.loc[nyt["_t"] == base_t].groupby(entity)["_y"].mean()
                c_t = nyt.loc[nyt["_t"] == t].groupby(entity)["_y"].mean()
                cc = c_base.index.intersection(c_t.index)
                if len(cc) < 2:
                    continue
                delta_c = (c_t.loc[cc] - c_base.loc[cc]).mean()
            att_gt = float(delta_g - delta_c)
            cells.append({"g": g, "t": float(t), "att": att_gt, "n": int(len(common))})
    if not cells:
        raise ValueError("无法计算任何组-时 ATT；请检查采纳年与面板完整性。")
    weights = np.array([c["n"] for c in cells], dtype=float)
    atts = np.array([c["att"] for c in cells], dtype=float)
    overall = float(np.average(atts, weights=weights))
    # 粗 SE：细胞间加权方差
    se = float(np.sqrt(np.average((atts - overall) ** 2, weights=weights) / max(len(cells), 1)))
    warnings = [
        "交错 DID：Callaway–Sant’Anna 风格组-时 ATT，对照优先从未处理单位，否则用尚未处理单位。",
        f"汇总 {len(cells)} 个 (g,t) 细胞；总体 ATT 按细胞样本量加权。",
        "未实现 doubly-robust 结果回归增强；大样本异质性场景建议对照原 CS 程序。",
    ]
    diag = {"cells": cells, "overall_att": overall, "n_cells": len(cells)}
    # 同时输出若干细胞系数便于检查
    names = ["ATT_overall"] + [f"ATT_g{int(c['g'])}_t{int(c['t'])}" for c in cells[:8]]
    beta = np.array([overall] + [c["att"] for c in cells[:8]], dtype=float)
    se_arr = np.array([se] + [np.nan] * (len(names) - 1), dtype=float)
    return results_from_params(names, beta, se_arr, int(len(work))), warnings, diag


def run_event_study(
    df: pd.DataFrame,
    y_name: str,
    independent_variables: list[str],
    entity_column: str | None,
    time_column: str | None,
    treatment_column: str | None,
    policy_period: float | None,
    window: int = 3,
) -> tuple[ModelRunResults, list[str], dict]:
    if policy_period is None:
        raise ValueError("事件研究需要 policy_period（事件时点）。")
    entity = (entity_column or "").strip()
    time = (time_column or "").strip()
    treat = (treatment_column or "").strip()
    y = y_name.strip()
    if not entity or not time or not treat:
        raise ValueError("事件研究需要 entity、time、treatment 列。")
    controls = [n for n in independent_variables if n.strip() and n.strip() not in {y, entity, time, treat}]
    work = df[[entity, time, treat, y, *controls]].copy()
    work["_t"] = pd.to_numeric(work[time], errors="coerce")
    work["_y"] = pd.to_numeric(work[y], errors="coerce")
    work["_rel"] = (work["_t"] - float(policy_period)).round().astype("Int64")
    work["_treated"] = pd.to_numeric(work[treat], errors="coerce")
    for c in controls:
        work[c] = pd.to_numeric(work[c], errors="coerce")
    work = work.replace([np.inf, -np.inf], np.nan).dropna()
    work = work[work["_rel"].between(-window, window)]
    # 省略 rel=-1 作为基期
    leads_lags = [k for k in range(-window, window + 1) if k != -1]
    for k in leads_lags:
        work[f"rel_{k}"] = ((work["_rel"] == k) & (work["_treated"] > 0.5)).astype(float)
    x_cols = [f"rel_{k}" for k in leads_lags] + controls
    # 个体内去均值近似 FE
    work["_y_dm"] = work["_y"] - work.groupby(entity)["_y"].transform("mean")
    for c in x_cols:
        work[c] = work[c] - work.groupby(entity)[c].transform("mean")
    x = sm.add_constant(work[x_cols], has_constant="add")
    fitted = sm.OLS(work["_y_dm"], x).fit(cov_type="cluster", cov_kwds={"groups": work[entity]})
    # 平行趋势：政策前系数联合检验
    pre_names = [f"rel_{k}" for k in leads_lags if k < 0 and f"rel_{k}" in fitted.params.index]
    pre_test = None
    if len(pre_names) >= 1:
        try:
            pre_test = fitted.wald_test(",".join(f"({n}=0)" for n in pre_names), scalar=True)
            pre_p = float(np.asarray(pre_test.pvalue).reshape(-1)[0])
        except Exception:
            pre_p = None
    else:
        pre_p = None
    warnings = [
        f"事件研究：相对时点 [{-window},{window}]，基期 t-1，个体去均值 + 聚类 SE。",
        f"事件时点={policy_period:g}。",
    ]
    if pre_p is not None:
        warnings.append(f"政策前导联合检验 p≈{pre_p:.4g}（不显著更支持平行趋势）。")
    diag = {"window": window, "pre_trend_p": pre_p, "base_period": -1}
    names = [str(v) for v in fitted.params.index]
    beta = np.asarray(fitted.params, dtype=float)
    se = np.asarray(fitted.bse, dtype=float)
    result = results_from_params(names, beta, se, int(fitted.nobs), r2=_safe(getattr(fitted, "rsquared", None)))
    return result, warnings, diag


def _safe(value: Any) -> float | None:
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    if math.isnan(number) or math.isinf(number):
        return None
    return number


def run_spatial_ml(
    df: pd.DataFrame,
    y_name: str,
    independent_variables: list[str],
    spatial_weights: dict | list | None,
    kind: str,
    build_w_fn,
) -> tuple[ModelRunResults, list[str], dict]:
    y = y_name.strip()
    x_names = list(dict.fromkeys(name.strip() for name in independent_variables if name.strip() and name.strip() != y))
    if not y or not x_names:
        raise ValueError("空间模型需要 Y 与至少一个 X。")
    if spatial_weights is None:
        raise ValueError("空间模型需要提供 spatial_weights。")
    work = df[[y, *x_names]].copy()
    for name in [y, *x_names]:
        work[name] = pd.to_numeric(work[name], errors="coerce")
    work = work.replace([np.inf, -np.inf], np.nan).dropna()
    if len(work) < 8:
        raise ValueError("空间模型完整样本量过少。")
    w_mat = build_w_fn(len(df), spatial_weights, index_map=work.index.to_list(), full_df=df)
    try:
        from libpysal.weights import W as PysalW
        from spreg import ML_Error, ML_Lag
    except Exception as exc:
        raise ValueError(f"空间计量依赖未安装（libpysal/spreg）：{exc}") from exc

    neighbors = {}
    weights = {}
    for i in range(w_mat.shape[0]):
        js = np.where(w_mat[i] > 0)[0]
        neighbors[i] = js.tolist()
        weights[i] = w_mat[i, js].tolist()
    w = PysalW(neighbors, weights, silence_warnings=True)
    w.transform = "r"
    yv = work[[y]].to_numpy(dtype=float)
    xv = work[x_names].to_numpy(dtype=float)
    name_x = x_names
    if kind == "lag":
        model = ML_Lag(yv, xv, w=w, name_y=y, name_x=name_x, spat_diag=True)
        warnings = ["横截面 SAR：spreg 极大似然（ML_Lag）。面板空间不在范围。"]
    else:
        model = ML_Error(yv, xv, w=w, name_y=y, name_x=name_x)
        warnings = ["横截面 SEM：spreg 极大似然（ML_Error）。面板空间不在范围。"]
    # spreg betas
    betas = np.asarray(model.betas).reshape(-1)
    std = np.asarray(getattr(model, "std_err", np.full_like(betas, np.nan))).reshape(-1)
    names = list(getattr(model, "name_z", None) or getattr(model, "name_x", name_x))
    if len(names) != len(betas):
        if kind == "lag":
            names = ["CONSTANT", "W_y", *x_names][: len(betas)]
        else:
            names = ["CONSTANT", *x_names][: len(betas)]
    diag = {
        "method": "ML_Lag" if kind == "lag" else "ML_Error",
        "n": int(len(work)),
        "rho_or_lambda": float(betas[1]) if kind == "lag" and len(betas) > 1 else None,
    }
    return results_from_params(names, betas, std, len(work)), warnings, diag


def density_discontinuity_pvalue(running: np.ndarray, cutoff: float, bandwidth: float) -> float | None:
    """McCrary 风格的简易密度跳跃检验（两侧局部直方图计数的正态近似）。"""
    r = running[np.isfinite(running)]
    if len(r) < 40:
        return None
    h = bandwidth
    left = np.sum((r < cutoff) & (r >= cutoff - h))
    right = np.sum((r >= cutoff) & (r <= cutoff + h))
    # bins ~ h/5
    width = max(h / 5.0, 1e-6)
    # expected equal if continuous
    n = left + right
    if n < 20:
        return None
    # two-count test
    p = stats.binomtest(int(right), n=int(n), p=0.5).pvalue
    return float(p)
