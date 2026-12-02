"""案例匹配本地 RAG：只读 model_cases JSON，不编造 DOI / 系数。"""

from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

from sidecar.services.model_catalog import MODEL_CATALOG

CASES_DIR = Path(__file__).resolve().parent.parent / "model_cases"

_ROLE_TO_FIELD = {
    "y": "dependent_variable",
    "dependent": "dependent_variable",
    "x": "independent_variables",
    "entity": "entity_column",
    "time": "time_column",
    "treatment": "treatment_column",
    "running": "running_variable",
    "instrument": "instrument_variable",
    "selection": "selection_column",
}

PARAM_FIELDS = ("policy_period", "quantile", "cutoff", "bandwidth")


def list_cases() -> list[dict[str, Any]]:
    if not CASES_DIR.exists():
        return []
    items: list[dict[str, Any]] = []
    for path in sorted(CASES_DIR.glob("*.json")):
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            continue
        if isinstance(data, dict) and data.get("id"):
            items.append(data)
    return items


def list_cases_for_model(model_id: str, limit: int = 4) -> list[dict[str, Any]]:
    return related_cases(model_id, limit=limit)


def related_cases(model_id: str, limit: int = 3) -> list[dict[str, Any]]:
    needle = (model_id or "").strip().lower()
    rows = [c for c in list_cases() if str(c.get("model_id", "")).lower() == needle]
    return [_case_summary(c) for c in rows[:limit]]


def get_case(case_id: str) -> dict[str, Any] | None:
    needle = (case_id or "").strip()
    if not needle:
        return None
    safe = re.sub(r"[^A-Za-z0-9_-]+", "_", needle)
    path = CASES_DIR / f"{safe}.json"
    if path.exists():
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
            if isinstance(data, dict):
                return data
        except (OSError, json.JSONDecodeError):
            pass
    for card in list_cases():
        if card.get("id") == needle:
            return card
    return None


def match_cases(
    research_question: str,
    columns: list[str] | None = None,
    model_id: str | None = None,
    top_k: int = 5,
    structure_hints: dict | None = None,
    case_id: str | None = None,
) -> dict[str, Any]:
    columns = [str(c) for c in (columns or []) if str(c).strip()]
    question = (research_question or "").strip()
    q_lower = question.lower()
    col_lower = {c: c.lower() for c in columns}
    hints = structure_hints or {}

    if case_id:
        case = get_case(case_id)
        if not case:
            return {
                "status": "none_found",
                "matches": [],
                "apply_payload": None,
                "message": f"未找到案例 {case_id}",
            }
        mapping = _map_roles_to_columns(case, columns, col_lower)
        apply_payload = _build_apply_payload(case, mapping, case.get("suggested_params") or {})
        summary = _case_summary(case)
        matches = [
            {
                **summary,
                "case_id": summary["case_id"],
                "score": 99.0,
                "similarity": 1.0,
                "suggested_mapping": mapping,
            }
        ]
        return {
            "status": "ok",
            "matches": matches,
            "apply_payload": apply_payload,
            "llm_context": format_cases_for_llm(matches),
            "message": None,
        }

    table_tokens = _table_token_set(columns, hints)
    scored: list[tuple[float, dict[str, Any], dict[str, float]]] = []
    for case in list_cases():
        score, parts = _score_case_detailed(case, q_lower, columns, col_lower, model_id, hints, table_tokens)
        if score > 0:
            scored.append((score, case, parts))

    if not scored and model_id:
        for case in list_cases():
            if str(case.get("model_id", "")).lower() == model_id.strip().lower():
                score, parts = _score_case_detailed(case, q_lower, columns, col_lower, None, hints, table_tokens)
                scored.append((score + 1.0, case, parts))

    # 仅有表格、几乎没有问题时：仍按列角色覆盖与词重叠取 top
    if not scored and columns:
        for case in list_cases():
            score, parts = _score_case_detailed(case, q_lower, columns, col_lower, None, hints, table_tokens)
            if parts.get("role_coverage", 0) > 0 or parts.get("column_overlap", 0) > 0:
                scored.append((max(score, 0.05), case, parts))

    scored.sort(key=lambda row: (-row[0], row[1].get("id") or ""))
    top = scored[: max(1, min(int(top_k or 5), 10))]
    peak = top[0][0] if top else 1.0
    matches = []
    for score, case, parts in top:
        mapping = _map_roles_to_columns(case, columns, col_lower)
        summary = _case_summary(case)
        similarity = round(float(score) / peak, 4) if peak > 0 else 0.0
        matches.append(
            {
                **summary,
                "case_id": summary["case_id"],
                "score": round(score, 3),
                "similarity": similarity,
                "score_parts": parts,
                "suggested_mapping": mapping,
                "suggested_params": case.get("suggested_params") or {},
                "warnings": case.get("warnings") or [],
            }
        )

    apply_payload = None
    if matches:
        full = get_case(matches[0]["case_id"]) or {}
        apply_payload = _build_apply_payload(
            full, matches[0].get("suggested_mapping") or {}, matches[0].get("suggested_params") or {}
        )

    return {
        "status": "ok" if matches else "none_found",
        "matches": matches,
        "apply_payload": apply_payload,
        "llm_context": format_cases_for_llm(matches),
        "message": None if matches else "未匹配到本地案例；请改写研究问题或先选定模型后再试。",
    }


