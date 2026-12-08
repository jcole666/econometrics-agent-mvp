from __future__ import annotations

import math
from typing import Any

import numpy as np
import pandas as pd
import statsmodels.api as sm
from linearmodels.iv import IV2SLS
from linearmodels.panel import PanelOLS

from sidecar.schemas import CoefficientResult, ModelRequest, ModelRunResults, RunModelResponse
from sidecar.services.advanced_diagnostics import compute_advanced_diagnostics
from sidecar.services.code_generator import generate_code
from sidecar.services import estimators_rigorous as rigorous
from sidecar.services.model_catalog import executed_model_ids

SUPPORTED_RUN_MODELS = executed_model_ids()


def run_model(
    df: pd.DataFrame,
    model_type: str,
    dependent_variable: str,
    independent_variables: list[str],
    entity_column: str | None = None,
    time_column: str | None = None,
    treatment_column: str | None = None,
    running_variable: str | None = None,
    instrument_variable: str | None = None,
    policy_period: float | None = None,
    cutoff: float | None = None,
    bandwidth: float | None = None,
    spatial_weights: dict | list | None = None,
    doubleml_learner: str | None = None,
    doubleml_n_folds: int | None = None,
    selection_column: str | None = None,
    quantile: float | None = None,
) -> RunModelResponse:
    normalized_model = normalize_model_type(model_type)
    # refresh in case catalog changed at import time in tests
    supported = executed_model_ids()
    if normalized_model not in supported:
        template = generate_code(
            normalized_model,
            ModelRequest(
                research_question="",
                columns=[],
                dependent_variable=dependent_variable,
                independent_variables=list(independent_variables),
                entity_column=entity_column,
                time_column=time_column,
                treatment_column=treatment_column,
                running_variable=running_variable,
                instrument_variable=instrument_variable,
                policy_period=policy_period,
                cutoff=cutoff,
                bandwidth=bandwidth,
            ),
        )
        return RunModelResponse(
            model_type=normalized_model,
            success=False,
            execution_status="planned",
            code_template=template,
            error=(
                f"当前版本还不能直接估计 {normalized_model}，已给出可运行的代码模板或说明。"
                "请按资料中的前提与检验补全设定后，等待后续版本接通真实估计。"
            ),
        )

    try:
        diagnostics: dict[str, Any] = {}
        if normalized_model == "Panel Fixed Effects":
            prepared, warnings = _prepare_panel_frame(
                df, dependent_variable, independent_variables, entity_column, time_column
            )
            result = _run_panel_fixed_effects(prepared, dependent_variable, independent_variables)
            x_cols = [c for c in independent_variables if c in prepared.columns]
            diag, extra = compute_advanced_diagnostics(
                model_type="Panel Fixed Effects",
                y=prepared[dependent_variable] if dependent_variable in prepared.columns else None,
                x=prepared[x_cols] if x_cols else None,
            )
            diagnostics = diag
            warnings = list(warnings) + extra
        elif normalized_model == "DID":
            result, warnings = _run_did(
                df,
                dependent_variable,
                independent_variables,
                entity_column,
                time_column,
                treatment_column,
                policy_period,
            )
        elif normalized_model == "RDD":
            result, warnings = _run_rdd(
                df,
                dependent_variable,
                independent_variables,
                running_variable,
                cutoff,
                bandwidth,
            )
        elif normalized_model == "IV-2SLS":
            result, warnings = _run_iv2sls(
                df,
                dependent_variable,
                independent_variables,
                treatment_column,
                instrument_variable,
            )
        elif normalized_model in {"SpatialLag", "SpatialError"}:
            result, warnings = _run_spatial(
                df,
                dependent_variable,
                independent_variables,
                spatial_weights,
                kind="lag" if normalized_model == "SpatialLag" else "error",
            )
        elif normalized_model in {"DoubleML-PLR", "DoubleML-IRM"}:
            result, warnings = _run_doubleml(
                df,
                dependent_variable,
                independent_variables,
                treatment_column,
                learner=doubleml_learner or "lasso_cv",
                n_folds=int(doubleml_n_folds or 5),
                kind="plr" if normalized_model == "DoubleML-PLR" else "irm",
            )
        elif normalized_model == "Logit":
            prepared, warnings = _prepare_model_frame(df, dependent_variable, independent_variables)
            result, diagnostics, extra = _run_logit_with_diag(prepared, dependent_variable, independent_variables)
            warnings = list(warnings) + extra
        elif normalized_model == "Probit":
            prepared, warnings = _prepare_model_frame(df, dependent_variable, independent_variables)
            result, diagnostics, extra = _run_probit_with_diag(prepared, dependent_variable, independent_variables)
            warnings = list(warnings) + extra
        elif normalized_model == "Poisson":
            prepared, warnings = _prepare_model_frame(df, dependent_variable, independent_variables)
            result, diagnostics, extra = _run_poisson_with_diag(prepared, dependent_variable, independent_variables)
            warnings = list(warnings) + extra
        elif normalized_model == "Negative Binomial":
            prepared, warnings = _prepare_model_frame(df, dependent_variable, independent_variables)
            result, warnings = _run_negative_binomial(prepared, dependent_variable, independent_variables, warnings)
            diagnostics = {}
        elif normalized_model == "Tobit":
            prepared, warnings = _prepare_model_frame(df, dependent_variable, independent_variables)
            result, warnings = _run_tobit(prepared, dependent_variable, independent_variables, warnings)
            diagnostics = {}
        elif normalized_model == "Quantile Regression":
            prepared, warnings = _prepare_model_frame(df, dependent_variable, independent_variables)
            result, warnings = _run_quantile_regression(
                prepared, dependent_variable, independent_variables, quantile, warnings
            )
            diagnostics = {}
        elif normalized_model == "Heckman":
            result, warnings = _run_heckman(
                df, dependent_variable, independent_variables, selection_column, treatment_column
            )
            diagnostics = {}
        elif normalized_model == "PSM":
            result, warnings = _run_psm(df, dependent_variable, independent_variables, treatment_column)
            diagnostics = {}
        elif normalized_model == "Event Study":
            result, warnings = _run_event_study(
                df, dependent_variable, independent_variables, entity_column, time_column, treatment_column, policy_period
            )
            diagnostics = {}
        elif normalized_model == "Staggered DID":
            result, warnings = _run_staggered_did(
                df, dependent_variable, independent_variables, entity_column, time_column, treatment_column
            )
            diagnostics = {}
        elif normalized_model == "Synthetic Control":
            result, warnings = _run_synthetic_control(
                df, dependent_variable, independent_variables, entity_column, time_column, treatment_column, policy_period
            )
            diagnostics = {}
        elif normalized_model == "Fuzzy RDD":
            result, warnings = _run_fuzzy_rdd(
                df,
                dependent_variable,
                independent_variables,
                running_variable,
                treatment_column,
                cutoff,
                bandwidth,
            )
            diagnostics = {}
        elif normalized_model == "GMM":
            result, warnings = _run_gmm_panel(
                df, dependent_variable, independent_variables, entity_column, time_column, instrument_variable
            )
            diagnostics = {}
        else:
            prepared, warnings = _prepare_model_frame(df, dependent_variable, independent_variables)
            result, diagnostics, extra = _run_ols_with_diag(prepared, dependent_variable, independent_variables)
            warnings = list(warnings) + extra
        return RunModelResponse(
            model_type=normalized_model,
            success=True,
            execution_status="executed",
            results=result,
            warnings=warnings,
            diagnostics=diagnostics,
        )
    except Exception as exc:
        return RunModelResponse(
            model_type=normalized_model,
            success=False,
            execution_status="failed",
            error=str(exc),
        )


