from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, Field


def _now_iso() -> str:
    """带本地时区偏移的 ISO-8601 时间串，便于前端直接展示。"""
    return datetime.now().astimezone().isoformat(timespec="seconds")


class LLMConfig(BaseModel):
    enabled: bool | None = Field(None, description="Whether model calls are enabled for this request.")
    api_key: str | None = Field(None, description="Temporary API key for this request.")
    base_url: str | None = Field(None, description="OpenAI-compatible API base URL.")
    model: str | None = Field(None, description="Model name.")
    timeout: float | None = Field(None, description="Request timeout in seconds.")


class ModelRequest(BaseModel):
    research_question: str
    columns: list[str]
    dependent_variable: str | None = None
    independent_variables: list[str] = Field(default_factory=list)
    entity_column: str | None = None
    time_column: str | None = None
    treatment_column: str | None = None
    running_variable: str | None = None
    instrument_variable: str | None = None
    policy_period: float | None = Field(None, description="DID 政策实施年份；为空时模板保留 TODO 占位。")
    cutoff: float | None = Field(None, description="RDD 断点；为空时按 0 处理。")
    bandwidth: float | None = Field(None, description="RDD 带宽；为空时退化为 running 变量标准差。")
    selection_column: str | None = Field(None, description="Heckman 选择方程 0/1 指示（是否进入结果方程）")
    quantile: float | None = Field(0.5, description="分位数回归目标分位，默认 0.5")
    llm_config: LLMConfig | None = None


class ModelRecommendation(BaseModel):
    model: str
    reason: str
    required_checks: list[str]
    generated_code: str
    provider: str = "rules"
    maas_used: bool = False
    maas_error: str | None = None
    maas_note: str | None = None


class ChatMessage(BaseModel):
    role: str
    content: str


class ChatContext(BaseModel):
    data_columns: list[str] = Field(default_factory=list)
    data_summary: str | None = None
    variable_settings: dict | None = None
    relationship_hints: list[dict] = Field(default_factory=list)
    research_path: dict | None = None
    recommended_model: str | None = None
    generated_code: str | None = None
    model_results: dict | None = None
    matched_cases: list[dict] = Field(default_factory=list, description="表格/问题与本地案例相似度 top-k")
    research_question: str | None = None
    project_memory: dict | None = Field(
        None,
        description="有界项目记忆：字典进度、HEAD/最近 runs、冻结点/批 id、missing_checks",
    )
    missing_checks: list[str] = Field(
        default_factory=list,
        description="对照指南 required_tests 尚未覆盖的检验提示",
    )


class ChatRequest(BaseModel):
    message: str
    history: list[ChatMessage] = Field(default_factory=list)
    context: ChatContext | None = None
    llm_config: LLMConfig | None = None


class ChatAction(BaseModel):
    type: str = Field(..., description="工作台操作类型，如 set_question / run_model")
    value: str | float | list[str] | None = None
    step: int | None = Field(None, description="goto_step 时使用的步骤号 1-4")


class ChatResponse(BaseModel):
    reply: str
    provider: str = "rules"
    maas_error: str | None = None
    actions: list[ChatAction] = Field(default_factory=list, description="小计建议前端执行的工作台操作")


class ColumnInfo(BaseModel):
    name: str
    dtype: str | None = None
    sample_values: list[str] = Field(default_factory=list)


class InferVariablesRequest(BaseModel):
    research_question: str
    columns: list[ColumnInfo]
    model_id: str | None = Field(None, description="选定模型时用于案例匹配")
    merge_case_match: bool = Field(True, description="是否与 /cases/match 的 apply_payload 合并")
    structure_hints: dict | None = Field(None, description="画像结构线索（panel/binary 等）")
    llm_config: LLMConfig | None = None


class InferVariablesResponse(BaseModel):
    dependent_variable: str | None = None
    independent_variables: list[str] = Field(default_factory=list)
    entity_column: str | None = None
    time_column: str | None = None
    treatment_column: str | None = None
    running_variable: str | None = None
    instrument_variable: str | None = None
    selection_column: str | None = None
    policy_period: float | None = None
    quantile: float | None = None
    cutoff: float | None = None
    bandwidth: float | None = None
    hints: list[str] = Field(default_factory=list, description="识别提示（断点变量等），供人矫正")
    reasoning: str
    provider: str = "rules"
    maas_error: str | None = None
    matched_case_id: str | None = None


