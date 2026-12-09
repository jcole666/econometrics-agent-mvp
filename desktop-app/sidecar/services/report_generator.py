from __future__ import annotations

from datetime import datetime
from typing import Any

from sidecar.schemas import ReportRequest, ReportResponse


def generate_markdown_report(request: ReportRequest) -> ReportResponse:
    missing = _missing_from_request(request)
    model_label = (request.model_type or "未指定模型").strip()
    generated_at = datetime.now().strftime("%Y-%m-%d %H:%M")
    results = request.model_results if isinstance(request.model_results, dict) else {}

    sections = [
        "# 计量分析报告",
        _cover_meta(request.research_question, model_label, generated_at, results),
        "---",
        _section("一、研究问题", request.research_question or "（未填写）"),
        _section("二、模型设定与识别策略", _model_summary(model_label)),
        _section("三、估计结果", _results_summary(model_label, results)),
        _section("四、诊断与建模提醒", _model_notes(model_label)),
    ]
    if missing:
        lines = [
            "以下必报检验在本地指南中列出，但本次结果/诊断中尚未覆盖。",
            "这不代表检验已失败，只表示报告中尚未纳入：",
            "",
        ]
        lines.extend(f"- {item}" for item in missing)
        sections.append(_section("五、尚未覆盖的检验", "\n".join(lines)))
    if request.inference_notes:
        sections.append(_section("六、分析补充", request.inference_notes))
    sections.append(
        _section(
            "七、结论边界",
            "本报告由工作台根据当前运行结果自动整理，仅供研究草稿与教学演示。"
            "正式投稿或决策前，请核对变量口径、识别假设、稳健性检验与数据来源。"
            f" 识别边界：{_boundary_note(model_label)}",
        )
    )
    return ReportResponse(markdown="\n\n".join(sections).strip() + "\n")


def _cover_meta(
    question: str,
    model_label: str,
    generated_at: str,
    results: dict[str, Any],
) -> str:
    sample = results.get("sample_size")
    sample_text = str(sample) if sample is not None else "—"
    q = (question or "（未填写）").strip().replace("\n", " ")
    if len(q) > 48:
        q = q[:48] + "…"
    return "\n".join(
        [
            "| 项目 | 内容 |",
            "| --- | --- |",
            f"| 报告标题 | 计量分析报告 |",
            f"| 研究问题 | {q} |",
            f"| 估计模型 | {model_label} |",
            f"| 有效样本量 | {sample_text} |",
            f"| 生成时间 | {generated_at} |",
            "| 文档性质 | 研究草稿 / 可导出 Markdown、PDF、Word |",
        ]
    )


def _missing_from_request(request: ReportRequest) -> list[str]:
    from sidecar.services.model_guide_rag import compute_missing_checks

    diagnostics = request.diagnostics if isinstance(request.diagnostics, dict) else {}
    results = request.model_results if isinstance(request.model_results, dict) else {}
    if not diagnostics and isinstance(results.get("diagnostics"), dict):
        diagnostics = results.get("diagnostics") or {}
    warnings = list(request.warnings or [])
    if isinstance(results.get("warnings"), list):
        warnings.extend(str(item) for item in results.get("warnings") or [])
    return compute_missing_checks(request.model_type, diagnostics=diagnostics, warnings=warnings)


def _section(title: str, body: str) -> str:
    return f"## {title}\n\n{body.strip()}"