def format_cases_for_llm(matches: list[dict[str, Any]], limit: int = 3) -> str:
    """把 top 相似案例压成可注入 LLM 的短上下文（无系数、无 DOI）。"""
    rows = matches[:limit]
    if not rows:
        return ""
    lines = [
        "本地案例库相似度检索结果（只作识别/设定参考，禁止编造文献或数值系数）：",
    ]
    for idx, item in enumerate(rows, start=1):
        study = item.get("study") if isinstance(item.get("study"), dict) else {}
        sim = item.get("similarity")
        sim_txt = f"{float(sim):.0%}" if isinstance(sim, (int, float)) else "—"
        lines.append(
            f"{idx}. [{item.get('model_id')}] {item.get('title')}（相似度 {sim_txt}，kind={item.get('kind')}）"
        )
        if study.get("question"):
            lines.append(f"   研究问题线索：{study.get('question')}")
        if item.get("design_summary"):
            lines.append(f"   设计：{item.get('design_summary')}")
        if item.get("identification"):
            lines.append(f"   识别：{item.get('identification')}")
        mapping = item.get("suggested_mapping") or {}
        if mapping:
            compact = {k: v for k, v in mapping.items() if v not in (None, [], "")}
            if compact:
                lines.append(f"   建议列映射：{json.dumps(compact, ensure_ascii=False)}")
    lines.append("请优先参考相似度最高的案例组织变量角色与检验清单；与用户表格冲突时以用户确认为准。")
    return "\n".join(lines)


def merge_apply_with_infer(payload: dict[str, Any] | None, result: Any) -> Any:
    """案例映射优先写入；与推断冲突时记入 reasoning，供人矫正。"""
    if not payload:
        return result

    conflicts: list[str] = []
    updates: dict[str, Any] = {}
    hints = list(getattr(result, "hints", None) or [])

    def take(field: str, label: str) -> None:
        proposed = payload.get(field)
        if proposed is None or proposed == "" or proposed == []:
            return
        current = getattr(result, field, None)
        if field == "independent_variables":
            current_list = list(current or [])
            proposed_list = list(proposed) if isinstance(proposed, list) else []
            if current_list and proposed_list and set(current_list) != set(proposed_list):
                conflicts.append(f"{label}：案例 {proposed_list} vs 识别 {current_list}")
            updates[field] = proposed_list or current_list
            return
        if current not in (None, "") and str(current) != str(proposed):
            conflicts.append(f"{label}：案例 {proposed} vs 识别 {current}")
        updates[field] = proposed

    take("dependent_variable", "Y")
    take("independent_variables", "解释变量")
    take("entity_column", "个体列")
    take("time_column", "时间列")
    take("treatment_column", "处理列")
    take("running_variable", "断点变量")
    take("instrument_variable", "工具变量")
    take("selection_column", "选择列")

    for field in PARAM_FIELDS:
        if payload.get(field) is not None:
            updates[field] = payload[field]

    for hint in payload.get("hints") or []:
        if hint and hint not in hints:
            hints.append(str(hint))
    if hints:
        updates["hints"] = hints

    if payload.get("case_id"):
        updates["matched_case_id"] = payload.get("case_id")

    reasoning = str(getattr(result, "reasoning", "") or "").strip()
    title = payload.get("title") or payload.get("case_id")
    prefix = f"已参考案例「{title}」自动填表（可改）。" if title else "已合并案例映射。"
    if conflicts:
        prefix += " 冲突（案例优先）：" + "；".join(conflicts) + "。"
    extra = str(payload.get("reasoning") or "").strip()
    updates["reasoning"] = " ".join(part for part in [prefix, reasoning, extra] if part).strip()

    return result.model_copy(update=updates)


def assert_catalog_case_coverage() -> None:
    ids = {item["id"] for item in MODEL_CATALOG}
    have = {c.get("model_id") for c in list_cases()}
    missing = ids - have
    if missing:
        raise AssertionError(f"model_cases 缺少模型：{sorted(missing)}")