class CaseMatchRequest(BaseModel):
    research_question: str = ""
    columns: list[str] = Field(default_factory=list)
    model_id: str | None = None
    case_id: str | None = Field(None, description="指定案例时直接生成 apply_payload")
    structure_hints: dict | None = None
    top_k: int = Field(3, ge=1, le=10)


class CaseMatchItem(BaseModel):
    case_id: str
    id: str | None = None
    model_id: str | None = None
    title: str | None = None
    kind: str | None = None
    score: float = 0.0
    similarity: float | None = None
    score_parts: dict | None = None
    design_summary: str | None = None
    identification: str | None = None
    study: dict | str | None = None
    suggested_mapping: dict | None = None
    suggested_params: dict | None = None
    warnings: list[str] = Field(default_factory=list)


class CaseMatchResponse(BaseModel):
    status: str
    message: str | None = None
    matches: list[CaseMatchItem] = Field(default_factory=list)
    apply_payload: dict | None = None
    llm_context: str | None = None


class CaseDetailResponse(BaseModel):
    status: str
    case: dict | None = None
    message: str | None = None


class CoefficientResult(BaseModel):
    variable: str
    coefficient: float | None = None
    std_error: float | None = None
    t_statistic: float | None = None
    p_value: float | None = None
    ci_lower: float | None = None
    ci_upper: float | None = None
    unit_display: str | None = Field(None, description="变量单位展示；未确认时为「待核」")


class ModelRunResults(BaseModel):
    sample_size: int
    r_squared: float | None = None
    r_squared_adjusted: float | None = None
    f_statistic: float | None = None
    f_pvalue: float | None = None
    log_likelihood: float | None = None
    coefficients: list[CoefficientResult]
    marginal_effects: list[CoefficientResult] | None = Field(
        None,
        description="平均边际效应（AME）；Logit/Probit 成功拟合后由 get_margeff(at='overall') 导出",
    )


class RunModelResponse(BaseModel):
    model_type: str
    success: bool
    results: ModelRunResults | None = None
    warnings: list[str] = Field(default_factory=list)
    diagnostics: dict = Field(default_factory=dict, description="进阶诊断：VIF/残差/类别平衡等")
    error: str | None = None
    execution_status: str = Field("executed", description="executed=已真实估计；planned=仅提供代码方案")
    code_template: str | None = Field(None, description="未能真实运行时给出的可运行代码模板")


class ReportRequest(BaseModel):
    research_question: str
    model_type: str
    model_results: dict | None = None
    inference_notes: str | None = None
    diagnostics: dict | None = None
    warnings: list[str] = Field(default_factory=list)
    llm_config: LLMConfig | None = None


class ReportResponse(BaseModel):
    markdown: str


# ---------------------------------------------------------------------------
# 变量字典：与「建模角色推断」(/infer-variables) 并存，只描述列的语义元数据。
# 字段名冻结，后续阶段只增不改名。
# ---------------------------------------------------------------------------


class VariableDictEntry(BaseModel):
    column: str
    label: str | None = None
    description: str | None = None
    type: str = Field("unknown", description="numeric/category/binary/datetime/text/unknown")
    unit: str | None = None
    price_basis: str | None = Field(None, description="current/constant/na")
    stat_basis: str | None = Field(None, description="total/per_capita/index/rate/other")
    population_basis: str | None = Field(None, description="resident/hukou/na")
    value_labels: dict[str, str] = Field(default_factory=dict)
    confidence: float | None = None
    confirmed: bool = False
    source: str = Field("ai", description="ai/user/mixed")
    unit_source: str = Field("none", description="rule/model/user/none")
    updated_at: str = Field(default_factory=lambda: _now_iso())

    def unit_display(self) -> str:
        """未确认或空单位一律「待核」，供变量卡/系数表/报告同步。"""
        if not self.confirmed or not (self.unit or "").strip():
            return "待核"
        return self.unit.strip()  # type: ignore[union-attr]


class VariableDictionary(BaseModel):
    dataset_id: str
    dataset_hash: str = ""
    entries: dict[str, VariableDictEntry] = Field(default_factory=dict)
    version: int = 1


class VariableDictInferRequest(BaseModel):
    research_question: str = ""
    dataset_id: str
    dataset_hash: str = ""
    columns: list[dict] = Field(default_factory=list)
    existing: VariableDictionary | None = None
    # False：忽略磁盘上已存字典（避免「确认过但含义为空」把推断永久锁死）
    reuse_stored: bool = True
    llm_config: LLMConfig | None = None


class VariableDictInferResponse(BaseModel):
    dictionary: VariableDictionary
    provider: str = "rules"
    maas_error: str | None = None


