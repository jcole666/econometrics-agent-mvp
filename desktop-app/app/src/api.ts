import type {
  ChatContext,
  ChatMessage,
  ChatResponse,
  DataProfile,
  InferVariablesRequest,
  InferVariablesResponse,
  LLMConfig,
  ModelRecommendation,
  ModelRequest,
  ReportResponse,
  BoxplotResponse,
  CategoryBarResponse,
  CorrHeatmapResponse,
  ExplainModelRequest,
  HistogramResponse,
  ModelExplanation,
  ModelRunCompareResponse,
  ModelRunCreateRequest,
  ModelRunListResponse,
  ModelRunRecord,
  RunModelResponse,
  ScatterResponse,
  VariableDictConfirmRequest,
  VariableDictConfirmResponse,
  VariableDictInferRequest,
  VariableDictInferResponse,
  VariableDictPatchItem,
  VariableDictPatchPreviewResponse,
  VariableDictionary,
  ModelCatalogItem,
  ModelGuideResponse,
  CaseMatchResponse
} from "./types";

const BASE_URL = (import.meta.env.VITE_SIDECAR_URL as string | undefined) ?? "http://127.0.0.1:8768";

/** 每次请求现取令牌，避免模块加载早于 preload 时把空字符串锁死。 */
function localToken() {
  if (typeof window === "undefined") return "";
  return window.workbench?.localToken ?? "";
}

