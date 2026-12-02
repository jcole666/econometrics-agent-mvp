"""计量模型目录：可估计 / 规划中 的统一事实来源。"""

from __future__ import annotations

from typing import Any, Literal

Status = Literal["executed", "planned"]

# 目录尽量覆盖常用应用计量与因果识别；executed 才允许 /run-model 真实估计。
MODEL_CATALOG: list[dict[str, Any]] = [
    {
        "id": "OLS",
        "label": "OLS 线性回归",
        "family": "基准回归",
        "status": "executed",
        "summary": "连续结果的基准相关回归，HC1 稳健标准误。",
        "keywords": ["ols", "线性", "相关", "基准"],
    },
    {
        "id": "Logit",
        "label": "Logit 二元选择",
        "family": "离散选择",
        "status": "executed",
        "summary": "Y 为 0/1 的逻辑回归；系数需配合边际效应解释。",
        "keywords": ["logit", "二分类", "概率", "是否"],
    },
    {
        "id": "Probit",
        "label": "Probit 二元选择",
        "family": "离散选择",
        "status": "executed",
        "summary": "正态潜变量假设下的二元选择模型。",
        "keywords": ["probit", "二分类", "概率"],
    },
    {
        "id": "Poisson",
        "label": "Poisson 计数回归",
        "family": "计数与受限",
        "status": "executed",
        "summary": "计数或非负结果的泊松回归（基准）。",
        "keywords": ["poisson", "计数", "次数", "专利数"],
    },
    {
        "id": "Panel Fixed Effects",
        "label": "面板双向固定效应",
        "family": "面板",
        "status": "executed",
        "summary": "个体+时间固定效应，个体聚类稳健标准误。",
        "keywords": ["panel", "固定效应", "面板", "twfe"],
    },
    {
        "id": "DID",
        "label": "DID 双重差分",
        "family": "因果识别",
        "status": "executed",
        "summary": "处理组×政策后交互；需平行趋势论证。",
        "keywords": ["did", "双重差分", "政策", "试点", "处理组"],
    },
    {
        "id": "RDD",
        "label": "RDD 断点回归",
        "family": "因果识别",
        "status": "executed",
        "summary": "锐断点局部线性；带宽与操纵风险需报告。",
        "keywords": ["rdd", "断点", "阈值", "cutoff"],
    },
    {
        "id": "IV-2SLS",
        "label": "IV-2SLS 工具变量",
        "family": "因果识别",
        "status": "executed",
        "summary": "两阶段最小二乘；排除限制须制度论证。",
        "keywords": ["iv", "2sls", "工具变量", "内生"],
    },
    {
        "id": "Negative Binomial",
        "label": "负二项计数回归",
        "family": "计数与受限",
        "status": "executed",
        "summary": "过度分散计数数据；NB2/ P 型 MLE。",
        "keywords": ["负二项", "nbreg", "过度分散"],
    },
    {
        "id": "Tobit",
        "label": "Tobit 归并回归",
        "family": "计数与受限",
        "status": "executed",
        "summary": "左侧归并 Tobit；简化 MLE。",
        "keywords": ["tobit", "归并", "删失", "censored"],
    },
    {
        "id": "Heckman",
        "label": "Heckman 样本选择",
        "family": "选择与匹配",
        "status": "executed",
        "summary": "两步 Heckman；需 selection 列。",
        "keywords": ["heckman", "样本选择", "mills"],
    },
    {
        "id": "PSM",
        "label": "倾向得分匹配",
        "family": "选择与匹配",
        "status": "executed",
        "summary": "最近邻 PSM；报告 ATT。",
        "keywords": ["psm", "匹配", "倾向得分"],
    },
    {
        "id": "Event Study",
        "label": "事件研究",
        "family": "因果识别",
        "status": "executed",
        "summary": "相对事件窗口 [-1,0,+1] 动态系数。",
        "keywords": ["事件研究", "event study", "动态效应"],
    },
    {
        "id": "Staggered DID",
        "label": "交错 DID",
        "family": "因果识别",
        "status": "executed",
        "summary": "按行采纳年的简化交错 DID。",
        "keywords": ["staggered", "交错", "callaway", "异质性"],
    },
    {
        "id": "Synthetic Control",
        "label": "合成控制",
        "family": "因果识别",
        "status": "executed",
        "summary": "单处理单位简化 SCM。",
        "keywords": ["synthetic", "合成控制", "scm"],
    },
    {
        "id": "Fuzzy RDD",
        "label": "模糊断点回归",
        "family": "因果识别",
        "status": "executed",
        "summary": "断点处 above 作工具的 2SLS LATE。",
        "keywords": ["fuzzy", "模糊断点"],
    },
    {
        "id": "SpatialLag",
        "label": "空间滞后 SAR",
        "family": "空间计量",
        "status": "executed",
        "summary": "横截面 y 的空间依赖；需权重矩阵。",
        "keywords": ["空间滞后", "sar", "spatial lag"],
    },
    {
        "id": "SpatialError",
        "label": "空间误差 SEM",
        "family": "空间计量",
        "status": "executed",
        "summary": "横截面误差空间相关；需权重矩阵。",
        "keywords": ["空间误差", "sem", "spatial error"],
    },
    {
        "id": "DoubleML-PLR",
        "label": "DoubleML 部分线性",
        "family": "机器学习因果",
        "status": "executed",
        "summary": "高维控制下的部分线性双重机器学习。",
        "keywords": ["doubleml", "dml", "部分线性", "plr"],
    },
    {
        "id": "DoubleML-IRM",
        "label": "DoubleML 交互回归",
        "family": "机器学习因果",
        "status": "executed",
        "summary": "交互回归设定下的双重机器学习。",
        "keywords": ["doubleml", "irm", "交互"],
    },
    {
        "id": "Quantile Regression",
        "label": "分位数回归",
        "family": "基准回归",
        "status": "executed",
        "summary": "QuantReg；默认 median q=0.5。",
        "keywords": ["分位数", "quantile", "异质性分布"],
    },
    {
        "id": "GMM",
        "label": "GMM 广义矩",
        "family": "因果识别",
        "status": "executed",
        "summary": "差分 GMM（滞后 Y 或指定工具）。",
        "keywords": ["gmm", "广义矩", "arellano"],
    },
]


def executed_model_ids() -> set[str]:
    return {item["id"] for item in MODEL_CATALOG if item["status"] == "executed"}


def catalog_payload() -> dict[str, Any]:
    return {
        "models": MODEL_CATALOG,
        "executed_count": len(executed_model_ids()),
        "planned_count": sum(1 for item in MODEL_CATALOG if item["status"] == "planned"),
    }


def get_model_entry(model_id: str) -> dict[str, Any] | None:
    needle = model_id.strip().lower()
    for item in MODEL_CATALOG:
        if item["id"].lower() == needle:
            return item
    return None