class VariableDictPatchItem(BaseModel):
    column: str
    before: dict = Field(default_factory=dict)
    after: dict = Field(default_factory=dict)
    op: str = Field("update", description="update/confirm")


class VariableDictPatchPreviewRequest(BaseModel):
    message: str
    dictionary: VariableDictionary
    llm_config: LLMConfig | None = None


class VariableDictPatchPreviewResponse(BaseModel):
    preview: list[VariableDictPatchItem] = Field(default_factory=list)
    assistant_summary: str = ""
    provider: str = "rules"
    maas_error: str | None = None


class VariableDictConfirmRequest(BaseModel):
    dataset_id: str
    dataset_hash: str = ""
    patches: list[VariableDictPatchItem] = Field(default_factory=list)
    dictionary: VariableDictionary


class VariableDictConfirmResponse(BaseModel):
    dictionary: VariableDictionary


# ---------------------------------------------------------------------------
# 结构化模型解读
# ---------------------------------------------------------------------------


class ExplanationSections(BaseModel):
    model_and_question: str = ""
    key_findings: str = ""
    stats_explained: str = ""
    reliability_limits: str = ""
    next_steps: str = ""


class CitedValue(BaseModel):
    path: str
    value: float | str


class ModelExplanation(BaseModel):
    status: str = Field("pending", description="pending/completed/failed/fallback")
    revision: int = 1
    research_question: str = ""
    sections: ExplanationSections | None = None
    cited_values: list[CitedValue] = Field(default_factory=list)
    provider: str = "rules"
    error: str | None = None
    created_at: str = Field(default_factory=lambda: _now_iso())


class ExplainVariable(BaseModel):
    column: str
    label: str | None = None
    unit: str | None = None


class ExplainVariables(BaseModel):
    dependent: ExplainVariable | None = None
    independent: list[ExplainVariable] = Field(default_factory=list)
    controls: list[str] = Field(default_factory=list)


class ExplainModelRequest(BaseModel):
    research_question: str
    model: str
    variables: ExplainVariables = Field(default_factory=ExplainVariables)
    model_results: ModelRunResults
    diagnostics: dict | None = None
    llm_config: LLMConfig | None = None


# ---------------------------------------------------------------------------
# 模型运行版本
# ---------------------------------------------------------------------------


class ModelRunConfig(BaseModel):
    dependent_variable: str
    independent_variables: list[str] = Field(default_factory=list)
    entity_column: str | None = None
    time_column: str | None = None
    treatment_column: str | None = None
    running_variable: str | None = None
    instrument_variable: str | None = None
    selection_column: str | None = None
    quantile: float | None = None


class ModelRunRecord(BaseModel):
    version_id: str
    parent_id: str | None = None
    created_at: str = Field(default_factory=lambda: _now_iso())
    research_question: str = ""
    dataset_id: str
    dataset_hash: str = ""
    variable_dictionary_snapshot: VariableDictionary | None = None
    model: str = "OLS"
    config: ModelRunConfig
    result: RunModelResponse
    diagnostics: dict = Field(default_factory=dict)
    ai_explanation: ModelExplanation | None = None
    checkpoint_id: str | None = None
    batch_id: str | None = None
    spec_id: str | None = None


class ModelRunCreateRequest(BaseModel):
    parent_id: str | None = None
    research_question: str = ""
    dataset_id: str
    dataset_hash: str = ""
    variable_dictionary_snapshot: VariableDictionary | None = None
    model: str = "OLS"
    config: ModelRunConfig
    result: RunModelResponse
    diagnostics: dict | None = None
    ai_explanation: ModelExplanation | None = None
    checkpoint_id: str | None = None
    batch_id: str | None = None
    spec_id: str | None = None


class CheckpointCreateRequest(BaseModel):
    project_id: str = ""
    dataset_id: str
    dataset_hash: str = ""
    dictionary_version: int = 1
    dictionary_snapshot: VariableDictionary | None = None
    research_question: str = ""
    model_defaults: dict = Field(default_factory=dict)


class CheckpointRecord(BaseModel):
    checkpoint_id: str
    project_id: str
    dataset_id: str
    dataset_hash: str = ""
    dictionary_version: int = 1
    dictionary_snapshot: VariableDictionary | None = None
    research_question: str = ""
    model_defaults: dict = Field(default_factory=dict)
    created_at: str = Field(default_factory=lambda: _now_iso())
    readonly: bool = True