def _normalize_study(study: Any) -> dict[str, Any]:
    if isinstance(study, dict):
        return {
            "authors": study.get("authors") or study.get("author") or "",
            "year": study.get("year") or "",
            "question": study.get("question") or study.get("summary") or "",
        }
    text = str(study or "").strip()
    if not text:
        return {"authors": "", "year": "", "question": ""}
    return {"authors": "", "year": "", "question": text}


def _case_summary(case: dict[str, Any]) -> dict[str, Any]:
    case_id = case.get("id")
    return {
        "id": case_id,
        "case_id": case_id,
        "model_id": case.get("model_id"),
        "title": case.get("title"),
        "kind": case.get("kind"),
        "study": _normalize_study(case.get("study")),
        "design_summary": case.get("design_summary"),
        "identification": case.get("identification"),
    }


def _score_case_detailed(
    case: dict[str, Any],
    q_lower: str,
    columns: list[str],
    col_lower: dict[str, str],
    model_id: str | None,
    hints: dict[str, Any],
    table_tokens: set[str],
) -> tuple[float, dict[str, float]]:
    """表格列 + 研究问题 vs 案例库的可解释打分。"""
    parts: dict[str, float] = {
        "model_boost": 0.0,
        "keyword": 0.0,
        "study_overlap": 0.0,
        "column_overlap": 0.0,
        "role_coverage": 0.0,
        "structure": 0.0,
    }

    if model_id and str(case.get("model_id", "")).lower() == model_id.strip().lower():
        parts["model_boost"] = 5.0
    elif model_id:
        parts["model_boost"] = -1.0

    for kw in case.get("keywords") or []:
        if str(kw).lower() in q_lower:
            parts["keyword"] += 3.0

    study = _normalize_study(case.get("study"))
    study_tokens = _tokenize(study.get("question", ""))
    if study_tokens and q_lower:
        hit = sum(1 for tok in study_tokens if tok in q_lower)
        parts["study_overlap"] = 0.45 * hit

    case_vocab = _case_vocab(case)
    if table_tokens and case_vocab:
        inter = len(table_tokens & case_vocab)
        union = len(table_tokens | case_vocab) or 1
        jaccard = inter / union
        parts["column_overlap"] = 8.0 * jaccard + 1.2 * inter

    required = case.get("required_roles") or {}
    aliases = case.get("column_aliases") or {}
    role_keys = [k for k in _ROLE_TO_FIELD if k in required or k in aliases]
    if not role_keys and isinstance(required, dict):
        role_keys = list(required.keys())
    mapped = 0
    total_roles = 0
    for role in role_keys:
        total_roles += 1
        terms: list[str] = []
        for source in (aliases.get(role), required.get(role)):
            if isinstance(source, list):
                terms.extend(str(t) for t in source)
            elif source:
                terms.append(str(source))
        if _find_column(columns, col_lower, terms):
            mapped += 1
    if total_roles:
        coverage = mapped / total_roles
        parts["role_coverage"] = 6.0 * coverage

    mid = case.get("model_id")
    if mid in {"DID", "Event Study", "Synthetic Control", "Staggered DID", "GMM", "Panel Fixed Effects"}:
        if _find_column(columns, col_lower, ["year", "time", "年份", "date"]) and _find_column(
            columns, col_lower, ["id", "city", "entity", "城市", "province", "firm"]
        ):
            parts["structure"] += 1.8
        if hints.get("panel_hint"):
            parts["structure"] += 1.0
    if mid in {"RDD", "Fuzzy RDD"}:
        if _find_column(columns, col_lower, ["running", "score", "grade", "分数", "成绩", "cutoff", "margin"]):
            parts["structure"] += 2.8
        if any(k in q_lower for k in ["断点", "rdd", "门槛", "分数线", "cutoff", "fuzzy"]):
            parts["structure"] += 3.0
    if mid == "IV-2SLS" and any(k in q_lower for k in ["工具", "iv", "内生", "2sls"]):
        parts["structure"] += 3.0
    if mid in {"Logit", "Probit"} and hints.get("has_binary_y"):
        parts["structure"] += 1.0
    if mid in {"Poisson", "Negative Binomial"} and hints.get("has_count_y"):
        parts["structure"] += 1.0
    if case.get("kind") == "classic_design":
        parts["structure"] += 0.2

    score = sum(parts.values())
    return score, {k: round(v, 3) for k, v in parts.items()}


def _tokenize(text: str) -> set[str]:
    parts = re.split(r"[^\w\u4e00-\u9fff]+", (text or "").lower())
    return {p for p in parts if len(p) >= 2}


