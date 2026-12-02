from __future__ import annotations

import json
import os
import re
from typing import Any

from sidecar.schemas import ChatAction, ChatRequest, ChatResponse
from sidecar.services.maas_client import MaasUnavailable, llm_provider_name, maas_chat, parse_json_content

CHAT_SYSTEM_PROMPT = """你叫小计，是一个计量建模工作台助手。
回答要围绕用户上传的数据、变量选择、模型推荐、生成代码和模型结果展开。
如果上下文里有数据概览、关系线索、研究路径、风险边界、「本地模型指南」或「本地案例库相似度检索结果」，优先结合这些信息回答，不要只给泛泛的计量学模板。
匹配到的案例只用于启发识别设计与变量角色，禁止编造 DOI、文献条目或估计系数。
若上下文含 missing_checks / 项目记忆，应提示用户还欠哪些检验，并只能引用指南里出现过的检验名。
用中文给出清楚、可执行的建模建议。
回答必须使用 Markdown 分块：用标题组织段落，用列表列出步骤和检查项；公式单独成行或放在 $$ 中；代码必须放在三反引号代码块中。

你还可以直接操作工作台。若用户明确要求填写、切换、运行或推断，在回复末尾追加一个 actions 代码块，格式严格如下：
```actions
[{"type":"set_question","value":"..."},{"type":"goto_step","step":2},{"type":"infer_variables"}]
```
可用 type：
- set_question / set_dependent / set_independent / set_entity / set_time / set_treatment / set_running / set_instrument / set_selection / set_policy_period / set_quantile / set_cutoff / set_bandwidth / set_model（value 为字符串；多个解释变量用英文逗号分隔；数值参数用数字字符串）
- goto_step（step 为 1-4）
- run_profile / infer_dictionary / infer_variables / match_cases / recommend_model / run_model / open_settings / confirm_dictionary
只在需要真正改动工作台时输出 actions；纯问答不要输出。actions 里的列名必须来自上下文已有字段。"""

CHAT_CONFIG_MESSAGE = "请先在右上角设置里补全模型配置，保存后再发送问题。"

_ACTIONS_BLOCK = re.compile(r"```actions\s*([\s\S]*?)```", re.IGNORECASE)
_SET_Y = re.compile(
    r"(?:把|将)?\s*[「\"']?([^「\"'，,。；;]+)[」\"']?\s*(?:设为|设成|作为)\s*Y",
    re.IGNORECASE,
)
_SET_X = re.compile(
    r"(?:把|将)?\s*[「\"']?([^「\"'，,。；;]+)[」\"']?\s*(?:设为|设成|作为)\s*X",
    re.IGNORECASE,
)


def chat_with_agent(request: ChatRequest) -> ChatResponse:
    skill_reply = _maybe_run_identification_skill(request)
    if skill_reply is not None:
        return skill_reply

    missing = _missing_model_config(request)
    if missing:
        if _env_maas_available():
            try:
                raw = maas_chat(_build_messages(request), None).strip()
                if raw:
                    reply, actions = _split_reply_and_actions(raw)
                    return ChatResponse(
                        reply=reply or "已收到，正在按你的指令调整工作台。",
                        provider=llm_provider_name(None),
                        actions=actions,
                    )
            except MaasUnavailable:
                pass
        return _local_offline_chat(request)

    try:
        raw = maas_chat(_build_messages(request), request.llm_config).strip()
        if raw:
            reply, actions = _split_reply_and_actions(raw)
            return ChatResponse(
                reply=reply or "已收到，正在按你的指令调整工作台。",
                provider=llm_provider_name(request.llm_config),
                actions=actions,
            )
    except MaasUnavailable as exc:
        offline = _local_offline_chat(request)
        if offline.actions:
            return offline
        message = f"模型连接失败，请检查 API Key、请求地址、模型名称或网络。{exc}"
        return ChatResponse(reply=message, provider="model_error", maas_error=str(exc), actions=[])

    return ChatResponse(
        reply="模型没有返回内容，请稍后重试。",
        provider=llm_provider_name(request.llm_config),
        maas_error="模型没有返回内容。",
        actions=[],
    )


def _env_maas_available() -> bool:
    from sidecar.services.maas_client import _get_api_key, _is_disabled, _load_local_env

    _load_local_env()
    if _is_disabled(os.getenv("MAAS_ENABLED", "auto")):
        return False
    return bool(_get_api_key())


