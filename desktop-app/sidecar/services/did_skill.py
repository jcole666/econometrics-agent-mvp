"""DID / 事件研究识别 skill：确定性策略卡，不编造平行趋势检验结果或文献。"""

from __future__ import annotations

from typing import Any

DID_FOOTER = (
    "平行趋势无法被数据「证明」；未通过的前导检验只能提示风险。"
    "本系统不生成文献条目，也不把系数说成已证实因果。"
)

_FORBIDDEN = ("doi.org", "doi:", "已证明平行趋势", "保证因果")


def run_did_identification(
    research_question: str,
    candidate_variables: list[str] | None = None,
    context: str = "",
) -> dict[str, Any]:
    question = (research_question or "").strip()
    context = (context or "").strip()
    vars_ = [item.strip() for item in (candidate_variables or []) if item and str(item).strip()]
    blob = f"{question} {context}".lower()
    staggered = any(token in blob for token in ["交错", "分批", "陆续", "stagger", "异时", "多期采纳"])
    event = any(token in blob for token in ["事件研究", "event study", "动态效应", "前导", "滞后"])

    layer1 = [
        {
            "item": "处理定义",
            "status": "待核实" if not any("处理" in v or "政策" in v for v in vars_) else "可继续",
            "note": "明确谁在何时进入处理；避免用结果本身定义处理。",
        },
        {
            "item": "对照组",
            "status": "待核实",
            "note": "从未处理 / 尚未处理 / 从未采纳，选择决定可识别参数。",
        },
        {
            "item": "平行趋势",
            "status": "待论证",
            "note": "需制度叙述为何处理组与对照组在无处理时趋势平行；前导系数只是提示。",
        },
    ]

    strategies: list[dict[str, Any]] = [
        {
            "name": "经典 2×2 DID",
            "when": "单一政策时点、清晰处理/对照",
            "checks": ["政策前导联合检验", "聚类到处理单位", "核对处理时点与结果测量时点"],
            "risks": "政策与其他冲击同步；对照也受溢出影响。",
        }
    ]
    if staggered or "交错" in blob:
        strategies.append(
            {
                "name": "交错 DID（组-时 ATT）",
                "when": "处理分批发生",
                "checks": ["组-时细胞样本量", "尚未处理作对照的假设", "避免坏对照（已处理当对照）"],
                "risks": "异质处理效应下 TWFE 可能偏；需 CS 风格或等价稳健设定。",
            }
        )
    if event or "动态" in blob:
        strategies.append(
            {
                "name": "事件研究",
                "when": "关心处理前后动态路径",
                "checks": ["基期选择", "窗宽", "前导联合检验", "个体去均值/固定效应"],
                "risks": "窗外外推；构成变化；预期效应提前。",
            }
        )

    card = {
        "skill_id": "did-identification",
        "layer1_checklist": layer1,
        "layer2_strategies": strategies[:3],
        "footer": DID_FOOTER,
        "target_vars": vars_,
    }
    markdown = _format(card)
    _assert_safe(markdown)
    return {"status": "ok", "card": card, "markdown": markdown}


def _format(card: dict[str, Any]) -> str:
    lines = ["## DID / 事件研究识别（skill）", "", "### 第一层：设定核对", ""]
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
    lines.append(f"> {card['footer']}")
    return "\n".join(lines)


def _assert_safe(text: str) -> None:
    lowered = text.lower()
    for bad in _FORBIDDEN:
        if bad.lower() in lowered:
            raise ValueError(f"DID skill 输出触碰禁止模式：{bad}")
