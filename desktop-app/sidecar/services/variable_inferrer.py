from __future__ import annotations

import json
import re
from typing import Any

from sidecar.schemas import InferVariablesRequest, InferVariablesResponse
from sidecar.services.maas_client import MaasUnavailable, llm_provider_name, maas_chat

SYSTEM_PROMPT = """你负责根据研究问题和字段画像识别计量模型变量。
只返回 JSON，字段包括 dependent_variable, independent_variables, entity_column,
time_column, treatment_column, running_variable, instrument_variable,
selection_column, policy_period, quantile, cutoff, bandwidth, hints, reasoning。
hints 为中文提示字符串数组（例如断点变量为何被选中）。
数值字段可为 null；列名必须来自用户提供的字段列表。reasoning 用中文。"""


def infer_variables(request: InferVariablesRequest) -> InferVariablesResponse:
    fallback = _infer_variables_rules(request)
    try:
        content = maas_chat(_build_messages(request), request.llm_config)
        raw = _parse_json_content(content)
        return _normalize_response(raw, request, provider=llm_provider_name(request.llm_config))
    except MaasUnavailable as exc:
        fallback.maas_error = str(exc)
        return fallback
    except ValueError as exc:
        fallback.maas_error = f"MaaS 变量识别结果不可用，已使用本地规则。{exc}"
        return fallback


def _build_messages(request: InferVariablesRequest) -> list[dict[str, str]]:
    return [
        {"role": "system", "content": SYSTEM_PROMPT},
        {"role": "user", "content": json.dumps(_dump_model(request), ensure_ascii=False)},
    ]


def _infer_variables_rules(request: InferVariablesRequest) -> InferVariablesResponse:
    columns = [column.name for column in request.columns]
    lower_names = {name: name.lower() for name in columns}
    question = request.research_question.lower()

    entity_column = _find_first(columns, lower_names, ["id", "entity", "person", "firm", "company", "city", "province", "个体", "城市", "公司"])
    time_column = _find_first(columns, lower_names, ["year", "time", "date", "month", "post", "年份", "时间", "月份"])
    treatment_column = _find_first(columns, lower_names, ["treat", "treated", "policy", "group", "did", "处理", "政策", "实验组"])
    running_variable = _find_first(columns, lower_names, ["running", "score", "grade", "cutoff", "threshold", "分数", "成绩", "门槛", "断点", "margin"])
    instrument_variable = _find_first(columns, lower_names, ["instrument", "iv", "z_", "工具"])
    selection_column = _find_first(
        columns, lower_names, ["select", "selection", "in_sample", "employed", "选择", "样本"]
    )

    dependent_variable = _guess_dependent_variable(columns, lower_names, question)
    excluded = {dependent_variable, entity_column, time_column, instrument_variable}
    independent_variables = [
        name
        for name in columns
        if name not in excluded and not _is_obvious_identifier(name, lower_names[name])
    ]

    if treatment_column and treatment_column != dependent_variable and treatment_column not in independent_variables:
        independent_variables.append(treatment_column)

    reasoning = "已根据研究问题关键词和字段名进行本地规则识别。"
    if dependent_variable is None:
        reasoning = "未能稳定识别被解释变量 Y，请手动确认。"

    policy_period = _guess_policy_period(question, time_column, columns, lower_names)
    quantile = _guess_quantile(question)
    wants_rdd = _mentions_any(question, ["rdd", "断点", "门槛", "cutoff", "分数线", "fuzzy"])
    looks_like_running = bool(
        running_variable
        and any(k in lower_names[running_variable] for k in ["running", "score", "grade", "分数", "成绩", "margin"])
    )
    running_out = running_variable if (wants_rdd or looks_like_running) else None
    cutoff = 0.0 if wants_rdd else None
    bandwidth = None
    hints: list[str] = []
    if running_out:
        hints.append(
            f"断点/执行变量候选：「{running_out}」。可点「扫描断点」自动建议 cutoff 与带宽，确认后再估计。"
        )
    elif wants_rdd:
        hints.append(
            "研究问题像 RDD，但未从列名识别到执行变量。请手动指定含分数/成绩/running 的列，或先扫描数值列。"
        )
    if instrument_variable:
        hints.append(f"工具变量候选：「{instrument_variable}」。排除限制需制度论证，系统不验证外生。")
    if selection_column and _mentions_any(question, ["heckman", "样本选择", "selection"]):
        hints.append(f"Heckman 选择列候选：「{selection_column}」。")

    return InferVariablesResponse(
        dependent_variable=dependent_variable,
        independent_variables=independent_variables,
        entity_column=entity_column,
        time_column=time_column,
        treatment_column=treatment_column,
        running_variable=running_out,
        instrument_variable=instrument_variable,
        selection_column=selection_column if _mentions_any(question, ["heckman", "样本选择", "selection"]) else None,
        policy_period=policy_period,
        quantile=quantile,
        cutoff=cutoff,
        bandwidth=bandwidth,
        hints=hints,
        reasoning=reasoning,
        provider="rules",
    )