def _local_offline_chat(request: ChatRequest) -> ChatResponse:
    message = (request.message or "").strip()
    actions = _parse_local_actions(message, request)
    if actions:
        summary = "；".join(_describe_action(action) for action in actions)
        reply = (
            "## 本地指令（未调用云端模型）\n\n"
            f"已识别工作台操作：{summary}。\n\n"
            "估计、画像、推荐、识别 skill 可离线执行；自由问答仍建议配置模型 API。"
        )
        return ChatResponse(reply=reply, provider="local-fallback", actions=actions)

    context_reply = _local_context_answer(request)
    if context_reply:
        return ChatResponse(reply=context_reply, provider="local-fallback", actions=[])

    reply = (
        "## 本地模式\n\n"
        f"{CHAT_CONFIG_MESSAGE}\n\n"
        "当前无云端模型时仍可：\n"
        "- 说「推荐模型」「运行模型」「识别变量」「生成画像」触发工作台操作\n"
        "- 提及工具变量 / 平行趋势 / 断点识别，走本地 IV/DID/RDD skill\n"
        "- 在第 3 步查看本地模型指南与案例设计对照\n"
    )
    return ChatResponse(reply=reply, provider="local-fallback", actions=[])


def _parse_local_actions(message: str, request: ChatRequest) -> list[ChatAction]:
    actions: list[ChatAction] = []

    y_match = _SET_Y.search(message)
    if y_match:
        actions.append(ChatAction(type="set_dependent", value=y_match.group(1).strip()))

    x_match = _SET_X.search(message)
    if x_match:
        actions.append(ChatAction(type="set_independent", value=x_match.group(1).strip()))

    if any(key in message for key in ("打开设置", "配置 api", "配置模型", "模型设置")):
        actions.append(ChatAction(type="open_settings"))

    if any(key in message for key in ("生成画像", "字段画像", "读数据", "画像")):
        actions.append(ChatAction(type="run_profile"))
        actions.append(ChatAction(type="goto_step", step=1))

    if any(key in message for key in ("识别变量", "推断变量", "自动填变量")):
        actions.append(ChatAction(type="infer_variables"))
        actions.append(ChatAction(type="goto_step", step=2))

    if any(key in message for key in ("确认字典", "确认字段", "全部确认")):
        actions.append(ChatAction(type="confirm_dictionary"))

    if any(key in message for key in ("匹配案例", "案例对照", "案例相似")):
        actions.append(ChatAction(type="match_cases"))

    if any(key in message for key in ("推荐模型", "选模型", "模型推荐")):
        actions.append(ChatAction(type="recommend_model"))
        actions.append(ChatAction(type="goto_step", step=3))

    if any(key in message for key in ("运行模型", "跑模型", "开始估计", "估计模型")) or (
        "运行" in message and "模型" in message
    ):
        actions.append(ChatAction(type="run_model"))
        actions.append(ChatAction(type="goto_step", step=3))

    if "第1步" in message or "第一步" in message or "跳到第1" in message:
        actions.append(ChatAction(type="goto_step", step=1))
    elif "第2步" in message or "第二步" in message or "跳到第2" in message:
        actions.append(ChatAction(type="goto_step", step=2))
    elif "第3步" in message or "第三步" in message or "跳到第3" in message:
        actions.append(ChatAction(type="goto_step", step=3))
    elif "第4步" in message or "第四步" in message or "跳到第4" in message:
        actions.append(ChatAction(type="goto_step", step=4))

    # Deduplicate while preserving order
    seen: set[str] = set()
    unique: list[ChatAction] = []
    for action in actions:
        key = f"{action.type}:{action.value}:{action.step}"
        if key in seen:
            continue
        seen.add(key)
        unique.append(action)
    return unique


def _describe_action(action: ChatAction) -> str:
    labels = {
        "set_dependent": "设置 Y",
        "set_independent": "设置 X",
        "open_settings": "打开设置",
        "run_profile": "生成画像",
        "infer_variables": "识别变量",
        "confirm_dictionary": "确认字典",
        "match_cases": "匹配案例",
        "recommend_model": "推荐模型",
        "run_model": "运行模型",
        "goto_step": f"跳到第 {action.step} 步",
    }
    base = labels.get(action.type, action.type)
    if action.type.startswith("set_") and action.value:
        return f"{base}={action.value}"
    return base