def normalize_model_type(model_type: str) -> str:
    lowered = model_type.strip().lower()
    mapping = {
        "ols": "OLS",
        "logit": "Logit",
        "probit": "Probit",
        "poisson": "Poisson",
        "did": "DID",
        "rdd": "RDD",
        "iv": "IV-2SLS",
        "iv-2sls": "IV-2SLS",
        "2sls": "IV-2SLS",
        "panel fixed effects": "Panel Fixed Effects",
        "negative binomial": "Negative Binomial",
        "tobit": "Tobit",
        "heckman": "Heckman",
        "psm": "PSM",
        "event study": "Event Study",
        "staggered did": "Staggered DID",
        "synthetic control": "Synthetic Control",
        "fuzzy rdd": "Fuzzy RDD",
        "spatiallag": "SpatialLag",
        "spatial lag": "SpatialLag",
        "spatialerror": "SpatialError",
        "spatial error": "SpatialError",
        "doubleml-plr": "DoubleML-PLR",
        "doubleml-irm": "DoubleML-IRM",
        "quantile regression": "Quantile Regression",
        "gmm": "GMM",
    }
    return mapping.get(lowered, model_type.strip() or "UNKNOWN")


def _run_ols(df: pd.DataFrame, y_name: str, x_names: list[str]) -> ModelRunResults:
    result, _diag, _extra = _run_ols_with_diag(df, y_name, x_names)
    return result


def _run_ols_with_diag(
    df: pd.DataFrame, y_name: str, x_names: list[str]
) -> tuple[ModelRunResults, dict[str, Any], list[str]]:
    y = df[y_name]
    x = sm.add_constant(df[x_names], has_constant="add")
    fitted = sm.OLS(y, x).fit(cov_type="HC1")
    result = _extract_results(fitted, model_type="OLS")
    diag, extra = compute_advanced_diagnostics(
        model_type="OLS",
        y=y,
        x=df[x_names],
        residuals=fitted.resid,
        fitted_values=fitted.fittedvalues,
    )
    return result, diag, extra


def _run_logit(df: pd.DataFrame, y_name: str, x_names: list[str]) -> ModelRunResults:
    result, _diag, _extra = _run_logit_with_diag(df, y_name, x_names)
    return result


def _run_logit_with_diag(
    df: pd.DataFrame, y_name: str, x_names: list[str]
) -> tuple[ModelRunResults, dict[str, Any], list[str]]:
    y = df[y_name]
    y_values = set(y.dropna().unique().tolist())
    if not y_values.issubset({0, 1}):
        raise ValueError("Logit 要求被解释变量 Y 只能编码为 0/1。")

    x = sm.add_constant(df[x_names], has_constant="add")
    fitted = sm.Logit(y, x).fit(disp=False)
    result = _extract_results(fitted, model_type="Logit")
    result.marginal_effects = _extract_marginal_effects(fitted)
    diag, extra = compute_advanced_diagnostics(model_type="Logit", y=y, x=df[x_names])
    return result, diag, extra


def _run_probit(df: pd.DataFrame, y_name: str, x_names: list[str]) -> ModelRunResults:
    result, _diag, _extra = _run_probit_with_diag(df, y_name, x_names)
    return result


def _run_probit_with_diag(
    df: pd.DataFrame, y_name: str, x_names: list[str]
) -> tuple[ModelRunResults, dict[str, Any], list[str]]:
    y = df[y_name]
    y_values = set(y.dropna().unique().tolist())
    if not y_values.issubset({0, 1}):
        raise ValueError("Probit 要求被解释变量 Y 只能编码为 0/1。")
    x = sm.add_constant(df[x_names], has_constant="add")
    fitted = sm.Probit(y, x).fit(disp=False)
    result = _extract_results(fitted, model_type="Probit")
    result.marginal_effects = _extract_marginal_effects(fitted)
    diag, extra = compute_advanced_diagnostics(model_type="Probit", y=y, x=df[x_names])
    return result, diag, extra


def _run_poisson(df: pd.DataFrame, y_name: str, x_names: list[str]) -> ModelRunResults:
    result, _diag, _extra = _run_poisson_with_diag(df, y_name, x_names)
    return result


def _run_poisson_with_diag(
    df: pd.DataFrame, y_name: str, x_names: list[str]
) -> tuple[ModelRunResults, dict[str, Any], list[str]]:
    y = df[y_name]
    if (y < 0).any():
        raise ValueError("Poisson 要求被解释变量 Y 非负。")
    x = sm.add_constant(df[x_names], has_constant="add")
    fitted = sm.Poisson(y, x).fit(disp=False, cov_type="HC1")
    result = _extract_results(fitted, model_type="Poisson")
    diag, extra = compute_advanced_diagnostics(
        model_type="Poisson",
        y=y,
        x=df[x_names],
        residuals=getattr(fitted, "resid_response", None),
        fitted_values=getattr(fitted, "fittedvalues", None),
    )
    return result, diag, extra


def _run_panel_fixed_effects(df: pd.DataFrame, y_name: str, x_names: list[str]) -> ModelRunResults:
    y = df[y_name]
    x = df[x_names]
    fitted = PanelOLS(y, x, entity_effects=True, time_effects=True, drop_absorbed=True).fit(
        cov_type="clustered",
        cluster_entity=True,
    )
    return _extract_results(fitted, model_type="Panel Fixed Effects")


