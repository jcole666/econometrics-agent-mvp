export type Provider = "rules" | "huawei_maas" | "custom_model" | "model_error" | string;

export interface LLMConfig {
  enabled?: boolean | null;
  api_key?: string | null;
  base_url?: string | null;
  model?: string | null;
  timeout?: number | null;
}

export interface ProfileColumn {
  name: string;
  dtype: string;
  missing: number;
  missing_rate: number;
  unique: number;
  kind: string;
  sample_values: string[];
  min?: number | null;
  max?: number | null;
  non_null?: number | null;
}

export interface DiagnosticColumn {
  name: string;
  missing?: number;
  missing_rate?: number;
}

export interface CategoricalSummary {
  name: string;
  unique: number;
  top_values: string[];
}

export interface OutlierColumn {
  name: string;
  outliers: number;
  lower_bound: number;
  upper_bound: number;
}

export interface ModelingWarning {
  name: string;
  reason: string;
}

export interface RelationshipHint {
  left: string;
  right: string;
  method: string;
  score: number;
  direction: string;
  note: string;
}

export interface PanelHint {
  entity_column: string;
  time_column: string;
  units: number;
  periods: number;
  observed_cells: number;
  expected_cells: number;
  is_balanced: boolean;
  missing_cells: number;
}

export interface DataDiagnostics {
  total_missing: number;
  missing_rate: number;
  duplicate_rows: number;
  numeric_columns: number;
  categorical_columns: number;
  datetime_columns: number;
  possible_time_columns: string[];
  possible_entity_columns: string[];
  high_missing_columns: DiagnosticColumn[];
  constant_columns: string[];
  categorical_summaries: CategoricalSummary[];
  outlier_columns: OutlierColumn[];
  modeling_warnings: ModelingWarning[];
  relationship_hints: RelationshipHint[];
  panel_hint: PanelHint | null;
}

export interface DataProfile {
  rows: number;
  columns_count: number;
  columns: ProfileColumn[];
  diagnostics?: DataDiagnostics;
}

export interface ColumnInfo {
  name: string;
  dtype?: string | null;
  sample_values?: string[];
}

export interface InferVariablesRequest {
  research_question: string;
  columns: ColumnInfo[];
  model_id?: string | null;
  merge_case_match?: boolean;
  structure_hints?: Record<string, unknown> | null;
  llm_config?: LLMConfig | null;
}

export interface InferVariablesResponse {
  dependent_variable: string | null;
  independent_variables: string[];
  entity_column: string | null;
  time_column: string | null;
  treatment_column: string | null;
  running_variable: string | null;
  instrument_variable: string | null;
  selection_column?: string | null;
  policy_period?: number | null;
  quantile?: number | null;
  cutoff?: number | null;
  bandwidth?: number | null;
  hints?: string[];
  reasoning: string;
  provider: Provider;
  maas_error?: string | null;
  matched_case_id?: string | null;
}

export interface CaseMatchItem {
  case_id: string;
  id?: string | null;
  model_id?: string | null;
  title?: string | null;
  kind?: string | null;
  score?: number;
  similarity?: number | null;
  design_summary?: string | null;
  identification?: string | null;
  study?: Record<string, unknown> | string | null;
  suggested_mapping?: Record<string, unknown> | null;
}

export interface CaseMatchResponse {
  status: string;
  message?: string | null;
  matches: CaseMatchItem[];
  apply_payload?: Record<string, unknown> | null;
  llm_context?: string | null;
}

export interface ModelRequest {
  research_question: string;
  columns: string[];
  dependent_variable?: string | null;
  independent_variables: string[];
  entity_column?: string | null;
  time_column?: string | null;
  treatment_column?: string | null;
  running_variable?: string | null;
  instrument_variable?: string | null;
  policy_period?: number | null;
  cutoff?: number | null;
  bandwidth?: number | null;
  selection_column?: string | null;
  quantile?: number | null;
  spatial_weights?: Record<string, unknown> | Array<Record<string, unknown> | number[]> | null;
  doubleml_learner?: string | null;
  doubleml_n_folds?: number | null;
  llm_config?: LLMConfig | null;
}

export interface ModelRecommendation {
  model: string;
  reason: string;
  required_checks: string[];
  generated_code: string;
  provider: Provider;
  maas_used: boolean;
  maas_error?: string | null;
  maas_note?: string | null;
}

export interface CoefficientResult {
  variable: string;
  coefficient: number | null;
  std_error: number | null;
  t_statistic: number | null;
  p_value: number | null;
  ci_lower: number | null;
  ci_upper: number | null;
  unit_display?: string | null;
}