function withToken(init?: RequestInit): RequestInit {
  const headers = new Headers(init?.headers);
  const token = localToken();
  if (token) {
    headers.set("X-Xiaoji-Token", token);
  }
  return { ...init, headers };
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${BASE_URL}${path}`, withToken(init));
  const contentType = response.headers.get("content-type") ?? "";
  const body = contentType.includes("application/json") ? await response.json() : await response.text();

  if (!response.ok) {
    const message = typeof body === "string" ? body : body.detail ?? JSON.stringify(body);
    throw new Error(message);
  }
  return body as T;
}

export async function getHealth(): Promise<{ status: string; maas: Record<string, unknown> }> {
  return requestJson("/health");
}

export async function profileData(file: File): Promise<DataProfile> {
  const form = new FormData();
  form.append("file", file);
  return requestJson("/profile-data", { method: "POST", body: form });
}

export async function loadSampleProfile(): Promise<DataProfile> {
  return requestJson("/sample-profile");
}

export async function loadSampleFile(): Promise<File> {
  const response = await fetch(`${BASE_URL}/sample-data`, withToken());
  if (!response.ok) {
    throw new Error("无法加载样例数据。");
  }
  const blob = await response.blob();
  return new File([blob], "sample_city_panel.csv", { type: "text/csv" });
}

export async function inferVariables(payload: InferVariablesRequest): Promise<InferVariablesResponse> {
  return requestJson("/infer-variables", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
}

export async function recommendModel(payload: ModelRequest): Promise<ModelRecommendation> {
  return requestJson("/recommend-model", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
}

export async function fetchModelCatalog(): Promise<{ models: ModelCatalogItem[]; executed_count: number; planned_count: number }> {
  return requestJson("/models/catalog");
}

export async function fetchModelGuide(modelId: string): Promise<ModelGuideResponse> {
  return requestJson(`/models/guide/${encodeURIComponent(modelId)}`);
}

export async function matchCases(payload: {
  research_question: string;
  columns: string[];
  model_id?: string | null;
  structure_hints?: Record<string, unknown> | null;
  top_k?: number;
  case_id?: string | null;
}): Promise<CaseMatchResponse> {
  const raw = await requestJson<CaseMatchResponse & { matches?: Array<Record<string, unknown>> }>("/cases/match", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
  const matches = (raw.matches || []).map((item) => {
    const row = item as unknown as Record<string, unknown>;
    return {
      case_id: String(row.case_id || row.id || ""),
      model_id: (row.model_id as string | null | undefined) ?? null,
      title: (row.title as string | null | undefined) ?? null,
      kind: (row.kind as string | null | undefined) ?? null,
      score: typeof row.score === "number" ? row.score : 0,
      similarity: typeof row.similarity === "number" ? row.similarity : null,
      design_summary: (row.design_summary as string | null | undefined) ?? null,
      identification: (row.identification as string | null | undefined) ?? null,
      study: (row.study as Record<string, unknown> | string | null | undefined) ?? null,
      suggested_mapping: (row.suggested_mapping as Record<string, unknown> | null | undefined) ?? null
    };
  });
  return { ...raw, matches };
}

export async function fetchCase(caseId: string): Promise<{ status: string; case?: Record<string, unknown>; message?: string }> {
  return requestJson(`/cases/${encodeURIComponent(caseId)}`);
}

export async function createCheckpoint(payload: {
  project_id?: string;
  dataset_id: string;
  dataset_hash?: string;
  dictionary_version?: number;
  dictionary_snapshot?: VariableDictionary | null;
  research_question?: string;
  model_defaults?: Record<string, unknown>;
}): Promise<import("./types").CheckpointRecord> {
  return requestJson("/checkpoints", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
}

export async function listCheckpoints(datasetId: string): Promise<import("./types").CheckpointRecord[]> {
  const body = await requestJson<{ checkpoints: import("./types").CheckpointRecord[] }>(
    `/checkpoints?dataset_id=${encodeURIComponent(datasetId)}`
  );
  return body.checkpoints || [];
}

export async function getCheckpoint(
  datasetId: string,
  checkpointId: string
): Promise<import("./types").CheckpointRecord> {
  return requestJson(
    `/checkpoints/${encodeURIComponent(checkpointId)}?dataset_id=${encodeURIComponent(datasetId)}`
  );
}

export async function identifyDidSkill(payload: {
  research_question: string;
  candidate_variables?: string[];
  context?: string;
}): Promise<{ status: string; markdown?: string; card?: Record<string, unknown> }> {
  return requestJson("/skills/did-identify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
}

export async function identifyRddSkill(payload: {
  research_question: string;
  candidate_variables?: string[];
  context?: string;
}): Promise<{ status: string; markdown?: string; card?: Record<string, unknown> }> {
  return requestJson("/skills/rdd-identify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
}

export async function fetchVersionGraph(datasetId: string): Promise<{
  dataset_id: string;
  checkpoints: import("./types").CheckpointRecord[];
  runs: import("./types").ModelRunRecord[];
  nodes: Array<Record<string, unknown>>;
  edges: Array<{ from: string; to: string; type: string }>;
}> {
  return requestJson(`/version-graph?dataset_id=${encodeURIComponent(datasetId)}`);
}

export async function submitBatch(payload: {
  file: File;
  checkpoint_id: string;
  intent: "confirmatory" | "exploratory";
  specs: Array<Record<string, unknown>>;
}): Promise<Record<string, unknown>> {
  const form = new FormData();
  form.append("file", payload.file);
  form.append("checkpoint_id", payload.checkpoint_id);
  form.append("intent", payload.intent);
  form.append("specs_json", JSON.stringify(payload.specs));
  return requestJson("/batches", { method: "POST", body: form });
}

export async function scanRddCandidates(
  file: File,
  y: string,
  columns: string[] = [],
  alpha = 0.05,
  minSideN = 20,
  bandwidth?: number | null
): Promise<{
  status: string;
  message?: string | null;
  candidates: Array<Record<string, unknown>>;
  tested_cutoffs?: number;
  alpha?: number;
  min_side_n?: number;
  parameters?: Record<string, unknown>;
}> {
  const form = new FormData();
  form.append("file", file);
  form.append("y", y);
  form.append("columns", columns.join(","));
  form.append("alpha", String(alpha));
  form.append("min_side_n", String(minSideN));
  if (bandwidth != null && Number.isFinite(bandwidth)) form.append("bandwidth", String(bandwidth));
  return requestJson("/rdd/scan", { method: "POST", body: form });
}

export async function identifyIvSkill(payload: {
  research_question: string;
  candidate_variables?: string[];
  context?: string;
}): Promise<{ status: string; markdown: string; card: Record<string, unknown> }> {
  return requestJson("/skills/iv-identify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
}

export async function runModel(file: File, payload: ModelRequest, modelType: string): Promise<RunModelResponse> {
  const form = new FormData();
  form.append("file", file);
  form.append("model_type", modelType);
  form.append("dependent_variable", payload.dependent_variable ?? "");
  form.append("independent_variables", payload.independent_variables.join(","));

  for (const key of ["entity_column", "time_column", "treatment_column", "running_variable", "instrument_variable"] as const) {
    const value = payload[key];
    if (value) {
      form.append(key, value);
    }
  }

  for (const key of ["policy_period", "cutoff", "bandwidth", "quantile"] as const) {
    const value = payload[key];
    if (value !== null && value !== undefined && Number.isFinite(value)) {
      form.append(key, String(value));
    }
  }
  if (payload.selection_column) {
    form.append("selection_column", payload.selection_column);
  }
  if (payload.spatial_weights) {
    form.append("spatial_weights_json", JSON.stringify(payload.spatial_weights));
  }
  if (payload.doubleml_learner) {
    form.append("doubleml_learner", payload.doubleml_learner);
  }
  if (payload.doubleml_n_folds != null && Number.isFinite(payload.doubleml_n_folds)) {
    form.append("doubleml_n_folds", String(payload.doubleml_n_folds));
  }

  return requestJson("/run-model", { method: "POST", body: form });
}

export async function getBatch(batchId: string, datasetId?: string | null): Promise<Record<string, unknown>> {
  const query = datasetId ? `?dataset_id=${encodeURIComponent(datasetId)}` : "";
  return requestJson(`/batches/${encodeURIComponent(batchId)}${query}`);
}

export async function compareBatch(batchId: string, datasetId?: string | null, specIds?: string[]): Promise<Record<string, unknown>> {
  const query = datasetId ? `?dataset_id=${encodeURIComponent(datasetId)}` : "";
  return requestJson(`/batches/${encodeURIComponent(batchId)}/compare${query}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ spec_ids: specIds ?? [] })
  });
}