def _run_did(
    df: pd.DataFrame,
    y_name: str,
    independent_variables: list[str],
    entity_column: str | None,
    time_column: str | None,
    treatment_column: str | None,
    policy_period: float | None,
) -> tuple[ModelRunResults, list[str]]:
    y = y_name.strip()
    treatment = (treatment_column or "").strip()
    time = (time_column or "").strip()
    entity = (entity_column or "").strip()
    if not y or not treatment or not time:
        raise ValueError("DID 需要填写被解释变量、处理组列和时间列。")
    if policy_period is None:
        raise ValueError("DID 需要填写政策实施年份 policy_period。")

    controls = [
        name.strip()
        for name in independent_variables
        if name.strip() and name.strip() not in {y, treatment, time, entity}
    ]
    required = [y, treatment, time, *controls]
    if entity:
        required.append(entity)
    missing = [name for name in required if name not in df.columns]
    if missing:
        raise ValueError("数据中不存在这些字段：" + ", ".join(missing))

    work = df[required].copy()
    work["_y"] = pd.to_numeric(work[y], errors="coerce")
    work["did_treated"] = pd.to_numeric(work[treatment], errors="coerce")
    work["did_post"] = (pd.to_numeric(work[time], errors="coerce") >= float(policy_period)).astype(float)
    work["did"] = work["did_treated"] * work["did_post"]
    for name in controls:
        work[name] = pd.to_numeric(work[name], errors="coerce")
    if entity:
        work["_entity"] = work[entity].astype(str)

    rows_before = len(work)
    subset = ["_y", "did_treated", "did_post", "did", *controls]
    if entity:
        subset.append("_entity")
    work = work.replace([math.inf, -math.inf], np.nan).dropna(subset=subset)
    if len(work) < 8:
        raise ValueError("DID 完整样本量过少，无法稳定估计。")
    if set(work["did_treated"].dropna().unique().tolist()) - {0, 1, 0.0, 1.0}:
        raise ValueError("DID 处理组列应编码为 0/1。")

    # 用矩阵接口避免中文列名公式问题
    x_cols = ["did_treated", "did_post", "did", *controls]
    x = sm.add_constant(work[x_cols], has_constant="add")
    y_vec = work["_y"]
    if entity:
        fitted = sm.OLS(y_vec, x).fit(
            cov_type="cluster",
            cov_kwds={"groups": work["_entity"]},
        )
        warnings = [f"已按个体列「{entity}」聚类；政策年份={policy_period:g}。"]
    else:
        fitted = sm.OLS(y_vec, x).fit(cov_type="HC1")
        warnings = [f"未指定个体列，标准误用 HC1；政策年份={policy_period:g}。"]

    # 政策前平行趋势：相对政策年 -2/-1 的处理组差异联合检验（事件研究短窗）
    try:
        es = work.copy()
        es["_rel"] = (pd.to_numeric(es[time], errors="coerce") - float(policy_period)).round().astype(int)
        for k in (-2, -1):
            es[f"pre_{abs(k)}"] = ((es["_rel"] == k) & (es["did_treated"] > 0.5)).astype(float)
        pre_cols = [c for c in ("pre_2", "pre_1") if es[c].sum() >= 3]
        if pre_cols and entity:
            x_pre = sm.add_constant(es[["did_treated", "did_post", "did", *pre_cols, *controls]], has_constant="add")
            pre_fit = sm.OLS(es["_y"], x_pre).fit(cov_type="cluster", cov_kwds={"groups": es["_entity"]})
            hyp = ",".join(f"({c}=0)" for c in pre_cols)
            wt = pre_fit.wald_test(hyp, scalar=True)
            pre_p = float(np.asarray(wt.pvalue).reshape(-1)[0])
            warnings.append(f"政策前导联合检验 p≈{pre_p:.4g}（不显著更支持平行趋势；仍建议看完整事件研究）。")
        else:
            warnings.append("样本不足或未指定个体列，未能做政策前导联合检验；请改跑事件研究。")
    except Exception as exc:
        warnings.append(f"平行趋势前导检验未完成：{exc}")

    dropped = rows_before - len(work)
    if dropped:
        warnings.append(f"已自动剔除 {dropped} 行缺失或非数值记录。")
    return _extract_results(fitted, model_type="DID"), warnings


def _bandwidth_rule(bandwidth: float | None) -> str:
    return "用户指定" if bandwidth is not None else "默认 0.5×SD"


def _run_rdd(
    df: pd.DataFrame,
    y_name: str,
    independent_variables: list[str],
    running_variable: str | None,
    cutoff: float | None,
    bandwidth: float | None,
) -> tuple[ModelRunResults, list[str]]:
    y = y_name.strip()
    running = (running_variable or "").strip()
    if not y or not running:
        raise ValueError("RDD 需要填写被解释变量与执行变量（running）。")
    cut = 0.0 if cutoff is None else float(cutoff)
    controls = [name.strip() for name in independent_variables if name.strip() and name.strip() not in {y, running}]
    required = [y, running, *controls]
    missing = [name for name in required if name not in df.columns]
    if missing:
        raise ValueError("数据中不存在这些字段：" + ", ".join(missing))

    work = df[required].copy()
    work["_y"] = pd.to_numeric(work[y], errors="coerce")
    work["_running"] = pd.to_numeric(work[running], errors="coerce")
    for name in controls:
        work[name] = pd.to_numeric(work[name], errors="coerce")
    work = work.replace([math.inf, -math.inf], np.nan).dropna(subset=["_y", "_running", *controls])
    if work.empty:
        raise ValueError("RDD 没有可用的数值样本。")

    # 默认 0.5×SD(X)：取全样本标准差等于没做局部估计（见 model-guide §6.8）
    h = float(bandwidth) if bandwidth is not None else float(0.5 * work["_running"].std(ddof=1) or 0.0)
    if not math.isfinite(h) or h <= 0:
        raise ValueError("RDD 带宽必须为正数。")

    work["running_centered"] = work["_running"] - cut
    sample = work[work["running_centered"].abs() <= h].copy()
    if len(sample) < 8:
        raise ValueError("带宽内样本量过少，无法估计 RDD。")
    sample["above"] = (sample["running_centered"] >= 0).astype(float)
    sample["above_x_run"] = sample["above"] * sample["running_centered"]

    x_cols = ["above", "running_centered", "above_x_run", *controls]
    x = sm.add_constant(sample[x_cols], has_constant="add")
    fitted = sm.OLS(sample["_y"], x).fit(cov_type="HC1")
    n_left = int((sample["running_centered"] < 0).sum())
    n_right = int((sample["running_centered"] >= 0).sum())
    dens_p = rigorous.density_discontinuity_pvalue(sample["_running"].to_numpy(dtype=float), cut, h)
    warnings = [
        f"锐断点局部线性：cutoff={cut:g}，带宽={h:g}（{_bandwidth_rule(bandwidth)}），"
        f"带宽内 n_left={n_left}，n_right={n_right}。",
        "关注系数 above（断点处跳跃）；建议再做多组带宽敏感性分析。",
    ]
    if dens_p is not None:
        warnings.append(f"断点密度对称性（二项近似）p≈{dens_p:.4g}；显著则提示操纵风险。")
    else:
        warnings.append("带宽内样本不足以做密度对称检验。")
    return _extract_results(fitted, model_type="RDD"), warnings


