"""RDD 识别 skill：确定性策略卡；不编造 McCrary 结果或文献。"""

from __future__ import annotations

from typing import Any

RDD_FOOTER = (
    "断点局部随机与不可操纵须制度论证；密度检验只能提示，不能「证明」无操纵。"
    "本系统不生成文献条目，带宽/cutoff 须你确认后再估计。"
)

_FORBIDDEN = ("doi.org", "doi:", "已证明无操纵", "保证局部随机")


def run_rdd_identification(
    research_question: str,
    candidate_variables: list[str] | None = None,
    context: str = "",
) -> dict[str, Any]:
    question = (research_question or "").strip()
    context = (context or "").strip()
    vars_ = [item.strip() for item in (candidate_variables or []) if item and str(item).strip()]
    blob = f"{question} {context}".lower()
    fuzzy = any(token in blob for token in ["模糊", "fuzzy", "不完全服从", "compliance", "资格"])

    layer1 = [
        {
            "item": "执行变量",
            "status": "可继续" if vars_ else "待补充",
            "note": "须连续（或近似连续）且断点处赋值规则清晰。",
        },
        {
            "item": "断点含义",
            "status": "待论证",
            "note": "谁制定阈值、为何在该点改变待遇；避免用结果反推断点。",
        },
        {
            "item": "操纵风险",
            "status": "待核实",
            "note": "个体能否精确排序到断点一侧；密度对称只是提示。",
        },
    ]

    strategies = [
        {
            "name": "清晰 RDD（局部线性）",
            "when": "断点处处理概率跳变接近 0→1",
            "checks": ["带宽选择", "左右样本量", "密度/操纵提示", "协变量平衡（若有）"],
            "risks": "带宽过大混入远处趋势；断点与其他政策重合。",
        }
    ]
    if fuzzy or "工具" in blob:
        strategies.append(
            {
                "name": "模糊 RDD（资格作工具）",
                "when": "断点改变待遇概率但非完全决定",
                "checks": ["第一阶段强度", "单调性/顺从者叙述", "排除限制（仅经待遇）"],
                "risks": "资格附带其他待遇；不服从与潜在结果相关。",
            }
        )

    card = {
        "skill_id": "rdd-identification",
        "layer1_checklist": layer1,
        "layer2_strategies": strategies,
        "footer": RDD_FOOTER,
        "target_vars": vars_,
        "hint": "可用工作台「扫描候选断点」得到 cutoff/带宽建议，须人工确认。",
    }
    markdown = _format(card)
    _assert_safe(markdown)
    return {"status": "ok", "card": card, "markdown": markdown}


def _format(card: dict[str, Any]) -> str:
    lines = ["## RDD 识别（skill）", "", "### 第一层：设定核对", ""]
    lines.append("| 项目 | 状态 | 说明 |")
    lines.append("| --- | --- | --- |")
    for item in card["layer1_checklist"]:
        lines.append(f"| {item['item']} | {item['status']} | {item['note']} |")
    lines.extend(["", "### 第二层：策略卡", ""])
    for item in card["layer2_strategies"]:
        lines.append(f"**{item['name']}**")
        lines.append(f"- **适用**：{item['when']}")
        lines.append(f"- **优先核查**：{'；'.join(item['checks'])}")
        lines.append(f"- **最易被质疑**：{item['risks']}")
        lines.append("")
    lines.append(f"- **提示**：{card['hint']}")
    lines.append("")
    lines.append(f"> {card['footer']}")
    return "\n".join(lines)


def _assert_safe(text: str) -> None:
    lowered = text.lower()
    for bad in _FORBIDDEN:
        if bad.lower() in lowered:
            raise ValueError(f"RDD skill 输出触碰禁止模式：{bad}")