export async function exportBatch(batchId: string, datasetId?: string | null): Promise<Record<string, unknown>> {
  const params = new URLSearchParams({ format: "json" });
  if (datasetId) params.set("dataset_id", datasetId);
  return requestJson(`/batches/${encodeURIComponent(batchId)}/export?${params.toString()}`);
}

export async function rerunCheckpoint(payload: {
  checkpoint_id: string;
  file: File;
  intent: "confirmatory" | "exploratory";
  specs: Array<Record<string, unknown>>;
}): Promise<Record<string, unknown>> {
  const form = new FormData();
  form.append("file", payload.file);
  form.append("intent", payload.intent);
  form.append("specs_json", JSON.stringify(payload.specs));
  return requestJson(`/checkpoints/${encodeURIComponent(payload.checkpoint_id)}/rerun`, {
    method: "POST",
    body: form
  });
}

export async function chat(message: string, history: ChatMessage[], context: ChatContext, llmConfig?: LLMConfig | null): Promise<ChatResponse> {
  return requestJson("/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message, history, context, llm_config: llmConfig ?? null })
  });
}

export async function generateReport(
  researchQuestion: string,
  modelType: string,
  modelResults: RunModelResponse["results"] | null,
  inferenceNotes?: string,
  llmConfig?: LLMConfig | null,
  extras?: { diagnostics?: Record<string, unknown> | null; warnings?: string[] }
): Promise<ReportResponse> {
  return requestJson("/generate-report", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      research_question: researchQuestion,
      model_type: modelType,
      model_results: modelResults,
      inference_notes: inferenceNotes || null,
      diagnostics: extras?.diagnostics ?? null,
      warnings: extras?.warnings ?? [],
      llm_config: llmConfig ?? null
    })
  });
}

export async function exportReportDocx(payload: {
  research_question: string;
  model_type: string;
  model_results?: RunModelResponse["results"] | null;
  inference_notes?: string | null;
  diagnostics?: Record<string, unknown> | null;
  warnings?: string[];
}): Promise<{ filename: string; content_base64: string; markdown?: string }> {
  return requestJson("/export-report-docx", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
}

// ---------------------------------------------------------------------------
// 变量字典
// ---------------------------------------------------------------------------

export async function inferVariableDict(payload: VariableDictInferRequest): Promise<VariableDictInferResponse> {
  return requestJson("/variable-dict/infer", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
}

export async function previewVariableDictPatch(
  message: string,
  dictionary: VariableDictionary,
  llmConfig?: LLMConfig | null
): Promise<VariableDictPatchPreviewResponse> {
  return requestJson("/variable-dict/patch-preview", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message, dictionary, llm_config: llmConfig ?? null })
  });
}