def _run_iv2sls(
    df: pd.DataFrame,
    y_name: str,
    independent_variables: list[str],
    treatment_column: str | None,
    instrument_variable: str | None,
) -> tuple[ModelRunResults, list[str]]:
    y = y_name.strip()
    endog = (treatment_column or "").strip()
    instrument = (instrument_variable or "").strip()
    if not y or not endog or not instrument:
        raise ValueError("IV-2SLS 需要填写 Y、内生解释变量（处理/内生列）和工具变量。")

    controls = [
        name.strip()
        for name in independent_variables
        if name.strip() and name.strip() not in {y, endog, instrument}
    ]
    required = [y, endog, instrument, *controls]
    missing = [name for name in required if name not in df.columns]
    if missing:
        raise ValueError("数据中不存在这些字段：" + ", ".join(missing))

    work = df[required].copy()
    for name in required:
        work[name] = pd.to_numeric(work[name], errors="coerce")
    rows_before = len(work)
    work = work.replace([math.inf, -math.inf], np.nan).dropna()
    if len(work) < 10:
        raise ValueError("IV-2SLS 完整样本量过少。")

    # linearmodels 公式对非标识符列名不友好，改用矩阵接口
    dependent = work[[y]]
    endog_df = work[[endog]]
    instruments = work[[instrument]]
    if controls:
        exog = sm.add_constant(work[controls], has_constant="add")
    else:
        exog = pd.DataFrame({"const": np.ones(len(work))}, index=work.index)

    fitted = IV2SLS(dependent=dependent, exog=exog, endog=endog_df, instruments=instruments).fit(cov_type="robust")
    # 第一阶段 F（单个内生+单个工具时）
    warnings = [
        "排除限制无法由数据检验，须基于制度背景论证；系统不验证工具外生性。",
    ]
    try:
        first = fitted.first_stage
        # linearmodels 结构因版本略有差异
        f_stat = None
        if hasattr(first, "diagnostics"):
            diag = first.diagnostics
            if isinstance(diag, pd.DataFrame) and endog in diag.index and "f.stat" in diag.columns:
                f_stat = float(diag.loc[endog, "f.stat"])
        if f_stat is not None and math.isfinite(f_stat):
            warnings.insert(0, f"第一阶段 F≈{f_stat:.2f}；若偏弱请谨慎解读 2SLS 结果。")
            if f_stat < 10:
                warnings.append("弱工具风险：第一阶段 F 低于常用经验阈值 10。")
    except Exception:
        warnings.append("未能解析第一阶段 F，请自行核对工具相关性。")

    dropped = rows_before - len(work)
    if dropped:
        warnings.append(f"已自动剔除 {dropped} 行缺失或非数值记录。")
    return _extract_results(fitted, model_type="IV-2SLS"), warnings


def _run_negative_binomial(
    df: pd.DataFrame, y_name: str, x_names: list[str], base_warnings: list[str]
) -> tuple[ModelRunResults, list[str]]:
    y = df[y_name]
    if (y < 0).any():
        raise ValueError("负二项要求 Y 非负。")
    x = sm.add_constant(df[x_names], has_constant="add")
    try:
        fitted = sm.NegativeBinomial(y, x).fit(disp=False, cov_type="HC1")
    except Exception:
        from statsmodels.discrete.count_model import NegativeBinomialP

        fitted = NegativeBinomialP(y, x).fit(disp=False, cov_type="HC1")
    warnings = list(base_warnings) + ["若过度分散不显著，可对照 Poisson。"]
    return _extract_results(fitted, model_type="Negative Binomial"), warnings


def _run_tobit(
    df: pd.DataFrame, y_name: str, x_names: list[str], base_warnings: list[str]
) -> tuple[ModelRunResults, list[str]]:
    result, warnings, _diag = rigorous.run_tobit_mle(df, y_name, x_names, base_warnings)
    return result, warnings


def _run_quantile_regression(
    df: pd.DataFrame, y_name: str, x_names: list[str], quantile: float | None, base_warnings: list[str]
) -> tuple[ModelRunResults, list[str]]:
    q = 0.5 if quantile is None else float(quantile)
    if not (0 < q < 1):
        raise ValueError("quantile 须在 (0,1) 内。")
    y = df[y_name]
    x = sm.add_constant(df[x_names], has_constant="add")
    fitted = sm.QuantReg(y, x).fit(q=q)
    warnings = list(base_warnings) + [f"分位数回归目标分位 q={q:g}。"]
    return _extract_results(fitted, model_type="Quantile Regression"), warnings