def _table_token_set(columns: list[str], hints: dict[str, Any]) -> set[str]:
    tokens: set[str] = set()
    for name in columns:
        tokens |= _tokenize(name)
    for key in ("possible_entity_columns", "possible_time_columns", "column_tokens"):
        raw = hints.get(key)
        if isinstance(raw, list):
            for item in raw:
                tokens |= _tokenize(str(item))
        elif isinstance(raw, str):
            tokens |= _tokenize(raw)
    if hints.get("panel_hint"):
        tokens |= {"panel", "面板", "year", "entity"}
    return tokens


def _case_vocab(case: dict[str, Any]) -> set[str]:
    tokens: set[str] = set()
    for kw in case.get("keywords") or []:
        tokens |= _tokenize(str(kw))
    study = _normalize_study(case.get("study"))
    tokens |= _tokenize(study.get("question", ""))
    tokens |= _tokenize(str(case.get("design_summary") or ""))
    for source in (case.get("column_aliases") or {}, case.get("required_roles") or {}):
        if not isinstance(source, dict):
            continue
        for names in source.values():
            terms = names if isinstance(names, list) else [names]
            for term in terms:
                tokens |= _tokenize(str(term))
    mid = str(case.get("model_id") or "")
    tokens |= _tokenize(mid)
    return tokens


def _map_roles_to_columns(
    case: dict[str, Any], columns: list[str], col_lower: dict[str, str]
) -> dict[str, Any]:
    aliases = case.get("column_aliases") or {}
    required = case.get("required_roles") or {}
    mapping: dict[str, Any] = {}
    for role, field in _ROLE_TO_FIELD.items():
        terms: list[str] = []
        for source in (aliases.get(role), required.get(role)):
            if isinstance(source, list):
                terms.extend(str(t) for t in source)
            elif source:
                terms.append(str(source))
        # also accept required_roles like y: ["wage"] when aliases keyed differently
        if role == "y":
            for key in ("wage", "y", "outcome"):
                extra = aliases.get(key)
                if isinstance(extra, list):
                    terms.extend(str(t) for t in extra)
        if field == "independent_variables":
            found: list[str] = []
            for term in terms:
                hit = _find_column(columns, col_lower, [term])
                if hit and hit not in found:
                    found.append(hit)
            if found:
                mapping[field] = found
        else:
            hit = _find_column(columns, col_lower, terms) if terms else None
            if hit:
                mapping[field] = hit
    return mapping


def _build_apply_payload(
    case: dict[str, Any], mapping: dict[str, Any], params: dict[str, Any]
) -> dict[str, Any]:
    payload: dict[str, Any] = {
        "case_id": case.get("id"),
        "model_id": case.get("model_id"),
        "title": case.get("title"),
        "design_summary": case.get("design_summary"),
        "identification": case.get("identification"),
        "dependent_variable": mapping.get("dependent_variable"),
        "independent_variables": mapping.get("independent_variables") or [],
        "entity_column": mapping.get("entity_column"),
        "time_column": mapping.get("time_column"),
        "treatment_column": mapping.get("treatment_column"),
        "running_variable": mapping.get("running_variable"),
        "instrument_variable": mapping.get("instrument_variable"),
        "selection_column": mapping.get("selection_column"),
        "policy_period": params.get("policy_period"),
        "quantile": params.get("quantile"),
        "cutoff": params.get("cutoff"),
        "bandwidth": params.get("bandwidth"),
        "hints": [],
        "warnings": case.get("warnings") or [],
        "reasoning": f"已匹配本地案例「{case.get('title')}」并按列名别名自动填入；请人工确认。",
    }
    for key in ("policy_period_hint", "cutoff_hint", "bandwidth_hint"):
        if params.get(key):
            label = {"policy_period_hint": "政策时点", "cutoff_hint": "断点", "bandwidth_hint": "带宽"}[key]
            payload["hints"].append(f"{label}：{params[key]}")
    if payload.get("running_variable"):
        payload["hints"].append(
            f"识别到执行/断点变量候选「{payload['running_variable']}」。系统可扫描 cutoff；请确认后再估计。"
        )
    elif case.get("model_id") in {"RDD", "Fuzzy RDD"}:
        payload["hints"].append("RDD 需要执行变量（running）。请检查列名是否含分数/成绩/running，或手动指定。")
    return payload


def _find_column(columns: list[str], col_lower: dict[str, str], keywords: list[str]) -> str | None:
    lowered_keywords = [k.lower() for k in keywords if k]
    for name in columns:
        lowered = col_lower.get(name, name.lower())
        if any(k == lowered or k in lowered for k in lowered_keywords):
            return name
    return None
