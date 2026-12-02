"""选定模型后的本地资料检索（轻量 RAG）：只读本仓库 guides，不编造文献。"""

from __future__ import annotations

import re
from pathlib import Path
from typing import Any

from sidecar.services.case_match_rag import related_cases
from sidecar.services.model_catalog import get_model_entry

GUIDES_DIR = Path(__file__).resolve().parent.parent / "model_guides"

_SECTION_ALIASES = {
    "assumptions": ("适用前提", "前提", "assumptions"),
    "required_tests": ("必报检验", "检验", "required tests", "diagnostics"),
    "result_card": ("结果解释", "解释卡", "result card"),
    "report_writing": ("报告写法", "报告", "report"),
    "detailed_explanation": ("详细解释",),
    "common_misuse": ("常见误用", "误用"),
}


def retrieve_model_guide(model_id: str) -> dict[str, Any]:
    entry = get_model_entry(model_id)
    if entry is None:
        return {
            "status": "not_found",
            "model": model_id,
            "message": "资料库中未找到该模型条目，系统不编造说明。",
            "sections": {},
            "citations": [],
        }

    path = _guide_path(entry["id"])
    if not path.exists():
        return {
            "status": "not_found",
            "model": entry["id"],
            "message": "资料库中未找到该模型的教学说明，请先补交 model guide，系统不编造。",
            "sections": {},
            "citations": [],
            "catalog": entry,
        }

    text = path.read_text(encoding="utf-8")
    sections = _split_sections(text)
    citations = [f"{path.name}#{key}" for key in sections if sections[key].strip()]
    return {
        "status": "ok",
        "model": entry["id"],
        "label": entry["label"],
        "execution_status": entry["status"],
        "summary": entry["summary"],
        "sections": sections,
        # 与检索规格对齐的数组字段（本地章节切句，非文献）
        "assumptions": _bullets(sections.get("assumptions", "")),
        "required_tests": _bullets(sections.get("required_tests", "")),
        "result_card_hints": _bullets(sections.get("result_card", "")),
        "report_writing": _bullets(sections.get("report_writing", "")),
        "detailed_explanation": _bullets(sections.get("detailed_explanation", "")),
        "common_misuse": _bullets(sections.get("common_misuse", "")),
        "related_cases": related_cases(entry["id"]),
        "citations": citations,
        "message": None,
    }


def list_guide_files() -> list[str]:
    if not GUIDES_DIR.exists():
        return []
    return sorted(path.name for path in GUIDES_DIR.glob("*.md"))


def guide_context_for_llm(
    model_id: str,
    *,
    sections: tuple[str, ...] = ("assumptions", "required_tests", "common_misuse"),
    max_bullets_per_section: int = 6,
    max_chars: int = 2200,
) -> str:
    """压缩本地指南供 LLM 叙述；只含语料，不编造检验名。"""
    guide = retrieve_model_guide(model_id)
    if guide.get("status") != "ok":
        return ""

    chunks: list[str] = [
        f"本地模型指南（{guide.get('label') or guide.get('model')}）：只可叙述下列要点，不得发明新的检验名称。"
    ]
    labels = {
        "assumptions": "适用前提",
        "required_tests": "必报检验",
        "common_misuse": "常见误用",
        "result_card": "结果解释提示",
        "report_writing": "报告写法",
        "detailed_explanation": "详细解释",
    }
    for key in sections:
        bullets = list(guide.get(key) or [])[:max_bullets_per_section]
        if not bullets and key in (guide.get("sections") or {}):
            bullets = _bullets(str(guide["sections"].get(key) or ""))[:max_bullets_per_section]
        if not bullets:
            continue
        title = labels.get(key, key)
        chunks.append(f"【{title}】")
        chunks.extend(f"- {item}" for item in bullets)

    citations = list(guide.get("citations") or [])[:8]
    if citations:
        chunks.append("citations: " + ", ".join(citations))

    text = "\n".join(chunks).strip()
    if len(text) > max_chars:
        text = text[: max_chars - 1].rstrip() + "…"
    return text