def _local_context_answer(request: ChatRequest) -> str | None:
    context = _dump_context(request)
    if not context:
        return None

    parts: list[str] = ["## 本地答复（未调用云端模型）\n"]
    useful = False

    memory = context.get("project_memory")
    if isinstance(memory, dict) and memory:
        useful = True
        parts.append("### 项目记忆")
        head = memory.get("head_run_id") or memory.get("head")
        if head:
            parts.append(f"- HEAD：`{head}`")
        recent = memory.get("recent_runs") or memory.get("recent_run_ids")
        if isinstance(recent, list) and recent:
            parts.append(f"- 最近运行：{', '.join(str(item) for item in recent[:5])}")
        freeze = memory.get("checkpoints") or memory.get("freeze_points")
        if isinstance(freeze, list) and freeze:
            parts.append(f"- 冻结点：{len(freeze)} 个")
        dict_progress = memory.get("dictionary_confirmed")
        if dict_progress is not None:
            parts.append(f"- 字典确认：{dict_progress}")

    model_id = context.get("recommended_model")
    if model_id:
        useful = True
        parts.append(f"\n### 当前推荐模型\n\n`{model_id}`")
        guide = _ensure_guide_rag_context(context)
        if guide:
            parts.append("\n### 本地指南摘要\n")
            parts.append(guide[:2500])
        missing = context.get("missing_checks")
        if isinstance(missing, list) and missing:
            parts.append("\n### 尚未覆盖的检验\n")
            for item in missing[:12]:
                parts.append(f"- {item}")

    path = context.get("research_path")
    if isinstance(path, dict) and path:
        useful = True
        parts.append("\n### 研究路径")
        if path.get("model"):
            parts.append(f"- 模型倾向：{path.get('model')}")
        risks = path.get("risks")
        if isinstance(risks, list) and risks:
            parts.append(f"- 风险：{risks[0]}")

    hints = context.get("relationship_hints")
    if isinstance(hints, list) and hints:
        useful = True
        parts.append("\n### 关系线索")
        for item in hints[:3]:
            if isinstance(item, dict):
                parts.append(
                    f"- {item.get('left')} 与 {item.get('right')} "
                    f"{item.get('direction')}（{item.get('method')}={item.get('score')}）"
                )

    if not useful:
        return None

    parts.append(
        "\n---\n"
        "以上仅整理本地上下文与指南；自由解释仍需配置模型 API。"
        "也可直接说「推荐模型」「运行模型」等指令。"
    )
    return "\n".join(parts)


def _maybe_run_identification_skill(request: ChatRequest) -> ChatResponse | None:
    message = request.message or ""
    variables = _context_variables(request)
    context = (request.context.data_summary if request.context else "") or ""

    if _wants_iv_skill(message):
        from sidecar.services.iv_skill import run_iv_identification

        card = run_iv_identification(
            research_question=message,
            candidate_variables=variables,
            context=context,
        )
        return ChatResponse(reply=card["markdown"], provider="iv-skill", actions=[])

    if _wants_did_skill(message):
        from sidecar.services.did_skill import run_did_identification

        card = run_did_identification(
            research_question=message,
            candidate_variables=variables,
            context=context,
        )
        return ChatResponse(reply=card["markdown"], provider="did-skill", actions=[])

    if _wants_rdd_skill(message):
        from sidecar.services.rdd_skill import run_rdd_identification

        card = run_rdd_identification(
            research_question=message,
            candidate_variables=variables,
            context=context,
        )
        return ChatResponse(reply=card["markdown"], provider="rdd-skill", actions=[])

    return None


def _context_variables(request: ChatRequest) -> list[str]:
    variables: list[str] = []
    if request.context and isinstance(request.context.variable_settings, dict):
        indep = request.context.variable_settings.get("independent_variables")
        if isinstance(indep, list):
            variables = [str(item) for item in indep]
        elif isinstance(indep, str):
            variables = [part.strip() for part in indep.split(",") if part.strip()]
    return variables


def _wants_iv_skill(message: str) -> bool:
    text = (message or "").lower()
    keys = ["工具变量", "内生性", "排除限制", "2sls", "iv-2sls", "instrument", "endogeneity"]
    return any(key in text for key in keys)


def _wants_did_skill(message: str) -> bool:
    text = (message or "").lower()
    keys = ["平行趋势", "双重差分", "did", "事件研究", "交错 did", "staggered", "event study"]
    return any(key in text for key in keys)


def _wants_rdd_skill(message: str) -> bool:
    text = (message or "").lower()
    keys = ["断点回归", "rdd", "模糊断点", "fuzzy rdd", "操纵检验", "断点识别"]
    return any(key in text for key in keys)


def _missing_model_config(request: ChatRequest) -> list[str]:
    config = request.llm_config
    missing: list[str] = []
    if config is None or config.enabled is not True:
        missing.append("启用自定义模型")
    if config is None or not (config.base_url or "").strip():
        missing.append("请求地址")
    if config is None or not (config.model or "").strip():
        missing.append("模型名称")
    if config is None or not (config.api_key or "").strip():
        missing.append("API Key")
    return missing