def _guess_dependent_variable(columns: list[str], lower_names: dict[str, str], question: str) -> str | None:
    groups = [
        (["income", "wage", "salary", "earnings", "收入", "工资", "薪资"], ["income", "wage", "salary", "pay", "earnings"]),
        (["default", "违约"], ["default", "违约"]),
        (["score", "grade", "achievement", "成绩", "分数"], ["score", "grade", "成绩", "分数"]),
        (["admit", "admission", "录取"], ["admit", "admission", "录取"]),
        (["employment", "job", "就业"], ["employment", "employ", "job", "就业"]),
        (["profit", "利润"], ["profit", "利润"]),
        (["gdp", "output", "产出"], ["gdp", "output", "产出"]),
        (["innovation", "patent", "r&d", "research", "创新", "专利", "研发"], ["innovation", "patent", "r_d", "rnd", "research", "创新", "专利", "研发"]),
    ]
    for question_terms, column_terms in groups:
        if _mentions_any(question, question_terms):
            found = _find_first(columns, lower_names, column_terms)
            if found:
                return found

    for name in columns:
        if not _is_obvious_identifier(name, lower_names[name]):
            return name
    return None


def _normalize_response(raw: dict[str, Any], request: InferVariablesRequest, provider: str) -> InferVariablesResponse:
    valid = {column.name for column in request.columns}
    dependent_variable = _valid_name(raw.get("dependent_variable"), valid)
    independent_variables = []
    for item in raw.get("independent_variables", []):
        name = _valid_name(item, valid)
        if name and name != dependent_variable:
            independent_variables.append(name)

    return InferVariablesResponse(
        dependent_variable=dependent_variable,
        independent_variables=list(dict.fromkeys(independent_variables)),
        entity_column=_valid_name(raw.get("entity_column"), valid),
        time_column=_valid_name(raw.get("time_column"), valid),
        treatment_column=_valid_name(raw.get("treatment_column"), valid),
        running_variable=_valid_name(raw.get("running_variable"), valid),
        instrument_variable=_valid_name(raw.get("instrument_variable"), valid),
        selection_column=_valid_name(raw.get("selection_column"), valid),
        policy_period=_as_optional_float(raw.get("policy_period")),
        quantile=_as_optional_float(raw.get("quantile")),
        cutoff=_as_optional_float(raw.get("cutoff")),
        bandwidth=_as_optional_float(raw.get("bandwidth")),
        hints=_as_hint_list(raw.get("hints")),
        reasoning=str(raw.get("reasoning") or "MaaS 已返回变量识别结果，建议人工确认后使用。").strip(),
        provider=provider,
    )


def _parse_json_content(content: str) -> dict[str, Any]:
    text = content.strip()
    if text.startswith("```"):
        lines = text.splitlines()[1:]
        if lines and lines[-1].strip().startswith("```"):
            lines = lines[:-1]
        text = "\n".join(lines).strip()

    try:
        value = json.loads(text)
    except json.JSONDecodeError:
        start = text.find("{")
        end = text.rfind("}")
        if start == -1 or end <= start:
            raise ValueError("未返回 JSON 对象。")
        value = json.loads(text[start : end + 1])

    if not isinstance(value, dict):
        raise ValueError("JSON 顶层不是对象。")
    return value


def _find_first(columns: list[str], lower_names: dict[str, str], keywords: list[str]) -> str | None:
    lowered_keywords = [keyword.lower() for keyword in keywords]
    for name in columns:
        lowered = lower_names[name]
        if any(keyword in lowered for keyword in lowered_keywords):
            return name
    return None


def _valid_name(value: Any, valid: set[str]) -> str | None:
    if not isinstance(value, str):
        return None
    value = value.strip()
    return value if value in valid else None


def _is_obvious_identifier(name: str, lowered: str) -> bool:
    return (
        lowered == "id"
        or lowered.endswith("_id")
        or lowered.endswith("_code")
        or lowered in {"uuid", "index", "编号", "city", "province", "region", "城市", "省份", "区域"}
    )


def _mentions_any(text: str, keywords: list[str]) -> bool:
    return any(keyword.lower() in text for keyword in keywords)


def _as_optional_float(value: Any) -> float | None:
    if value is None or value == "":
        return None
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def _as_hint_list(value: Any) -> list[str]:
    if value is None:
        return []
    if isinstance(value, str):
        text = value.strip()
        return [text] if text else []
    if isinstance(value, list):
        return [str(item).strip() for item in value if str(item).strip()]
    return []


def _guess_policy_period(question: str, time_column: str | None, columns: list[str], lower_names: dict[str, str]) -> float | None:
    if not _mentions_any(question, ["did", "双重差分", "政策", "事件研究", "event", "合成控制", "synthetic"]):
        return None
    years = [int(y) for y in re.findall(r"(20\d{2}|19\d{2})", question)]
    if years:
        return float(max(years))
    if time_column:
        return None
    return 2020.0


def _guess_quantile(question: str) -> float | None:
    if not _mentions_any(question, ["分位", "quantile", "中位数", "median"]):
        return None
    hits = re.findall(r"0\.\d+|τ\s*=\s*(0\.\d+)", question)
    if hits:
        try:
            return float(hits[0].replace("τ=", "").strip())
        except ValueError:
            pass
    return 0.5


def _dump_model(model: Any) -> dict[str, Any]:
    if hasattr(model, "model_dump"):
        return model.model_dump(exclude={"llm_config"})
    return model.dict(exclude={"llm_config"})