export async function confirmVariableDict(
  payload: VariableDictConfirmRequest
): Promise<VariableDictConfirmResponse> {
  return requestJson("/variable-dict/confirm", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
}

export async function getVariableDict(datasetId: string, datasetHash?: string): Promise<VariableDictionary | null> {
  const query = new URLSearchParams({ dataset_id: datasetId });
  if (datasetHash) query.set("dataset_hash", datasetHash);
  const response = await fetch(`${BASE_URL}/variable-dict?${query.toString()}`, withToken());
  if (response.status === 404) return null;
  if (!response.ok) {
    throw new Error("读取变量字典失败。");
  }
  return (await response.json()) as VariableDictionary;
}

export type { VariableDictPatchItem };

// ---------------------------------------------------------------------------
// 关系图统计（数字由 Python 计算）
// ---------------------------------------------------------------------------

export async function fetchScatter(file: File, xColumn: string, yColumn: string): Promise<ScatterResponse> {
  const form = new FormData();
  form.append("file", file);
  form.append("x_column", xColumn);
  form.append("y_column", yColumn);
  return requestJson("/relationship/scatter", { method: "POST", body: form });
}

export async function fetchCorrHeatmap(file: File, columns: string[]): Promise<CorrHeatmapResponse> {
  const form = new FormData();
  form.append("file", file);
  form.append("columns", columns.join(","));
  return requestJson("/relationship/corr-heatmap", { method: "POST", body: form });
}

export async function fetchHistogram(file: File, column: string, bins = 12): Promise<HistogramResponse> {
  const form = new FormData();
  form.append("file", file);
  form.append("column", column);
  form.append("bins", String(bins));
  return requestJson("/relationship/histogram", { method: "POST", body: form });
}

export async function fetchBoxplot(file: File, columns: string[]): Promise<BoxplotResponse> {
  const form = new FormData();
  form.append("file", file);
  form.append("columns", columns.join(","));
  return requestJson("/relationship/boxplot", { method: "POST", body: form });
}

export async function fetchCategoryBar(
  file: File,
  column: string,
  topN = 10,
  valueColumn?: string | null
): Promise<CategoryBarResponse> {
  const form = new FormData();
  form.append("file", file);
  form.append("column", column);
  form.append("top_n", String(topN));
  if (valueColumn?.trim()) form.append("value_column", valueColumn.trim());
  return requestJson("/relationship/category-bar", { method: "POST", body: form });
}

export async function clearProjectHistory(datasetId: string): Promise<{ dataset_id: string; removed: Record<string, number> }> {
  return requestJson(`/projects/${encodeURIComponent(datasetId)}/history`, { method: "DELETE" });
}

export async function explainModel(payload: ExplainModelRequest): Promise<ModelExplanation> {
  return requestJson("/explain/model", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
}

// ---------------------------------------------------------------------------
// 模型运行版本
// ---------------------------------------------------------------------------

export async function createModelRun(payload: ModelRunCreateRequest): Promise<ModelRunRecord> {
  return requestJson("/model-runs", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
}

export async function listModelRuns(datasetId: string): Promise<ModelRunRecord[]> {
  const query = new URLSearchParams({ dataset_id: datasetId });
  const body = await requestJson<ModelRunListResponse>(`/model-runs?${query.toString()}`);
  return body.runs;
}

export async function updateModelRunExplanation(
  datasetId: string,
  versionId: string,
  explanation: ModelExplanation
): Promise<ModelRunRecord> {
  const query = new URLSearchParams({ dataset_id: datasetId });
  return requestJson(`/model-runs/${versionId}/explanation?${query.toString()}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(explanation)
  });
}

export async function compareModelRuns(
  datasetId: string,
  leftId: string,
  rightId: string
): Promise<ModelRunCompareResponse> {
  return requestJson("/model-runs/compare", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ dataset_id: datasetId, left_id: leftId, right_id: rightId })
  });
}