def _model_summary(model_type: str) -> str:
    from sidecar.services.model_guide_rag import retrieve_model_guide

    guide = retrieve_model_guide(model_type)
    if guide.get("status") == "ok":
        assumptions = list(guide.get("assumptions") or [])[:3]
        summary = str(guide.get("summary") or "").strip()
        bits = [summary] if summary else [f"当前模型为 **{guide.get('label') or model_type}**。"]
        if assumptions:
            bits.append("")
            bits.append("**适用前提**")
            bits.extend(f"- {item}" for item in assumptions)
        return "\n".join(bits)

    explanations = {
        "OLS": "OLS 用于估计连续型被解释变量的基准线性关系，适合作为第一版影响关系模型。",
        "Logit": "Logit 适用于 0/1 型结果变量，解释时应关注预测概率或边际效应。",
        "DID": "DID 适合政策前后、处理组与对照组的比较，核心前提是平行趋势。",
        "RDD": "RDD 适合存在明确断点或门槛的场景，重点关注断点附近的局部比较。",
        "IV-2SLS": "IV-2SLS 适合存在内生性且有可信工具变量的场景。",
        "Panel Fixed Effects": "面板固定效应用于控制个体层面不随时间变化的不可观测差异。",
    }
    normalized = model_type.strip() or "未知模型"
    return explanations.get(normalized, f"当前模型为 **{normalized}**，解释前需要继续确认变量定义和模型假设。")


def _results_summary(model_type: str, results: dict[str, Any]) -> str:
    if not results:
        return "当前还没有模型运行结果。请先运行模型，再把这一节作为正式报告内容。"

    lines: list[str] = ["### 3.1 拟合概览", ""]
    if results.get("sample_size") is not None:
        lines.append(f"- 有效样本量：{results['sample_size']}")
    if results.get("r_squared") is not None:
        lines.append(f"- R²：{_fmt(results['r_squared'])}")
    if results.get("r_squared_adjusted") is not None:
        lines.append(f"- 调整后 R²：{_fmt(results['r_squared_adjusted'])}")
    if results.get("f_statistic") is not None:
        lines.append(f"- F 统计量：{_fmt(results['f_statistic'])}")
    if results.get("f_pvalue") is not None:
        lines.append(f"- F 检验 p 值：{_fmt(results['f_pvalue'])}")

    coefficients = results.get("coefficients") or []
    if coefficients:
        main = _main_coefficient(coefficients)
        lines.extend(["", "### 3.2 核心发现", ""])
        if main:
            lines.append(f"- {_coefficient_sentence(main)}")

        significant = _significant_coefficients(coefficients)
        if significant:
            items = [
                f"{_translate_variable(item.get('variable', ''))}（{_direction(item.get('coefficient'))}，p={_fmt(item.get('p_value'))}）"
                for item in significant
            ]
            lines.append(f"- 5% 水平显著项：{'；'.join(items)}")
        else:
            lines.append("- 5% 水平显著项：暂未看到通过 5% 显著性检验的解释变量。")

        lines.append(f"- 解释边界：{_boundary_note(model_type)}")
        lines.extend(["", "### 3.3 系数表", ""])
        lines.append("| 变量 | 单位 | 系数 | 标准误 | 统计量 | p 值 |")
        lines.append("|---|---|---:|---:|---:|---:|")
        for item in coefficients:
            unit = str(item.get("unit_display") or "待核")
            lines.append(
                "| {variable} | {unit} | {coef} | {std} | {stat} | {p} |".format(
                    variable=_translate_variable(item.get("variable", "")),
                    unit=unit,
                    coef=_fmt(item.get("coefficient")),
                    std=_fmt(item.get("std_error")),
                    stat=_fmt(item.get("t_statistic")),
                    p=_fmt(item.get("p_value")),
                )
            )

    return "\n".join(lines) if lines else "模型结果字段不足，暂时无法生成详细摘要。"