class BatchSpec(BaseModel):
    spec_id: str
    model: str
    y: str
    x: list[str] = Field(default_factory=list)
    controls: list[str] = Field(default_factory=list)
    params: dict = Field(default_factory=dict)
    run_id: str | None = None
    status: str = Field("queued", description="queued/running/completed/failed")
    error: str | None = None


class BatchCreateRequest(BaseModel):
    checkpoint_id: str
    intent: str = Field(..., description="confirmatory/exploratory")
    specs: list[dict] = Field(default_factory=list)
    dataset_csv_base64: str | None = Field(
        None, description="可选：utf-8 CSV 的 base64；测试或无上传文件时使用"
    )


class BatchRecord(BaseModel):
    batch_id: str
    checkpoint_id: str
    dataset_id: str
    intent: str
    spec_count: int
    expected_false_positives: float
    status: str = "queued"
    specs: list[BatchSpec] = Field(default_factory=list)
    created_at: str = Field(default_factory=lambda: _now_iso())


class BatchCompareRequest(BaseModel):
    spec_ids: list[str] = Field(default_factory=list)


class RddScanRequest(BaseModel):
    y: str
    columns: list[str] = Field(default_factory=list)
    alpha: float = 0.05
    min_side_n: int = 20
    bandwidth: float | None = None


class RddCandidate(BaseModel):
    running_column: str
    cutoff: float
    n_left: int
    n_right: int
    jump: float | None = None
    jump_p: float | None = None
    bandwidth: float | None = None
    manipulation_note: str = ""
    recommended: bool = False


class IvIdentifyRequest(BaseModel):
    research_question: str = ""
    candidate_variables: list[str] = Field(default_factory=list)
    context: str = ""


class ModelRunListResponse(BaseModel):
    runs: list[ModelRunRecord] = Field(default_factory=list)


class ModelRunCompareRequest(BaseModel):
    left_id: str
    right_id: str
    dataset_id: str


class ModelRunCompareResponse(BaseModel):
    comparable: bool
    incomparable_reason: str | None = None
    config_diff: dict = Field(default_factory=dict)
    metrics_diff: dict = Field(default_factory=dict)
    explanations: dict = Field(default_factory=dict)
    ai_diff_summary: str | None = None


# ---------------------------------------------------------------------------
# 关系图数据（数字只能来自 Python）
# ---------------------------------------------------------------------------


class ChartCaption(BaseModel):
    how_to_read: str = ""
    finding: str = ""
    caveat: str = ""


class ScatterPoint(BaseModel):
    x: float
    y: float


class ScatterFit(BaseModel):
    slope: float
    intercept: float


class ScatterResponse(BaseModel):
    x: str
    y: str
    points: list[ScatterPoint] = Field(default_factory=list)
    fit: ScatterFit | None = None
    r: float | None = None
    p_value: float | None = None
    n: int = 0
    warnings: list[str] = Field(default_factory=list)
    caption: ChartCaption = Field(default_factory=ChartCaption)


class CorrHeatmapResponse(BaseModel):
    columns: list[str] = Field(default_factory=list)
    matrix: list[list[float | None]] = Field(default_factory=list)
    n_matrix: list[list[int]] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)
    caption: ChartCaption = Field(default_factory=ChartCaption)


class HistogramBin(BaseModel):
    left: float
    right: float
    count: int


class HistogramResponse(BaseModel):
    column: str
    bins: list[HistogramBin] = Field(default_factory=list)
    n: int = 0
    mean: float | None = None
    std: float | None = None
    warnings: list[str] = Field(default_factory=list)
    caption: ChartCaption = Field(default_factory=ChartCaption)


class BoxplotStats(BaseModel):
    column: str
    n: int = 0
    min: float | None = None
    q1: float | None = None
    median: float | None = None
    q3: float | None = None
    max: float | None = None
    outlier_count: int = 0
    outliers: list[float] = Field(default_factory=list)


class BoxplotResponse(BaseModel):
    columns: list[str] = Field(default_factory=list)
    series: list[BoxplotStats] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)
    caption: ChartCaption = Field(default_factory=ChartCaption)


class CategoryBarItem(BaseModel):
    label: str
    count: int
    share: float
    metric: float | None = None


class CategoryBarResponse(BaseModel):
    column: str
    items: list[CategoryBarItem] = Field(default_factory=list)
    n: int = 0
    unique: int = 0
    value_column: str | None = None
    metric_label: str | None = None
    warnings: list[str] = Field(default_factory=list)
    caption: ChartCaption = Field(default_factory=ChartCaption)