export interface ModelRunResults {
  sample_size: number;
  r_squared: number | null;
  r_squared_adjusted: number | null;
  f_statistic: number | null;
  f_pvalue: number | null;
  log_likelihood: number | null;
  coefficients: CoefficientResult[];
}

export interface RunModelResponse {
  model_type: string;
  success: boolean;
  results: ModelRunResults | null;
  warnings: string[];
  diagnostics?: {
    vif?: Array<{ variable: string; vif: number | null; note?: string }>;
    residuals?: {
      n?: number;
      mean?: number | null;
      std?: number | null;
      skewness?: number | null;
      breusch_pagan_p?: number | null;
    };
    class_balance?: {
      counts?: Record<string, number>;
      shares?: Record<string, number>;
      n?: number;
      min_share?: number | null;
    };
    [key: string]: unknown;
  };
  error?: string | null;
  /** executed=已真实估计；planned=仅提供代码方案 */
  execution_status?: "executed" | "planned";
  code_template?: string | null;
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface ChatContext {
  data_columns: string[];
  data_summary?: string | null;
  variable_settings?: Record<string, unknown> | null;
  relationship_hints?: RelationshipHint[];
  research_path?: Record<string, unknown> | null;
  recommended_model?: string | null;
  generated_code?: string | null;
  model_results?: ModelRunResults | null;
  matched_cases?: CaseMatchItem[];
  research_question?: string | null;
  project_memory?: Record<string, unknown> | null;
  missing_checks?: string[];
}

export interface ChatActionPayload {
  type: string;
  value?: string | number | string[] | null;
  step?: number | null;
}

export interface ChatResponse {
  reply: string;
  provider: Provider;
  maas_error?: string | null;
  actions?: ChatActionPayload[];
}

export interface ReportResponse {
  markdown: string;
}

// ---------------------------------------------------------------------------
// 变量字典（语义元数据，与 /infer-variables 的建模角色并存）
// ---------------------------------------------------------------------------

export type VariableSemanticType = "numeric" | "category" | "binary" | "datetime" | "text" | "unknown";

export interface VariableDictEntry {
  column: string;
  label: string | null;
  description: string | null;
  type: VariableSemanticType;
  unit: string | null;
  price_basis?: string | null;
  stat_basis?: string | null;
  population_basis?: string | null;
  value_labels: Record<string, string>;
  confidence: number | null;
  confirmed: boolean;
  source: "ai" | "user" | "mixed";
  unit_source?: "rule" | "model" | "user" | "none";
  updated_at: string;
}

export interface ModelCatalogItem {
  id: string;
  label: string;
  family: string;
  status: "executed" | "planned";
  summary: string;
  keywords: string[];
}

export interface ModelGuideResponse {
  status: "ok" | "not_found";
  model: string;
  label?: string;
  execution_status?: string;
  summary?: string;
  sections: Record<string, string>;
  assumptions?: string[];
  required_tests?: string[];
  result_card_hints?: string[];
  report_writing?: string[];
  detailed_explanation?: string[];
  common_misuse?: string[];
  related_cases?: Array<Record<string, unknown>>;
  citations: string[];
  message?: string | null;
}

export interface VariableDictionary {
  dataset_id: string;
  dataset_hash: string;
  entries: Record<string, VariableDictEntry>;
  version: number;
}

export interface VariableDictInferRequest {
  research_question?: string;
  dataset_id: string;
  dataset_hash?: string;
  columns: ProfileColumn[] | ColumnInfo[];
  existing?: VariableDictionary | null;
  /** 为 false 时不从磁盘读旧字典，避免空确认锁死自动填充 */
  reuse_stored?: boolean;
  llm_config?: LLMConfig | null;
}

export interface VariableDictInferResponse {
  dictionary: VariableDictionary;
  provider: Provider;
  maas_error?: string | null;
}

export interface VariableDictPatchItem {
  column: string;
  before: Partial<VariableDictEntry>;
  after: Partial<VariableDictEntry>;
  op: "update" | "confirm";
}

export interface VariableDictPatchPreviewResponse {
  preview: VariableDictPatchItem[];
  assistant_summary: string;
  provider: Provider;
  maas_error?: string | null;
}

export interface VariableDictConfirmRequest {
  dataset_id: string;
  dataset_hash?: string;
  patches: VariableDictPatchItem[];
  dictionary: VariableDictionary;
}

export interface VariableDictConfirmResponse {
  dictionary: VariableDictionary;
}

// ---------------------------------------------------------------------------
// 结构化模型解读
// ---------------------------------------------------------------------------

export interface ExplanationSections {
  model_and_question: string;
  key_findings: string;
  stats_explained: string;
  reliability_limits: string;
  next_steps: string;
}

export interface CitedValue {
  path: string;
  value: number | string;
}

export interface ModelExplanation {
  status: "pending" | "completed" | "failed" | "fallback";
  revision: number;
  research_question: string;
  sections: ExplanationSections | null;
  cited_values: CitedValue[];
  provider: Provider;
  error: string | null;
  created_at: string;
}

export interface ExplainVariable {
  column: string;
  label?: string | null;
  unit?: string | null;
}

export interface ExplainModelRequest {
  research_question: string;
  model: string;
  variables: {
    dependent: ExplainVariable | null;
    independent: ExplainVariable[];
    controls?: string[];
  };
  model_results: ModelRunResults;
  diagnostics?: Record<string, unknown> | null;
  llm_config?: LLMConfig | null;
}

// ---------------------------------------------------------------------------
// 模型运行版本
// ---------------------------------------------------------------------------

export interface ModelRunConfig {
  dependent_variable: string;
  independent_variables: string[];
  entity_column?: string | null;
  time_column?: string | null;
  treatment_column?: string | null;
  running_variable?: string | null;
  instrument_variable?: string | null;
}

export interface CheckpointRecord {
  checkpoint_id: string;
  project_id: string;
  dataset_id: string;
  dataset_hash: string;
  dictionary_version: number;
  dictionary_snapshot?: VariableDictionary | null;
  research_question: string;
  model_defaults?: Record<string, unknown>;
  created_at: string;
  readonly?: boolean;
}

export interface ModelRunRecord {
  version_id: string;
  parent_id: string | null;
  created_at: string;
  research_question: string;
  dataset_id: string;
  dataset_hash: string;
  variable_dictionary_snapshot: VariableDictionary | null;
  model: string;
  config: ModelRunConfig;
  result: RunModelResponse;
  diagnostics: Record<string, unknown>;
  ai_explanation: ModelExplanation | null;
  checkpoint_id?: string | null;
  batch_id?: string | null;
  spec_id?: string | null;
}

export interface ModelRunCreateRequest {
  parent_id?: string | null;
  research_question: string;
  dataset_id: string;
  dataset_hash: string;
  variable_dictionary_snapshot?: VariableDictionary | null;
  model: string;
  config: ModelRunConfig;
  result: RunModelResponse;
  diagnostics?: Record<string, unknown> | null;
  ai_explanation?: ModelExplanation | null;
  checkpoint_id?: string | null;
  batch_id?: string | null;
  spec_id?: string | null;
}

export interface ModelRunListResponse {
  runs: ModelRunRecord[];
}

export interface ModelRunCompareResponse {
  comparable: boolean;
  incomparable_reason: string | null;
  config_diff: Record<string, unknown>;
  metrics_diff: Record<string, unknown>;
  explanations: { left?: ModelExplanation | null; right?: ModelExplanation | null };
  ai_diff_summary: string | null;
}

// ---------------------------------------------------------------------------
// 关系图
// ---------------------------------------------------------------------------

export interface ChartCaption {
  how_to_read: string;
  finding: string;
  caveat: string;
}

export interface ScatterPoint {
  x: number;
  y: number;
}

export interface ScatterResponse {
  x: string;
  y: string;
  points: ScatterPoint[];
  fit: { slope: number; intercept: number } | null;
  r: number | null;
  p_value: number | null;
  n: number;
  warnings: string[];
  caption: ChartCaption;
}

export interface CorrHeatmapResponse {
  columns: string[];
  matrix: (number | null)[][];
  n_matrix: number[][];
  warnings: string[];
  caption: ChartCaption;
}

export interface HistogramBin {
  left: number;
  right: number;
  count: number;
}

export interface HistogramResponse {
  column: string;
  bins: HistogramBin[];
  n: number;
  mean: number | null;
  std: number | null;
  warnings: string[];
  caption: ChartCaption;
}

export interface BoxplotStats {
  column: string;
  n: number;
  min: number | null;
  q1: number | null;
  median: number | null;
  q3: number | null;
  max: number | null;
  outlier_count: number;
  outliers: number[];
}

export interface BoxplotResponse {
  columns: string[];
  series: BoxplotStats[];
  warnings: string[];
  caption: ChartCaption;
}

export interface CategoryBarItem {
  label: string;
  count: number;
  share: number;
  metric?: number | null;
}

export interface CategoryBarResponse {
  column: string;
  items: CategoryBarItem[];
  n: number;
  unique: number;
  value_column?: string | null;
  metric_label?: string | null;
  warnings: string[];
  caption: ChartCaption;
}