def _run_heckman(
    df: pd.DataFrame,
    y_name: str,
    independent_variables: list[str],
    selection_column: str | None,
    treatment_column: str | None,
) -> tuple[ModelRunResults, list[str]]:
    sel = (selection_column or treatment_column or "").strip()
    if not sel:
        raise ValueError("Heckman 需要 selection_column（0/1 是否观测到结果）。")
    y = y_name.strip()
    x_names = [n.strip() for n in independent_variables if n.strip() and n.strip() not in {y, sel}]
    if not x_names:
        raise ValueError("Heckman 至少需要一个解释变量。")
    required = [y, sel, *x_names]
    missing = [n for n in required if n not in df.columns]
    if missing:
        raise ValueError("数据中不存在这些字段：" + ", ".join(missing))
    work = df[required].copy()
    work["_y"] = pd.to_numeric(work[y], errors="coerce")
    work["_sel"] = pd.to_numeric(work[sel], errors="coerce")
    for name in x_names:
        work[name] = pd.to_numeric(work[name], errors="coerce")
    work = work.replace([math.inf, -math.inf], np.nan).dropna(subset=["_sel", *x_names])
    if set(work["_sel"].unique()) - {0, 1, 0.0, 1.0}:
        raise ValueError("选择列须为 0/1。")
    x_sel = sm.add_constant(work[x_names], has_constant="add")
    probit = sm.Probit(work["_sel"], x_sel).fit(disp=False)
    from scipy import stats as st

    mills = st.norm.pdf(probit.fittedvalues) / np.clip(st.norm.cdf(probit.fittedvalues), 1e-6, 1.0)
    mills_series = pd.Series(mills, index=work.index)
    sel_mask = work["_sel"] > 0.5
    if sel_mask.sum() < 5:
        raise ValueError("选中样本过少。")
    y_obs = work.loc[sel_mask, "_y"]
    selected = work.loc[sel_mask, x_names].copy()
    selected["_mills"] = mills_series.loc[sel_mask].to_numpy()
    x_out = sm.add_constant(selected, has_constant="add")
    fitted = sm.OLS(y_obs, x_out).fit(cov_type="HC1")
    warnings = [
        "Heckman 两步法；排除限制须制度论证，逆米尔斯比为近似。",
        "未验证选择方程与结果方程的独立排他约束。",
    ]
    return _extract_results(fitted, model_type="Heckman"), warnings


def _run_psm(
    df: pd.DataFrame, y_name: str, independent_variables: list[str], treatment_column: str | None
) -> tuple[ModelRunResults, list[str]]:
    result, warnings, diag = rigorous.run_psm_att(df, y_name, independent_variables, treatment_column)
    warnings = list(warnings) + [f"诊断：匹配后倾向得分 SMD≈{diag.get('ps_smd_after'):.3f}"]
    return result, warnings


def _run_event_study(
    df: pd.DataFrame,
    y_name: str,
    independent_variables: list[str],
    entity_column: str | None,
    time_column: str | None,
    treatment_column: str | None,
    policy_period: float | None,
) -> tuple[ModelRunResults, list[str]]:
    result, warnings, _diag = rigorous.run_event_study(
        df, y_name, independent_variables, entity_column, time_column, treatment_column, policy_period, window=3
    )
    return result, warnings


def _run_staggered_did(
    df: pd.DataFrame,
    y_name: str,
    independent_variables: list[str],
    entity_column: str | None,
    time_column: str | None,
    treatment_column: str | None,
) -> tuple[ModelRunResults, list[str]]:
    result, warnings, _diag = rigorous.run_staggered_cs(
        df, y_name, independent_variables, entity_column, time_column, treatment_column
    )
    return result, warnings


def _run_synthetic_control(
    df: pd.DataFrame,
    y_name: str,
    independent_variables: list[str],
    entity_column: str | None,
    time_column: str | None,
    treatment_column: str | None,
    policy_period: float | None,
) -> tuple[ModelRunResults, list[str]]:
    result, warnings, _diag = rigorous.run_synthetic_control(
        df, y_name, entity_column, time_column, treatment_column, policy_period
    )
    return result, warnings


def _run_fuzzy_rdd(
    df: pd.DataFrame,
    y_name: str,
    independent_variables: list[str],
    running_variable: str | None,
    treatment_column: str | None,
    cutoff: float | None,
    bandwidth: float | None,
) -> tuple[ModelRunResults, list[str]]:
    running = (running_variable or "").strip()
    treat_col = (treatment_column or "").strip()
    y = y_name.strip()
    if not running or not treat_col:
        raise ValueError("模糊 RDD 需要 running 与 treatment（实际处理 0/1）。")
    cut = 0.0 if cutoff is None else float(cutoff)
    controls = [n for n in independent_variables if n.strip() and n.strip() not in {y, running, treat_col}]
    work = df[[y, running, treat_col, *controls]].copy()
    for c in work.columns:
        work[c] = pd.to_numeric(work[c], errors="coerce")
    work = work.replace([math.inf, -math.inf], np.nan).dropna()
    h = float(bandwidth) if bandwidth else float(work[running].std(ddof=1) or 1.0)
    work["running_centered"] = work[running] - cut
    sample = work[work["running_centered"].abs() <= h].copy()
    if len(sample) < 16:
        raise ValueError("带宽内样本过少。")
    sample["above"] = (sample["running_centered"] >= 0).astype(float)
    endog = sample[[treat_col]]
    instruments = sample[["above"]]
    exog = sm.add_constant(sample[controls], has_constant="add") if controls else pd.DataFrame(
        {"const": np.ones(len(sample))}, index=sample.index
    )
    fitted = IV2SLS(dependent=sample[[y]], exog=exog, endog=endog, instruments=instruments).fit(cov_type="robust")
    warnings = [
        f"模糊 RDD：above 作为处理在断点处的工具，cutoff={cut:g}，带宽={h:g}。",
        "LATE 解释；排除限制须制度论证。",
    ]
    return _extract_results(fitted, model_type="Fuzzy RDD"), warnings


def _run_gmm_panel(
    df: pd.DataFrame,
    y_name: str,
    independent_variables: list[str],
    entity_column: str | None,
    time_column: str | None,
    instrument_variable: str | None,
) -> tuple[ModelRunResults, list[str]]:
    entity = (entity_column or "").strip()
    time = (time_column or "").strip()
    y = y_name.strip()
    if not entity or not time:
        raise ValueError("GMM 动态面板需要 entity 与 time。")
    x_names = [n.strip() for n in independent_variables if n.strip() and n.strip() not in {y, entity, time}]
    if not x_names:
        raise ValueError("GMM 至少需要一个解释变量。")
    work = df[[entity, time, y, *x_names]].copy()
    for c in [y, *x_names]:
        work[c] = pd.to_numeric(work[c], errors="coerce")
    work = work.sort_values([entity, time]).replace([math.inf, -math.inf], np.nan).dropna()
    work["lag_y"] = work.groupby(entity)[y].shift(1)
    work["lag2_y"] = work.groupby(entity)[y].shift(2)
    work["dx_raw"] = work.groupby(entity)[x_names[0]].shift(1)
    work["dy"] = work[y] - work["lag_y"]
    work["dx"] = work[x_names[0]] - work["dx_raw"]
    work = work.dropna()
    if len(work) < 12:
        raise ValueError("GMM 差分样本过少。")
    z_col = (instrument_variable or "").strip()
    if z_col and z_col in df.columns:
        work["_z"] = pd.to_numeric(df.loc[work.index, z_col], errors="coerce")
        work = work.dropna(subset=["_z"])
        instr = work[["_z", "lag2_y"]]
        warnings = [f"差分 GMM/Anderson–Hsiao：工具=外生列「{z_col}」+ y_(t-2)。"]
    else:
        instr = work[["lag2_y"]]
        warnings = ["差分 GMM：默认工具 y_(t-2)（水平滞后作差分方程工具）。"]
    if len(work) < 12:
        raise ValueError("GMM 差分样本过少。")
    exog = sm.add_constant(pd.DataFrame({"const": np.ones(len(work))}, index=work.index), has_constant="add")
    # dx 作内生；若有更多 x 差分可扩展
    fitted = IV2SLS(dependent=work[["dy"]], exog=exog[["const"]], endog=work[["dx"]], instruments=instr).fit(
        cov_type="robust"
    )
    warnings.append("一步差分 GMM；完整系统 GMM（水平+差分）与过度识别簇 SE 仍可在后续加强。")
    return _extract_results(fitted, model_type="GMM"), warnings


