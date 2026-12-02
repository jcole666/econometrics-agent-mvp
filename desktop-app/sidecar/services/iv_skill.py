"""工具变量识别 skill：对齐 docs/.../05-iv-skill/SKILL.md。

两层输出 + 固定页脚；不编造文献、DOI、F 统计量或「保证有效」的工具列。
"""

from __future__ import annotations

from typing import Any

IV_FOOTER = (
    "排除限制无法由数据检验，须基于制度背景论证。"
    "本系统不承诺找到或验证工具变量，亦不提供文献条目。"
)

_FORBIDDEN_PATTERNS = (
    "doi.org",
    "doi:",
    "根据某某",
    "检验证明工具外生",
    "保证有效",
)

# 场景库：与 SKILL.md「按研究问题选择候选类型」表对齐（类型级，非文献）。
_SCENARIOS: list[dict[str, Any]] = [
    {
        "id": "education_training",
        "keywords": ["教育", "培训", "就业", "收入", "工资", "入学", "项目参与", "school", "training", "wage"],
        "name": "抽签/名额分配式项目参与工具（类型）",
        "instrument_type": "抽签资格、随机邀请或名额分配",
        "first_stage": "分配规则改变项目参与率或受教育/培训强度。",
        "exclusion_rationale": "分配仅经由研究定义的处理阶段和内容影响结果；不附带其他待遇。",
        "common_challenge": "邀请本身改变求职行为，同时附带补贴或咨询，或同伴之间存在溢出。",
        "checks": ["核对分配是否真随机/按规则", "列出附带服务清单", "讨论溢出与部分参与路径"],
    },
    {
        "id": "credit_subsidy",
        "keywords": ["信贷", "贷款", "补贴", "融资", "投资", "企业", "credit", "subsidy", "loan"],
        "name": "资格阈值/供给调整式信贷或补贴工具（类型）",
        "instrument_type": "资格阈值、额度规则或供给侧调整",
        "first_stage": "规则或供给变化改变信贷获得或补贴领取概率。",
        "exclusion_rationale": "阈值附近其他结果决定因素平滑，或供给调整仅经由目标信贷/补贴渠道影响结果。",
        "common_challenge": "阈值处同时触发税收或监管待遇，申请者操纵资格，或供给调整与当地景气重叠。",
        "checks": ["核查阈值处其他政策是否同步变化", "讨论操纵与平滑性", "对照景气冲击时间线"],
    },
    {
        "id": "price_input",
        "keywords": ["价格", "成本", "投入", "产量", "需求", "供给冲击", "price", "cost", "input"],
        "name": "上游成本或供给冲击工具（类型）",
        "instrument_type": "上游成本或外部供给冲击",
        "first_stage": "冲击改变研究对象面临的价格或关键投入。",
        "exclusion_rationale": "保持目标价格/投入不变时，冲击不会经由其他价格、质量、可得性或预期影响结果。",
        "common_challenge": "成本冲击同步改变商品质量、替代品价格或配送时效，或本身是共同宏观冲击。",
        "checks": ["写清冲击只影响哪一个价格通道", "排除共同宏观冲击的论证", "质量/替代品路径核查"],
    },
    {
        "id": "regional_shift_share",
        "keywords": ["产业", "贸易", "人口", "流动", "地区", "城市", "省份", "出口", "shift", "份额", "暴露"],
        "name": "移位份额（shift-share）式地区暴露工具（类型）",
        "instrument_type": "基期暴露份额 × 外部行业/来源地冲击",
        "first_stage": "构造改变地区的目标暴露强度。",
        "exclusion_rationale": "外部冲击与目标结果之间的因果路径经过目标暴露；须明确识别依赖外生冲击还是外生份额。",
        "common_challenge": "冲击同时改变本地投入成本或需求，基期份额对应既有趋势，冲击含本地成分，或少数冲击主导。",
        "checks": ["声明依赖冲击外生还是份额外生", "检查基期份额与事前趋势", "讨论少数冲击主导问题"],
    },
    {
        "id": "measurement",
        "keywords": ["测量", "误差", "自报", "代理", "指数", "复测", "measurement", "proxy"],
        "name": "独立复测/独立记录工具（类型，针对测量误差）",
        "instrument_type": "同一潜在变量的独立复测或独立行政记录",
        "first_stage": "第二测量与主测量共享真实变异。",
        "exclusion_rationale": "第二测量只通过所测潜在变量关联结果，并在相应设定下与主测量误差正交。",
        "common_challenge": "两个来源共享填报误差、口径不一致，或记录生成过程与结果有关。",
        "checks": ["核对两来源口径是否一致", "讨论共同填报误差", "说明经典测量误差假设是否可信"],
    },
]