def _model_notes(model_type: str) -> str:
    from sidecar.services.model_guide_rag import retrieve_model_guide

    guide = retrieve_model_guide(model_type)
    if guide.get("status") == "ok":
        misuse = list(guide.get("common_misuse") or [])[:4]
        tests = list(guide.get("required_tests") or [])[:4]
        report = list(guide.get("report_writing") or [])[:3]
        chunks: list[str] = []
        if tests:
            chunks.append("**必报检验**")
            chunks.extend(f"- {item}" for item in tests)
            chunks.append("")
        if misuse:
            chunks.append("**常见误用**")
            chunks.extend(f"- {item}" for item in misuse)
            chunks.append("")
        if report:
            chunks.append("**报告写法**")
            chunks.extend(f"- {item}" for item in report)
        if chunks:
            return "\n".join(chunks).strip()

    normalized = model_type.strip()
    notes = {
        "OLS": "建议继续检查缺失值、多重共线性、异常值，并优先报告稳健标准误。",
        "Logit": "建议检查 Y 是否确实为 0/1、类别是否严重不平衡，并在解释时关注边际效应。",
        "DID": "建议补充处理组、政策后变量、平行趋势检验和聚类稳健标准误。",
        "RDD": "建议补充执行变量、断点、带宽选择和断点操纵检验。",
        "IV-2SLS": "建议补充第一阶段强度、工具变量相关性和排除限制论证。",
        "Panel Fixed Effects": "建议确认个体/时间索引，并选择合适的协方差估计方式。",
    }
    return notes.get(normalized, "建议结合变量定义、模型假设和数据结构继续检查估计是否可靠。")


def _main_coefficient(coefficients: list[dict[str, Any]]) -> dict[str, Any] | None:
    for item in coefficients:
        if not _is_intercept(item.get("variable")) and _as_float(item.get("coefficient")) is not None:
            return item
    for item in coefficients:
        if _as_float(item.get("coefficient")) is not None:
            return item
    return None


def _significant_coefficients(coefficients: list[dict[str, Any]]) -> list[dict[str, Any]]:
    picked = []
    for item in coefficients:
        if _is_intercept(item.get("variable")):
            continue
        p_value = _as_float(item.get("p_value"))
        if p_value is not None and p_value <= 0.05:
            picked.append(item)

    picked.sort(key=lambda item: _as_float(item.get("p_value")) or 1)
    return picked[:3]


def _coefficient_sentence(item: dict[str, Any]) -> str:
    name = _translate_variable(item.get("variable", ""))
    coef = _fmt(item.get("coefficient"))
    p_value = _as_float(item.get("p_value"))
    direction = _direction(item.get("coefficient"))
    if p_value is None:
        return f"{name} 的系数为 {coef}（{direction}）。"
    if p_value <= 0.05:
        return f"{name} 的系数为 {coef}（{direction}），p={_fmt(p_value)}，在 5% 水平显著。"
    return f"{name} 的系数为 {coef}（{direction}），p={_fmt(p_value)}，在 5% 水平不显著。"


def _boundary_note(model_type: str) -> str:
    normalized = (model_type or "").lower()
    if "did" in normalized or "事件" in normalized:
        return "本结果依赖平行趋势等识别假设，不能直接等同于已证明因果。"
    if "rdd" in normalized or "断点" in normalized:
        return "本结果主要反映断点附近的局部效应，外推需谨慎。"
    if "iv" in normalized or "工具" in normalized or "gmm" in normalized:
        return "工具变量结论依赖排除限制，排除限制本身无法由数据单独证明。"
    if "ols" in normalized or "panel" in normalized or "固定效应" in normalized:
        return "在未额外论证识别策略前，应把系数理解为条件相关关系。"
    return "解释时请区分统计关联与因果识别假设。"


def _translate_variable(name: Any) -> str:
    return str(name or "").strip() or "变量"


def _direction(value: Any) -> str:
    number = _as_float(value)
    if number is None:
        return "方向不明"
    if number > 0:
        return "正向"
    if number < 0:
        return "负向"
    return "接近零"


def _is_intercept(name: Any) -> bool:
    text = str(name or "").strip().lower()
    return text in {"const", "intercept", "截距", "constant"}


def _as_float(value: Any) -> float | None:
    try:
        if value is None or value == "":
            return None
        return float(value)
    except Exception:
        return None


def _fmt(value: Any) -> str:
    number = _as_float(value)
    if number is None:
        return "—"
    if abs(number) >= 100 or abs(number) < 0.001:
        return f"{number:.4g}"
    return f"{number:.4f}".rstrip("0").rstrip(".")