def _run_spatial(
    df: pd.DataFrame,
    y_name: str,
    independent_variables: list[str],
    spatial_weights: dict | list | None,
    kind: str,
) -> tuple[ModelRunResults, list[str]]:
    try:
        result, warnings, _diag = rigorous.run_spatial_ml(
            df, y_name, independent_variables, spatial_weights, kind, _build_row_normalized_w
        )
        return result, warnings
    except Exception as primary:
        # 回退到空间 2SLS / 可行 GLS，并明确标注
        fallback_note = f"spreg ML 不可用（{primary}），已回退空间 2SLS/FGLS。"
    y = y_name.strip()
    x_names = list(dict.fromkeys(name.strip() for name in independent_variables if name.strip() and name.strip() != y))
    if not y or not x_names:
        raise ValueError("空间模型需要 Y 与至少一个 X。")
    if spatial_weights is None:
        raise ValueError("空间模型需要提供 spatial_weights（邻接边列表或经纬度列）。")

    work = df[[y, *x_names]].copy()
    for name in [y, *x_names]:
        work[name] = pd.to_numeric(work[name], errors="coerce")
    work = work.replace([math.inf, -math.inf], np.nan).dropna()
    if len(work) < 8:
        raise ValueError("空间模型完整样本量过少。")

    w = _build_row_normalized_w(len(df), spatial_weights, index_map=work.index.to_list(), full_df=df)
    yv = work[y].to_numpy(dtype=float)
    x = sm.add_constant(work[x_names], has_constant="add").to_numpy(dtype=float)
    if kind == "lag":
        wy = w @ yv
        zx = np.column_stack([x, w @ x[:, 1:]]) if x.shape[1] > 1 else np.column_stack([x, w @ x])
        gamma, *_ = np.linalg.lstsq(zx, wy, rcond=None)
        wy_hat = zx @ gamma
        regressors = np.column_stack([wy_hat, x])
        beta, *_ = np.linalg.lstsq(regressors, yv, rcond=None)
        resid = yv - regressors @ beta
        names = ["rho_W_y", "const", *x_names]
        params = pd.Series(beta, index=names)
        warnings = [fallback_note, "横截面 SAR 空间 2SLS；面板空间不在范围。"]
    else:
        beta_ols, *_ = np.linalg.lstsq(x, yv, rcond=None)
        resid = yv - x @ beta_ols
        wr = w @ resid
        lam = float(np.dot(wr, resid) / max(np.dot(wr, wr), 1e-12))
        lam = max(min(lam, 0.95), -0.95)
        y_star = yv - lam * (w @ yv)
        x_star = x - lam * (w @ x)
        beta, *_ = np.linalg.lstsq(x_star, y_star, rcond=None)
        resid = y_star - x_star @ beta
        names = ["const", *x_names]
        params = pd.Series(beta, index=names)
        warnings = [fallback_note, f"横截面 SEM 可行 GLS，lambda≈{lam:.3f}。"]

    dof = max(len(yv) - len(params), 1)
    sigma2 = float(np.sum(resid**2) / dof)
    mat = np.column_stack([w @ yv, x]) if kind == "lag" else x_star  # type: ignore[name-defined]
    try:
        cov = sigma2 * np.linalg.pinv(mat.T @ mat)
    except Exception:
        cov = np.eye(len(params)) * sigma2
    coefficients = []
    for i, name in enumerate(params.index):
        se = float(np.sqrt(max(cov[i, i], 0.0)))
        coef = float(params.iloc[i])
        t_stat = coef / se if se > 1e-12 else None
        p_value = float(2 * (1 - abs(_norm_cdf(abs(t_stat))))) if t_stat is not None else None
        coefficients.append(
            CoefficientResult(
                variable=str(name),
                coefficient=coef,
                std_error=se,
                t_statistic=t_stat,
                p_value=p_value,
            )
        )
    return ModelRunResults(sample_size=int(len(yv)), coefficients=coefficients), warnings