_FALLBACK_SCENARIO = {
    "id": "policy_pilot",
    "name": "政策冲击/试点扩张工具（类型）",
    "instrument_type": "政策冲击 / 试点扩张",
    "first_stage": "外生或半外生的政策/试点变化推动内生解释变量。",
    "exclusion_rationale": "若工具只通过改变内生解释变量影响结果，且试点分配与潜在结果无关，排除限制才可能成立。",
    "common_challenge": "试点本身常与地方禀赋相关；或同时改变多项政策待遇。",
    "checks": ["写清试点分配规则", "列出同期其他政策", "讨论地方禀赋与选择进入"],
}


def run_iv_identification(
    research_question: str,
    candidate_variables: list[str] | None = None,
    context: str = "",
) -> dict[str, Any]:
    question = (research_question or "").strip()
    context = (context or "").strip()
    vars_ = [item.strip() for item in (candidate_variables or []) if item and str(item).strip()]
    layer1 = _layer_endogeneity(question, vars_, context)
    layer2 = _layer_strategy(question, vars_, context)
    card = {
        "skill_id": "iv-identification",
        "layer1_endogeneity": layer1,
        "layer2_strategies": layer2,
        "footer": IV_FOOTER,
        "citations": [],
        "promises_validated_iv": False,
    }
    text = _format_card(card)
    _assert_safe(text)
    return {"status": "ok", "card": card, "markdown": text}


def _layer_endogeneity(question: str, variables: list[str], context: str) -> list[dict[str, str]]:
    q = f"{question} {context}".lower()
    if not question and not variables:
        return [
            {
                "variable": "",
                "source": "信息不足",
                "mechanism": "信息不足，无法判断。",
                "to_verify": "请补充研究问题、Y/X、样本单位与制度背景。",
                "rationale": "信息不足，无法判断。请补充研究问题与候选解释变量。",
            }
        ]

    items: list[dict[str, str]] = []
    targets = variables or ["（未指定解释变量）"]
    for name in targets:
        sources: list[str] = []
        mechanisms: list[str] = []
        to_verify: list[str] = []

        if any(token in q for token in ["影响", "促进", "抑制", "因果", "效应", "提升", "降低"]):
            sources.append("遗漏变量")
            mechanisms.append(
                f"可能存在共同原因 U 同时影响「{name}」与结果；现有控制/固定效应未必吸干所有时变混淆。"
            )
            to_verify.append("列出最可能的 U，以及现有控制已覆盖/未覆盖的部分。")
        if any(token in q for token in ["同时", "互为", "反馈", "双向", "互相"]):
            sources.append("双向因果或同时决定")
            mechanisms.append("表述暗示结果或其预期可能反向影响解释变量；需核对决策、处理与结果的时间顺序。")
            to_verify.append("处理开始/完成时点与结果测量时点。")
        if any(token in q for token in ["测量", "误差", "代理", "指数", "自报"]):
            sources.append("测量误差")
            mechanisms.append("若解释变量是代理或自报指标，测量误差可能导致偏误（经典误差下常表现为衰减）。")
            to_verify.append("主测量口径、是否有独立复测/行政记录。")

        if not sources:
            sources.append("待论证")
            mechanisms.append("信息不足，无法对遗漏变量/双向因果/测量误差给出强判断。")
            to_verify.append("目标因果关系、变量时序、制度规则与数据字段。")

        rationale = " ".join(mechanisms)
        items.append(
            {
                "variable": name,
                "source": " / ".join(dict.fromkeys(sources)),
                "mechanism": " ".join(mechanisms),
                "to_verify": "；".join(dict.fromkeys(to_verify)),
                "rationale": rationale,
            }
        )
    return items