def compute_missing_checks(
    model_id: str,
    *,
    diagnostics: dict[str, Any] | None = None,
    warnings: list[str] | None = None,
) -> list[str]:
    """对照指南 required_tests 与已有 diagnostics/warnings，列出尚未覆盖的检验提示。"""
    guide = retrieve_model_guide(model_id)
    required = list(guide.get("required_tests") or [])
    if not required:
        return []

    haystack_parts: list[str] = []
    if isinstance(diagnostics, dict):
        haystack_parts.append(json_dumps_safe(diagnostics))
        for key, value in diagnostics.items():
            haystack_parts.append(str(key))
            if value is not None:
                haystack_parts.append(str(value))
    for item in warnings or []:
        haystack_parts.append(str(item))
    haystack = " ".join(haystack_parts).lower()

    missing: list[str] = []
    for test in required:
        tokens = _check_tokens(test)
        if tokens and any(token in haystack for token in tokens):
            continue
        missing.append(test)
    return missing


def _check_tokens(text: str) -> list[str]:
    raw = (text or "").lower()
    aliases = {
        "平行趋势": ["平行趋势", "pretrend", "pre-trend", "leads", "前导"],
        "安慰剂": ["安慰剂", "placebo"],
        "hausman": ["hausman"],
        "第一阶段": ["第一阶段", "first_stage", "first-stage", "弱工具", "f_stat", "f统计"],
        "弱工具": ["弱工具", "weak instrument", "first_stage"],
        "带宽": ["带宽", "bandwidth"],
        "操纵": ["操纵", "manipulation", "density", "density_p", "mccrary"],
        "密度": ["密度", "density", "density_p"],
        "共同支撑": ["共同支撑", "common support", "smd"],
        "聚类": ["聚类", "cluster"],
        "稳健标准误": ["稳健", "hc1", "robust"],
        "多重共线性": ["vif", "共线性"],
        "缺失": ["missing", "缺失"],
    }
    tokens: list[str] = []
    for key, values in aliases.items():
        if key in raw or any(v in raw for v in values):
            tokens.extend(values)
    # 兜底：取长度>=2的中文片段或英文词
    for piece in re.findall(r"[A-Za-z_]{3,}|[\u4e00-\u9fff]{2,}", raw):
        tokens.append(piece.lower())
    # 去重保序
    seen: set[str] = set()
    ordered: list[str] = []
    for token in tokens:
        if token in seen:
            continue
        seen.add(token)
        ordered.append(token)
    return ordered


def json_dumps_safe(payload: Any) -> str:
    import json

    try:
        return json.dumps(payload, ensure_ascii=False)
    except Exception:
        return str(payload)


def _guide_path(model_id: str) -> Path:
    safe = re.sub(r"[^A-Za-z0-9_-]+", "_", model_id.strip())
    return GUIDES_DIR / f"{safe}.md"


def _split_sections(text: str) -> dict[str, str]:
    # 按二级标题切；再映射到四件套字段
    parts = re.split(r"\n##\s+", text)
    raw: dict[str, str] = {}
    for chunk in parts[1:]:
        lines = chunk.strip().splitlines()
        if not lines:
            continue
        title = lines[0].strip()
        body = "\n".join(lines[1:]).strip()
        raw[title] = body

    mapped: dict[str, str] = {}
    for field, aliases in _SECTION_ALIASES.items():
        for title, body in raw.items():
            lowered = title.lower()
            if any(alias.lower() in lowered for alias in aliases):
                mapped[field] = body
                break
    if not mapped and text.strip():
        mapped["assumptions"] = text.strip()
    return mapped


def _bullets(body: str) -> list[str]:
    items: list[str] = []
    for line in (body or "").splitlines():
        text = line.strip()
        if not text:
            continue
        if text.startswith(("- ", "* ", "• ")):
            text = text[2:].strip()
        items.append(text)
    return items