def _run_doubleml(
    df: pd.DataFrame,
    y_name: str,
    independent_variables: list[str],
    treatment_column: str | None,
    learner: str,
    n_folds: int,
    kind: str,
) -> tuple[ModelRunResults, list[str]]:
    y = y_name.strip()
    d_name = (treatment_column or "").strip()
    controls = [
        name.strip()
        for name in independent_variables
        if name.strip() and name.strip() not in {y, d_name}
    ]
    if not y or not d_name:
        raise ValueError("DoubleML 需要 Y 与处理变量（treatment_column）。")
    if not controls:
        raise ValueError("DoubleML 至少需要一个控制变量。")
    n_folds = max(2, min(int(n_folds), 10))

    work = df[[y, d_name, *controls]].copy()
    for name in work.columns:
        work[name] = pd.to_numeric(work[name], errors="coerce")
    work = work.replace([math.inf, -math.inf], np.nan).dropna()
    if len(work) < n_folds * 5:
        raise ValueError("DoubleML 样本量相对折数过少。")

    yv = work[y].to_numpy(dtype=float)
    dv = work[d_name].to_numpy(dtype=float)
    x = work[controls].to_numpy(dtype=float)

    try:
        import doubleml as dml
        from sklearn.ensemble import RandomForestRegressor, RandomForestClassifier
        from sklearn.linear_model import LassoCV, LogisticRegressionCV, RidgeCV
    except Exception as exc:
        raise ValueError(f"DoubleML 依赖未安装：{exc}") from exc

    ml_l, ml_m = _doubleml_learners(learner)
    if kind == "plr":
        data = dml.DoubleMLData.from_arrays(x, yv, dv)
        model = dml.DoubleMLPLR(data, ml_l=ml_l, ml_m=ml_m, n_folds=n_folds)
    else:
        # IRM 需要二值处理
        if set(np.unique(dv)).difference({0.0, 1.0}):
            raise ValueError("DoubleML-IRM 要求处理变量为 0/1。")
        data = dml.DoubleMLData.from_arrays(x, yv, dv)
        ml_g = RandomForestRegressor(n_estimators=80, random_state=0, max_depth=6)
        ml_m_cls = LogisticRegressionCV(cv=3, max_iter=400) if learner != "random_forest" else RandomForestClassifier(
            n_estimators=80, random_state=0, max_depth=6
        )
        model = dml.DoubleMLIRM(data, ml_g=ml_g, ml_m=ml_m_cls, n_folds=n_folds)
    model.fit()
    coef = float(np.asarray(model.coef).reshape(-1)[0])
    se = float(np.asarray(model.se).reshape(-1)[0])
    t_stat = coef / se if se > 1e-12 else None
    from scipy import stats

    p_value = float(2 * (1 - stats.norm.cdf(abs(t_stat)))) if t_stat is not None else None
    warnings = [
        f"DoubleML-{kind.upper()}：learner={learner}，n_folds={n_folds}。",
        "报告关注处理效应区间，不要把机器学习拟合优度当成因果证据。",
    ]
    return (
        ModelRunResults(
            sample_size=int(len(work)),
            coefficients=[
                CoefficientResult(
                    variable=d_name,
                    coefficient=coef,
                    std_error=se,
                    t_statistic=t_stat,
                    p_value=p_value,
                )
            ],
        ),
        warnings,
    )


def _doubleml_learners(learner: str):
    from sklearn.ensemble import RandomForestRegressor
    from sklearn.linear_model import LassoCV, RidgeCV

    key = (learner or "lasso_cv").strip().lower()
    if key == "ridge_cv":
        base = RidgeCV(alphas=np.logspace(-3, 3, 12))
    elif key == "random_forest":
        base = RandomForestRegressor(n_estimators=80, random_state=0, max_depth=6)
    else:
        base = LassoCV(cv=3, random_state=0, max_iter=4000)
    # PLR 需要两个回归器副本
    import copy

    return copy.deepcopy(base), copy.deepcopy(base)


def _build_row_normalized_w(
    n_full: int,
    spatial_weights: dict | list,
    index_map: list,
    full_df: pd.DataFrame,
) -> np.ndarray:
    # Keep only rows present in estimation sample; rebuild W on that subset order.
    positions = list(range(len(index_map)))
    pos_of = {idx: i for i, idx in enumerate(index_map)}
    n = len(index_map)
    w = np.zeros((n, n), dtype=float)

    if isinstance(spatial_weights, list):
        edges = spatial_weights
    elif isinstance(spatial_weights, dict) and "edges" in spatial_weights:
        edges = spatial_weights["edges"]
    elif isinstance(spatial_weights, dict) and spatial_weights.get("type") == "latlon":
        lat_col = spatial_weights.get("lat")
        lon_col = spatial_weights.get("lon")
        k = int(spatial_weights.get("k") or 4)
        if lat_col not in full_df.columns or lon_col not in full_df.columns:
            raise ValueError("经纬度权重需要 lat/lon 列。")
        coords = full_df.loc[index_map, [lat_col, lon_col]].apply(pd.to_numeric, errors="coerce").to_numpy(dtype=float)
        if np.isnan(coords).any():
            raise ValueError("经纬度存在缺失，无法生成权重。")
        for i in range(n):
            d = np.sqrt(((coords - coords[i]) ** 2).sum(1))
            d[i] = np.inf
            nn = np.argsort(d)[: max(1, k)]
            for j in nn:
                w[i, j] = 1.0
        rs = w.sum(1, keepdims=True)
        rs[rs == 0] = 1
        return w / rs
    else:
        raise ValueError("spatial_weights 格式无效：需要 edges 列表或 latlon 描述。")

    for edge in edges:
        if isinstance(edge, dict):
            i_raw, j_raw = edge.get("i"), edge.get("j")
        else:
            i_raw, j_raw = edge[0], edge[1]
        # edges may use original positional ids 0..N-1
        for a, b in ((i_raw, j_raw), (j_raw, i_raw)):
            if a in pos_of and b in pos_of:
                w[pos_of[a], pos_of[b]] = 1.0
            elif isinstance(a, (int, float)) and isinstance(b, (int, float)):
                ai, bi = int(a), int(b)
                # map from original df integer position if index is default range
                if ai in pos_of and bi in pos_of:
                    w[pos_of[ai], pos_of[bi]] = 1.0
                elif 0 <= ai < n_full and 0 <= bi < n_full:
                    # try locate labels
                    try:
                        label_a = full_df.index[ai]
                        label_b = full_df.index[bi]
                        if label_a in pos_of and label_b in pos_of:
                            w[pos_of[label_a], pos_of[label_b]] = 1.0
                    except Exception:
                        pass
    rs = w.sum(1, keepdims=True)
    if np.all(rs == 0):
        raise ValueError("空间权重在估计样本上全为零，请检查邻接边与样本对齐。")
    rs[rs == 0] = 1
    return w / rs


def _norm_cdf(x: float) -> float:
    return 0.5 * (1.0 + math.erf(x / math.sqrt(2.0)))


def _prepare_model_frame(
    df: pd.DataFrame,
    dependent_variable: str,
    independent_variables: list[str],
) -> tuple[pd.DataFrame, list[str]]:
    y_name = dependent_variable.strip()
    x_names = list(dict.fromkeys(name.strip() for name in independent_variables if name.strip()))

    if not y_name:
        raise ValueError("被解释变量 Y 不能为空。")
    if not x_names:
        raise ValueError("至少需要一个解释变量 X。")

    required_columns = [y_name, *x_names]
    missing = [name for name in required_columns if name not in df.columns]
    if missing:
        raise ValueError("数据中不存在这些字段：" + ", ".join(missing))

    prepared = df[required_columns].copy()
    for name in required_columns:
        prepared[name] = pd.to_numeric(prepared[name], errors="coerce")

    rows_before = len(prepared)
    prepared = prepared.replace([math.inf, -math.inf], np.nan).dropna()
    rows_after = len(prepared)

    if rows_after < 3:
        raise ValueError("至少需要 3 行完整数据才能估计模型。")
    if rows_after <= len(x_names) + 1:
        raise ValueError("完整样本量相对解释变量数量过少，无法稳定估计。")

    warnings = []
    dropped = rows_before - rows_after
    if dropped:
        warnings.append(f"已自动剔除 {dropped} 行缺失或非数值记录。")
    return prepared, warnings


