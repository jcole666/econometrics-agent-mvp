from __future__ import annotations

from sidecar.schemas import ModelRequest


def select_model(request: ModelRequest) -> tuple[str, str, list[str]]:
    text = request.research_question.lower()
    entity_column = request.entity_column or _find_column(
        request.columns,
        ["city", "province", "region", "county", "district", "firm", "company", "entity", "城市", "省份", "地区", "企业"],
        exclude=["pilot", "policy", "treat", "post", "试点", "政策", "处理"],
    )
    time_column = request.time_column or _find_column(request.columns, ["year", "time", "date", "month", "年份", "时间", "日期", "月份"])
    treatment_column = request.treatment_column or _find_column(request.columns, ["treat", "treated", "policy", "pilot", "post", "did", "试点", "政策", "处理"])

    if request.running_variable or _has_any(text, ["rdd", "regression discontinuity", "discontinuity", "cutoff", "threshold", "断点", "门槛", "fuzzy rdd", "模糊断点"]):
        if _has_any(text, ["fuzzy", "模糊"]):
            return (
                "Fuzzy RDD",
                "研究问题像模糊断点（断点改变处理概率）。本版可以真实估计：用断点处 above 作为处理的工具变量跑 2SLS，报告第一阶段强度与 LATE。",
                ["确认执行变量与断点", "检查断点处处理概率跳跃", "弱工具与连续性假设", "替代：锐断点 RDD 或 IV-2SLS"],
            )
        return (
            "RDD",
            "研究问题涉及断点、门槛或 cutoff。优先按 RDD 整理识别策略，但需要把断点附近的样本连续性、操纵检验和带宽选择讲清楚。",
            ["确认执行变量与断点", "检查断点两侧样本量和协变量连续性", "比较不同带宽和多项式阶数", "替代模型：局部线性回归或安慰剂断点"],
        )

    if (treatment_column and time_column and _has_any(text, ["did", "difference in differences", "policy", "pilot", "before and after", "treated", "control group", "双重差分", "政策", "试点", "处理组", "对照组"])) or _has_any(
        text,
        ["did", "difference in differences", "双重差分"],
    ):
        if _has_any(text, ["staggered", "交错", "异时", "rollout", "分批"]):
            return (
                "Staggered DID",
                "处理时点可能交错。本版按 CS 风格组-时 ATT 估计，不套用简单 TWFE；报告时说明对照组是「从未处理」还是「尚未处理」。",
                ["确认各单位处理时点", "检查政策前趋势", "谨慎使用双向固定效应加权", "替代：事件研究或合成控制"],
            )
        return (
            "DID",
            f"数据中可以找到处理/政策变量 {_quote(treatment_column)} 和时间变量 {_quote(time_column)}，研究问题也具有政策评估特征。建议优先按 DID 组织识别路径，而不是只做普通相关性回归。",
            ["确认处理组、政策后和交互项定义", "检查政策前平行趋势", "加入个体和时间固定效应", "替代模型：事件研究、安慰剂检验或面板固定效应"],
        )

    if request.instrument_variable or _has_any(text, ["iv", "2sls", "instrument", "endogeneity", "工具变量", "内生性", "gmm"]):
        if _has_any(text, ["gmm", "广义矩", "动态面板"]):
            return (
                "GMM",
                "研究问题提到 GMM/动态面板矩条件。本版跑一步差分 GMM；系统 GMM（Blundell–Bond）尚未接入，需要时先说明。",
                ["写清矩条件", "过度识别与弱工具诊断", "工具扩散风险", "替代：IV-2SLS 或固定效应"],
            )
        return (
            "IV-2SLS",
            "研究问题已经提到内生性或工具变量。建议按 IV-2SLS 组织模型，但重点不在公式本身，而在工具变量相关性和排除限制是否可信。",
            ["确认内生解释变量和工具变量", "报告第一阶段相关性和弱工具变量检验", "说明排除限制的理论依据", "替代模型：滞后变量、固定效应或稳健性边界分析"],
        )

    if _has_any(text, ["synthetic control", "合成控制", "scm"]):
        return (
            "Synthetic Control",
            "研究设计像少数处理单位的合成控制。本版用凸权重 + 供体安慰剂估计，先整理好供体池与预处理拟合目标。",
            ["确认处理单位与供体池", "检查预处理拟合", "安慰剂检验", "替代：DID 或面板固定效应"],
        )

    if _has_any(text, ["spatial", "空间计量", "空间滞后", "空间误差", "sar", "sem"]):
        model = "SpatialError" if _has_any(text, ["误差", "sem", "error"]) else "SpatialLag"
        return (
            model,
            "研究问题涉及空间依赖。本版可估计空间滞后/误差，先把权重矩阵准备好（邻接或经纬度）；横截面设定，不覆盖面板空间。",
            ["准备空间权重", "确认横截面设定（面板空间不在范围）", "报告空间参数显著性", "替代：OLS/面板固定效应 + 聚类"],
        )

    if _has_any(text, ["doubleml", "double ml", "双重机器学习", "debiased", "高维控制"]):
        return (
            "DoubleML-PLR",
            "高维或灵活控制场景可考虑 DoubleML。本版可估计 PLR / IRM，前提是处理变量与控制集明确，并说明它不解决不可观测混淆。",
            ["指定学习器与交叉拟合折数", "区分 PLR/IRM 设定", "报告效应区间而非 ML 拟合优度", "替代：IV-2SLS 或面板固定效应"],
        )

    if _has_any(text, ["heckman", "样本选择", "selection"]):
        return (
            "Heckman",
            "结果可能只在选中样本中可观测。本版用两步 Heckman 估计，请先准备选择方程与排除限制。",
            ["定义选择方程", "论证排除限制", "报告逆米尔斯比", "替代：截断样本上的谨慎 OLS"],
        )

    if _has_any(text, ["匹配", "psm", "propensity", "倾向得分"]):
        return (
            "PSM",
            "可观测选择下可考虑倾向得分匹配。本版用共同支撑修剪 + 卡尺 1:1 + bootstrap 标准误，重点看平衡性。",
            ["选择协变量", "共同支撑", "平衡性检验", "替代：回归调整或双重稳健方法"],
        )

    if _has_any(text, ["tobit", "归并", "删失", "censored", "堆积在0"]):
        return (
            "Tobit",
            "结果存在归并/删失特征。本版用左归并 MLE 估计，先确认归并点，再决定要不要拿 OLS 做对照。",
            ["确认归并点", "报告边际效应口径", "正态假设敏感性", "替代：两部模型或样本选择模型"],
        )

    if _has_any(text, ["count", "计数", "次数", "专利数", "poisson", "负二项", "nbreg"]):
        if _has_any(text, ["负二项", "overdispers", "过度分散", "nbreg"]):
            return (
                "Negative Binomial",
                "计数且可能过度分散。本版可直接估计负二项，并与 Poisson 对照看均值-方差关系。",
                ["检查方差是否远大于均值", "对照 Poisson", "报告发生率比", "替代：Poisson 或线性模型对数变换"],
            )
        return (
            "Poisson",
            "被解释变量像计数结果。建议先用 Poisson 作为计数基准，并检查过度分散。",
            ["确认 Y 非负", "检查过度分散", "使用稳健标准误", "替代：负二项或 OLS（对数）"],
        )

    if entity_column and time_column:
        return (
            "Panel Fixed Effects",
            f"数据包含个体/地区列 {_quote(entity_column)} 和时间列 {_quote(time_column)}，更像面板数据。建议先用双向固定效应作为主线，控制城市不随时间变化的特征和共同年份冲击，再讨论核心解释变量的识别风险。",
            ["确认个体固定效应和时间固定效应设定", "使用聚类稳健标准误", "比较加入控制变量前后的核心系数", "替代模型：OLS 基准、DID 或带滞后项的面板模型"],
        )

    if _has_any(text, ["probability", "binary", "default", "choice", "yes/no", "logit", "probit", "0/1", "是否", "概率", "二分类"]):
        if _has_any(text, ["probit"]):
            return (
                "Probit",
                "被解释变量是二分类，且你点名 Probit。系数在潜变量尺度，解释概率请看边际效应。",
                ["确认 Y 是否编码为 0/1", "检查类别是否严重不平衡", "报告边际效应或预测概率", "替代模型：Logit 或线性概率模型"],
            )
        return (
            "Logit",
            "被解释变量看起来是二分类结果。Logit 更适合作为第一版模型，但结果解释应转成边际效应或预测概率，避免直接把系数当作线性影响。",
            ["确认 Y 是否编码为 0/1", "检查类别是否严重不平衡", "报告边际效应或预测概率", "替代模型：Probit 或线性概率模型"],
        )

    if _has_any(text, ["quantile", "分位数", "中位数回归"]):
        return (
            "Quantile Regression",
            "你关心分布不同分位点的效应。本版可直接估计分位数回归，先选定分位点，再和 OLS 的均值效应对照。",
            ["选定分位点", "报告分位系数差异", "注意推断方法", "替代：OLS 或分位处理效应框架"],
        )

    return (
        "OLS",
        "当前字段结构没有明确显示面板、政策冲击、断点或工具变量。建议先用 OLS 建立可解释的基准模型，并把结论限定为相关性证据。",
        ["确认 Y 是连续变量", "检查缺失值、异常值和多重共线性", "使用稳健标准误", "替代模型：加入固定效应、Logit 或 IV-2SLS，取决于研究设计"],
    )


def _has_any(text: str, keywords: list[str]) -> bool:
    return any(keyword.lower() in text for keyword in keywords)


def _find_column(columns: list[str], keywords: list[str], exclude: list[str] | None = None) -> str | None:
    excluded = [item.lower() for item in (exclude or [])]
    lowered_keywords = [item.lower() for item in keywords]
    for column in columns:
        lowered = column.lower()
        if excluded and any(item in lowered for item in excluded):
            continue
        if any(keyword in lowered for keyword in lowered_keywords):
            return column
    return None


def _quote(value: str | None) -> str:
    return f"`{value}`" if value else "相关字段"