def _layer_strategy(question: str, variables: list[str], context: str) -> list[dict[str, Any]]:
    blob = f"{question} {context} {' '.join(variables)}".lower()
    picked: list[dict[str, Any]] = []
    for scene in _SCENARIOS:
        if any(kw.lower() in blob for kw in scene["keywords"]):
            picked.append(scene)
    if not picked:
        picked = [_FALLBACK_SCENARIO]
    # 始终附一张通用政策/试点卡作对照（若不重复）
    if picked[0].get("id") != "policy_pilot" and len(picked) < 3:
        picked.append(_FALLBACK_SCENARIO)

    cards: list[dict[str, Any]] = []
    for scene in picked[:3]:
        judgment = "可继续核查" if question else "待补关键信息"
        if not question and not variables:
            judgment = "待补关键信息"
        target = "、".join(variables[:5]) if variables else "（未指定 X）"
        cards.append(
            {
                "name": scene["name"],
                "instrument_type": scene["instrument_type"],
                "judgment": judgment,
                "target": f"拟识别 {target} → Y；应对层一诊断出的内生性来源（类型级建议）。",
                "first_stage": scene["first_stage"],
                "exogeneity": "需基于制度：谁/什么决定工具变异；区分已知事实与待核实假设。信息不充足时仅作候选类型。",
                "exclusion_rationale": scene["exclusion_rationale"],
                "common_challenge": scene["common_challenge"],
                "checks": scene.get("checks") or [],
                "scope": (
                    "若主张 LATE，需交代顺从者与单调性等假设；"
                    "若排除限制不稳但分配清晰，可另行讨论 ITT，并说明与原问题的差别。"
                    "本卡不指定具体有效工具列，也不验证外生。"
                ),
            }
        )
    return cards


def _format_card(card: dict[str, Any]) -> str:
    lines = ["## 工具变量识别（skill）", "", "### 第一层：内生性诊断", ""]
    lines.append("| 解释变量 | 可能来源 | 机制与已有依据 | 待核实信息 |")
    lines.append("| --- | --- | --- | --- |")
    for item in card["layer1_endogeneity"]:
        var = item.get("variable") or "（未指定）"
        source = item.get("source") or ""
        mechanism = item.get("mechanism") or item.get("rationale") or ""
        to_verify = item.get("to_verify") or "—"
        lines.append(f"| {var} | {source} | {mechanism} | {to_verify} |")

    lines.extend(["", "### 第二层：识别策略卡", ""])
    for item in card["layer2_strategies"]:
        lines.append(f"**工具变量识别策略卡｜{item.get('name') or item.get('instrument_type')}**")
        lines.append("")
        lines.append(f"- **当前判断**：{item.get('judgment', '可继续核查')}")
        lines.append(f"- **研究问题与目标变量**：{item.get('target', '')}")
        lines.append(f"- **候选工具与第一阶段**：{item.get('instrument_type')}。{item.get('first_stage', '')}")
        lines.append(f"- **外生性依据**：{item.get('exogeneity', '')}")
        lines.append(f"- **排除限制的论证**：{item.get('exclusion_rationale', '')}")
        lines.append(f"- **最可能被质疑之处**：{item.get('common_challenge', '')}")
        checks = item.get("checks") or []
        if checks:
            lines.append(f"- **优先核查事项**：{'；'.join(checks)}")
        lines.append(f"- **效应适用范围**：{item.get('scope', '')}")
        lines.append("")

    lines.append(f"> {card['footer']}")
    return "\n".join(lines)


def _assert_safe(text: str) -> None:
    lowered = text.lower()
    for bad in _FORBIDDEN_PATTERNS:
        if bad.lower() in lowered:
            raise ValueError(f"IV skill 输出触碰禁止模式：{bad}")