def _prepare_panel_frame(
    df: pd.DataFrame,
    dependent_variable: str,
    independent_variables: list[str],
    entity_column: str | None,
    time_column: str | None,
) -> tuple[pd.DataFrame, list[str]]:
    y_name = dependent_variable.strip()
    x_names = list(dict.fromkeys(name.strip() for name in independent_variables if name.strip()))
    entity = (entity_column or "").strip()
    time = (time_column or "").strip()

    if not y_name:
        raise ValueError("被解释变量 Y 不能为空。")
    if not x_names:
        raise ValueError("至少需要一个解释变量 X。")
    if not entity or not time:
        raise ValueError("面板固定效应需要填写个体列和时间列。")

    required_columns = [entity, time, y_name, *x_names]
    missing = [name for name in required_columns if name not in df.columns]
    if missing:
        raise ValueError("数据中不存在这些字段：" + ", ".join(missing))

    prepared = df[required_columns].copy()
    for name in [y_name, *x_names]:
        prepared[name] = pd.to_numeric(prepared[name], errors="coerce")

    rows_before = len(prepared)
    prepared = prepared.replace([math.inf, -math.inf], np.nan).dropna(subset=required_columns)
    rows_after = len(prepared)

    if rows_after < 4:
        raise ValueError("面板固定效应至少需要 4 行完整数据。")
    if int(prepared[entity].nunique(dropna=True)) < 2:
        raise ValueError("面板固定效应至少需要 2 个个体。")
    if int(prepared[time].nunique(dropna=True)) < 2:
        raise ValueError("面板固定效应至少需要 2 个时间期。")

    warnings = ["已加入个体固定效应和时间固定效应，标准误按个体聚类。"]
    dropped = rows_before - rows_after
    if dropped:
        warnings.append(f"已自动剔除 {dropped} 行缺失或非数值记录。")

    return prepared.set_index([entity, time]).sort_index(), warnings


def _extract_marginal_effects(fitted: Any) -> list[CoefficientResult] | None:
    """Average marginal effects at sample average (statsmodels at='overall')."""
    try:
        margeff = fitted.get_margeff(at="overall")
    except Exception:
        return None
    try:
        frame = margeff.summary_frame()
    except Exception:
        return None
    coefficients: list[CoefficientResult] = []
    for variable in frame.index:
        row = frame.loc[variable]
        coefficients.append(
            CoefficientResult(
                variable=str(variable),
                coefficient=_safe_float(row.get("dy/dx") if hasattr(row, "get") else getattr(row, "dy/dx", None)),
                std_error=_safe_float(row.get("Std. Err.") if hasattr(row, "get") else getattr(row, "Std. Err.", None)),
                t_statistic=_safe_float(row.get("z") if hasattr(row, "get") else getattr(row, "z", None)),
                p_value=_safe_float(row.get("Pr(>|z|)") if hasattr(row, "get") else getattr(row, "Pr(>|z|)", None)),
                ci_lower=_safe_float(row.get("Conf. Int. Low") if hasattr(row, "get") else None),
                ci_upper=_safe_float(
                    row.get("Cont. Int. Hi.")
                    if hasattr(row, "get")
                    else getattr(row, "Cont. Int. Hi.", None)
                ),
            )
        )
    return coefficients or None


def _extract_results(fitted: Any, model_type: str) -> ModelRunResults:
    params = fitted.params
    conf_int = fitted.conf_int()
    coefficients = []
    for variable in params.index:
        coefficients.append(
            CoefficientResult(
                variable=str(variable),
                coefficient=_safe_float(_series_get(params, variable)),
                std_error=_safe_float(_series_get(getattr(fitted, "bse", getattr(fitted, "std_errors", None)), variable)),
                t_statistic=_safe_float(_series_get(getattr(fitted, "tvalues", getattr(fitted, "tstats", None)), variable)),
                p_value=_safe_float(_series_get(getattr(fitted, "pvalues", None), variable)),
                ci_lower=_safe_float(_conf_int_value(conf_int, variable, 0)),
                ci_upper=_safe_float(_conf_int_value(conf_int, variable, 1)),
            )
        )

    f_statistic = getattr(fitted, "fvalue", None)
    f_pvalue = getattr(fitted, "f_pvalue", None)
    if model_type in {"Panel Fixed Effects", "IV-2SLS"}:
        stat = getattr(fitted, "f_statistic", None)
        f_statistic = getattr(stat, "stat", f_statistic)
        f_pvalue = getattr(stat, "pval", f_pvalue)

    r_models = {"OLS", "Panel Fixed Effects", "DID", "RDD", "IV-2SLS"}
    return ModelRunResults(
        sample_size=int(getattr(fitted, "nobs", 0)),
        r_squared=_safe_float(getattr(fitted, "rsquared", None)) if model_type in r_models else None,
        r_squared_adjusted=_safe_float(getattr(fitted, "rsquared_adj", None)) if model_type == "OLS" else None,
        f_statistic=_safe_float(f_statistic),
        f_pvalue=_safe_float(f_pvalue),
        log_likelihood=_safe_float(getattr(fitted, "llf", None)),
        coefficients=coefficients,
    )


def _series_get(values: Any, key: Any) -> Any:
    if values is None:
        return None
    if hasattr(values, "get"):
        return values.get(key)
    try:
        return values[key]
    except (KeyError, TypeError, IndexError):
        return None


def _conf_int_value(conf_int: Any, variable: Any, position: int) -> Any:
    if variable not in getattr(conf_int, "index", []):
        return None
    try:
        return conf_int.iloc[conf_int.index.get_loc(variable), position]
    except (AttributeError, IndexError, KeyError, TypeError):
        return None


def _safe_float(value: Any) -> float | None:
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    if math.isnan(number) or math.isinf(number):
        return None
    return number