def _build_messages(request: ChatRequest) -> list[dict[str, str]]:
    messages = [{"role": "system", "content": CHAT_SYSTEM_PROMPT}]
    context = _dump_context(request)
    case_block = _ensure_case_rag_context(request, context)
    if case_block:
        messages.append({"role": "system", "content": case_block})
    guide_block = _ensure_guide_rag_context(context)
    if guide_block:
        messages.append({"role": "system", "content": guide_block})
    if context:
        messages.append({"role": "system", "content": "当前分析上下文：\n" + json.dumps(context, ensure_ascii=False)})

    for item in request.history[-8:]:
        role = item.role if item.role in {"user", "assistant"} else "user"
        messages.append({"role": role, "content": item.content})

    messages.append({"role": "user", "content": request.message})
    return messages


def _ensure_guide_rag_context(context: dict[str, Any]) -> str:
    from sidecar.services.model_guide_rag import compute_missing_checks, guide_context_for_llm

    model_id = context.get("recommended_model")
    if not model_id:
        return ""
    guide_text = guide_context_for_llm(str(model_id))
    if not guide_text:
        return ""

    results = context.get("model_results") if isinstance(context.get("model_results"), dict) else {}
    diagnostics = None
    warnings: list[str] = []
    if isinstance(results, dict):
        diagnostics = results.get("diagnostics") if isinstance(results.get("diagnostics"), dict) else None
    memory = context.get("project_memory") if isinstance(context.get("project_memory"), dict) else {}
    if isinstance(memory.get("warnings"), list):
        warnings = [str(item) for item in memory.get("warnings") or []]
    existing_missing = context.get("missing_checks")
    if not isinstance(existing_missing, list) or not existing_missing:
        missing = compute_missing_checks(str(model_id), diagnostics=diagnostics, warnings=warnings)
        if missing:
            context["missing_checks"] = missing
    return guide_text


def _ensure_case_rag_context(request: ChatRequest, context: dict[str, Any]) -> str:
    """读表格列 + 研究问题，和本地案例比相似度，取 top 注入 LLM。"""
    from sidecar.services.case_match_rag import format_cases_for_llm, match_cases

    existing = context.get("matched_cases")
    if isinstance(existing, list) and existing:
        return format_cases_for_llm(existing)

    columns = list(context.get("data_columns") or [])
    question = (
        (context.get("research_question") or "")
        or (request.message or "")
        or ""
    )
    model_id = context.get("recommended_model")
    if not columns and not question.strip():
        return ""
    matched = match_cases(
        research_question=str(question),
        columns=[str(c) for c in columns],
        model_id=str(model_id) if model_id else None,
        top_k=3,
        structure_hints={"panel_hint": bool(context.get("data_summary") and "面板" in str(context.get("data_summary")))},
    )
    matches = matched.get("matches") or []
    if matches:
        context["matched_cases"] = matches
    return str(matched.get("llm_context") or format_cases_for_llm(matches))


def _dump_context(request: ChatRequest) -> dict[str, Any]:
    if request.context is None:
        return {}
    if hasattr(request.context, "model_dump"):
        return request.context.model_dump(exclude_none=True)
    return request.context.dict(exclude_none=True)


def _split_reply_and_actions(raw: str) -> tuple[str, list[ChatAction]]:
    match = _ACTIONS_BLOCK.search(raw)
    if match:
        reply = (raw[: match.start()] + raw[match.end() :]).strip()
        actions = _parse_actions(match.group(1))
        return reply, actions

    # 兼容整段 JSON：{"reply":"...","actions":[...]}
    try:
        parsed = parse_json_content(raw)
        if isinstance(parsed, dict) and ("reply" in parsed or "actions" in parsed):
            reply = str(parsed.get("reply") or "").strip() or raw
            return reply, _parse_actions(parsed.get("actions"))
    except Exception:
        pass

    return raw, []


def _parse_actions(raw: Any) -> list[ChatAction]:
    if isinstance(raw, str):
        try:
            raw = parse_json_content(raw)
        except Exception:
            try:
                raw = json.loads(raw)
            except Exception:
                return []

    if isinstance(raw, dict) and "actions" in raw:
        raw = raw.get("actions")
    if not isinstance(raw, list):
        return []

    actions: list[ChatAction] = []
    for item in raw:
        if not isinstance(item, dict):
            continue
        action_type = str(item.get("type") or "").strip()
        if not action_type:
            continue
        value = item.get("value")
        if isinstance(value, list):
            value = [str(part) for part in value]
        elif value is not None and not isinstance(value, (str, int, float)):
            value = str(value)
        step = item.get("step")
        step_value = int(step) if isinstance(step, (int, float)) and 1 <= int(step) <= 4 else None
        actions.append(ChatAction(type=action_type, value=value, step=step_value))
    return actions
