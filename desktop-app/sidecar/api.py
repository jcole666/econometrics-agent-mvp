from __future__ import annotations

import os
from pathlib import Path
import sys

import pandas as pd
from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse

import base64
import io

from sidecar.schemas import (
    BatchCompareRequest,
    BatchCreateRequest,
    BatchRecord,
    ChatRequest,
    ChatResponse,
    CheckpointCreateRequest,
    CheckpointRecord,
    CaseDetailResponse,
    CaseMatchRequest,
    CaseMatchResponse,
    InferVariablesRequest,
    InferVariablesResponse,
    IvIdentifyRequest,
    ModelRecommendation,
    ModelRequest,
    ReportRequest,
    ReportResponse,
    RddScanRequest,
    RunModelResponse,
    ScatterResponse,
    CorrHeatmapResponse,
    HistogramResponse,
    BoxplotResponse,
    CategoryBarResponse,
    ExplainModelRequest,
    ModelExplanation,
    ModelRunCompareRequest,
    ModelRunCompareResponse,
    ModelRunCreateRequest,
    ModelRunListResponse,
    ModelRunRecord,
    VariableDictConfirmRequest,
    VariableDictConfirmResponse,
    VariableDictInferRequest,
    VariableDictInferResponse,
    VariableDictPatchPreviewRequest,
    VariableDictPatchPreviewResponse,
    VariableDictionary,
)
from sidecar.services.chat_service import chat_with_agent
from sidecar.services.checkpoint_batch import (
    build_version_graph,
    compare_batch,
    create_checkpoint,
    export_batch,
    find_batch,
    get_batch,
    get_checkpoint,
    list_checkpoints,
    submit_batch,
)
from sidecar.services.code_generator import generate_code
from sidecar.services.data_io import read_upload_dataframe
from sidecar.services.data_profile import profile_dataframe
from sidecar.services.did_skill import run_did_identification
from sidecar.services.iv_skill import run_iv_identification
from sidecar.services.rdd_skill import run_rdd_identification
from sidecar.services.maas_client import MaasUnavailable, get_maas_recommendation, get_maas_status, llm_provider_name
from sidecar.services.model_catalog import catalog_payload
from sidecar.services.model_explainer import explain_model
from sidecar.services.case_match_rag import get_case, match_cases, merge_apply_with_infer
from sidecar.services.model_guide_rag import retrieve_model_guide
from sidecar.services.model_runner import run_model
from sidecar.services.rdd_scan import scan_rdd_candidates
from sidecar.services.model_runs import (
    attach_explanation,
    compare_runs,
    create_run,
    get_run,
    list_runs,
)
from sidecar.services.model_selector import select_model
from sidecar.services.relationship_stats import (
    boxplot_stats,
    category_bar_stats,
    corr_heatmap,
    histogram_stats,
    scatter_stats,
)
from sidecar.services.report_generator import generate_markdown_report
from sidecar.services.variable_dictionary import (
    confirm_patches,
    get_dictionary,
    infer_dictionary,
    preview_patch,
)
from sidecar.services.variable_inferrer import infer_variables

def app_root() -> Path:
    if getattr(sys, "frozen", False):
        return Path(getattr(sys, "_MEIPASS", Path(sys.executable).parent))
    return Path(__file__).resolve().parents[1]


PROJECT_ROOT = app_root()
SAMPLE_DATA_PATH = PROJECT_ROOT / "examples" / "sample_city_panel.csv"

app = FastAPI(
    title="计量建模 Agent 工作台后端",
    description="本地 API：数据画像、变量识别、模型推荐、模型运行、问答和报告生成。",
    version="0.10.6",
    docs_url="/api-docs",
    redoc_url=None,
)

# 打包版通过 file:// 加载页面，浏览器发送的 Origin 是字符串 "null"；
# 开发版走 Vite（5173）。两套来源都要放行，否则发布版所有请求都会被 CORS 拦掉。
# 本服务不依赖 Cookie，因此关闭 allow_credentials，并只放行实际用到的方法与请求头。
ALLOWED_ORIGINS = ["null", "http://127.0.0.1:5173", "http://localhost:5173"]
ALLOWED_METHODS = ["GET", "POST", "OPTIONS"]
ALLOWED_HEADERS = ["Content-Type", "X-Xiaoji-Token"]

# 本机令牌：Electron 启动 sidecar 时写入环境变量，前端通过 preload 取值后带在请求头里。
# 未设置环境变量时整段跳过（源码调试、pytest 都不受影响）。
# 顺序很重要：本中间件先注册，CORS 后注册 → CORS 在外层，预检与 401 响应都能正常带上
# CORS 头；同时这里仍显式放行 OPTIONS，避免将来调整顺序时又把预检打成 401。
LOCAL_TOKEN_ENV = "XIAOJI_LOCAL_TOKEN"
LOCAL_TOKEN_HEADER = "x-xiaoji-token"
PUBLIC_PATHS = {"/health"}


@app.middleware("http")
async def require_local_token(request: Request, call_next):
    expected = os.getenv(LOCAL_TOKEN_ENV, "").strip()
    if not expected or request.method == "OPTIONS" or request.url.path in PUBLIC_PATHS:
        return await call_next(request)
    if request.headers.get(LOCAL_TOKEN_HEADER) == expected:
        return await call_next(request)
    return JSONResponse(
        status_code=401,
        content={"detail": "缺少或错误的本机访问令牌，请通过桌面应用调用本地服务。"},
    )


app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=False,
    allow_methods=ALLOWED_METHODS,
    allow_headers=ALLOWED_HEADERS,
)


@app.get("/health")
def health_check() -> dict:
    return {"status": "ok", "maas": get_maas_status()}


@app.post("/profile-data")
async def profile_data(file: UploadFile = File(...)) -> dict:
    try:
        df = await read_upload_dataframe(file)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return profile_dataframe(df)


@app.get("/sample-profile")
def sample_profile() -> dict:
    df = pd.read_csv(SAMPLE_DATA_PATH, encoding="utf-8-sig")
    return profile_dataframe(df)


@app.get("/sample-data")
def sample_data() -> FileResponse:
    return FileResponse(SAMPLE_DATA_PATH, media_type="text/csv", filename="sample_city_panel.csv")


@app.post("/infer-variables", response_model=InferVariablesResponse)
def infer_variables_endpoint(request: InferVariablesRequest) -> InferVariablesResponse:
    result = infer_variables(request)
    if request.merge_case_match:
        column_names = [column.name for column in request.columns]
        matched = match_cases(
            request.research_question,
            column_names,
            model_id=request.model_id,
            structure_hints=request.structure_hints,
        )
        payload = matched.get("apply_payload")
        if isinstance(payload, dict):
            result = merge_apply_with_infer(payload, result)
    return result


@app.post("/cases/match", response_model=CaseMatchResponse)
def cases_match_endpoint(request: CaseMatchRequest) -> CaseMatchResponse:
    raw = match_cases(
        request.research_question,
        request.columns,
        model_id=request.model_id,
        structure_hints=request.structure_hints,
        top_k=request.top_k,
        case_id=request.case_id,
    )
    return CaseMatchResponse(**raw)


@app.get("/cases/{case_id}", response_model=CaseDetailResponse)
def cases_get_endpoint(case_id: str) -> CaseDetailResponse:
    card = get_case(case_id)
    if card is None:
        return CaseDetailResponse(status="not_found", case=None, message="未找到该案例卡片。")
    return CaseDetailResponse(status="ok", case=card, message=None)


@app.post("/variable-dict/infer", response_model=VariableDictInferResponse)
def variable_dict_infer(request: VariableDictInferRequest) -> VariableDictInferResponse:
    return infer_dictionary(request)


@app.post("/variable-dict/patch-preview", response_model=VariableDictPatchPreviewResponse)
def variable_dict_patch_preview(request: VariableDictPatchPreviewRequest) -> VariableDictPatchPreviewResponse:
    return preview_patch(request)


@app.post("/variable-dict/confirm", response_model=VariableDictConfirmResponse)
def variable_dict_confirm(request: VariableDictConfirmRequest) -> VariableDictConfirmResponse:
    try:
        dictionary = confirm_patches(
            dataset_id=request.dataset_id,
            dataset_hash=request.dataset_hash,
            patches=request.patches,
            dictionary=request.dictionary,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return VariableDictConfirmResponse(dictionary=dictionary)


@app.get("/variable-dict", response_model=VariableDictionary)
def variable_dict_get(dataset_id: str, dataset_hash: str | None = None) -> VariableDictionary:
    try:
        dictionary = get_dictionary(dataset_id, dataset_hash)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    if dictionary is None:
        raise HTTPException(status_code=404, detail="尚未为当前数据集保存变量字典。")
    return dictionary


@app.get("/models/catalog")
def models_catalog() -> dict:
    """返回可估计与规划中的计量模型目录。"""
    return catalog_payload()


@app.get("/models/guide/{model_id}")
def models_guide(model_id: str) -> dict:
    """选定模型后的本地资料检索（轻量 RAG），找不到不编造。"""
    return retrieve_model_guide(model_id)


@app.post("/checkpoints", response_model=CheckpointRecord)
def create_checkpoint_endpoint(request: CheckpointCreateRequest) -> CheckpointRecord:
    return create_checkpoint(
        project_id=request.project_id or request.dataset_id,
        dataset_id=request.dataset_id,
        dataset_hash=request.dataset_hash,
        dictionary_version=request.dictionary_version,
        dictionary_snapshot=request.dictionary_snapshot,
        research_question=request.research_question,
        model_defaults=request.model_defaults,
    )


@app.get("/checkpoints")
def list_checkpoints_endpoint(dataset_id: str) -> dict:
    items = list_checkpoints(dataset_id)
    return {"checkpoints": [item.model_dump(mode="json") for item in items]}


@app.get("/version-graph")
def version_graph_endpoint(dataset_id: str) -> dict:
    return build_version_graph(dataset_id)


@app.get("/checkpoints/{checkpoint_id}", response_model=CheckpointRecord)
def get_checkpoint_endpoint(checkpoint_id: str, dataset_id: str) -> CheckpointRecord:
    record = get_checkpoint(dataset_id, checkpoint_id)
    if record is None:
        raise HTTPException(status_code=404, detail="检查点不存在。")
    return record


@app.post("/batches", response_model=BatchRecord)
async def create_batch_endpoint(
    request: Request,
    file: UploadFile | None = File(None),
    checkpoint_id: str | None = Form(None),
    intent: str | None = Form(None),
    specs_json: str | None = Form(None),
) -> BatchRecord:
    content_type = (request.headers.get("content-type") or "").lower()
    df: pd.DataFrame | None = None
    if "application/json" in content_type:
        body = BatchCreateRequest.model_validate(await request.json())
        checkpoint_id = body.checkpoint_id
        intent = body.intent
        specs = body.specs
        if body.dataset_csv_base64:
            raw = base64.b64decode(body.dataset_csv_base64)
            df = pd.read_csv(io.BytesIO(raw))
    else:
        if not checkpoint_id or not intent or not specs_json:
            raise HTTPException(status_code=400, detail="batch 需要 checkpoint_id、intent、specs_json。")
        import json as _json

        specs = _json.loads(specs_json)
        if file is not None:
            df = await read_upload_dataframe(file)
    if df is None:
        raise HTTPException(status_code=400, detail="batch 需要上传数据文件或提供 dataset_csv_base64。")
    try:
        return submit_batch(checkpoint_id=checkpoint_id, intent=intent, specs=specs, df=df)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get("/batches/{batch_id}", response_model=BatchRecord)
def get_batch_endpoint(batch_id: str, dataset_id: str | None = None) -> BatchRecord:
    record = get_batch(dataset_id, batch_id) if dataset_id else find_batch(batch_id)
    if record is None:
        raise HTTPException(status_code=404, detail="批次不存在。")
    return record


@app.post("/batches/{batch_id}/compare")
def compare_batch_endpoint(batch_id: str, request: BatchCompareRequest, dataset_id: str | None = None) -> dict:
    batch = get_batch(dataset_id, batch_id) if dataset_id else find_batch(batch_id)
    if batch is None:
        raise HTTPException(status_code=404, detail="批次不存在。")
    return compare_batch(batch, request.spec_ids or None)


@app.post("/checkpoints/{checkpoint_id}/rerun", response_model=BatchRecord)
async def rerun_checkpoint_endpoint(
    checkpoint_id: str,
    file: UploadFile = File(...),
    intent: str = Form(...),
    specs_json: str = Form(...),
) -> BatchRecord:
    import json as _json

    df = await read_upload_dataframe(file)
    try:
        return submit_batch(checkpoint_id=checkpoint_id, intent=intent, specs=_json.loads(specs_json), df=df)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get("/batches/{batch_id}/export")
def export_batch_endpoint(batch_id: str, dataset_id: str | None = None, format: str = "json") -> dict:
    if format != "json":
        raise HTTPException(status_code=400, detail="本轮仅支持 format=json。")
    batch = get_batch(dataset_id, batch_id) if dataset_id else find_batch(batch_id)
    if batch is None:
        raise HTTPException(status_code=404, detail="批次不存在。")
    return export_batch(batch)


@app.post("/rdd/scan")
async def rdd_scan_endpoint(
    file: UploadFile = File(...),
    y: str = Form(""),
    columns: str = Form(""),
    alpha: float = Form(0.05),
    min_side_n: int = Form(20),
    bandwidth: float | None = Form(None),
) -> dict:
    try:
        df = await read_upload_dataframe(file)
        cols = [item.strip() for item in columns.split(",") if item.strip()] or None
        y_name = y.strip() or None
        return scan_rdd_candidates(df, y_column=y_name, columns=cols, alpha=alpha, min_side_n=min_side_n, bandwidth=bandwidth)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/skills/iv-identify")
def iv_identify_endpoint(request: IvIdentifyRequest) -> dict:
    return run_iv_identification(
        research_question=request.research_question,
        candidate_variables=request.candidate_variables,
        context=request.context,
    )


@app.post("/skills/did-identify")
def did_identify_endpoint(request: IvIdentifyRequest) -> dict:
    return run_did_identification(
        research_question=request.research_question,
        candidate_variables=request.candidate_variables,
        context=request.context,
    )


@app.post("/skills/rdd-identify")
def rdd_identify_endpoint(request: IvIdentifyRequest) -> dict:
    return run_rdd_identification(
        research_question=request.research_question,
        candidate_variables=request.candidate_variables,
        context=request.context,
    )


@app.post("/recommend-model", response_model=ModelRecommendation)
def recommend_model(request: ModelRequest) -> ModelRecommendation:
    from sidecar.services.case_match_rag import format_cases_for_llm, match_cases

    model, reason, checks = select_model(request)
    matched = match_cases(
        research_question=request.research_question,
        columns=list(request.columns or []),
        model_id=None,
        top_k=3,
        structure_hints={
            "panel_hint": bool(request.entity_column and request.time_column),
        },
    )
    top_cases = matched.get("matches") or []
    # 案例相似度只喂给 LLM，不写入用户可见的 reason 文案
    llm_reason = reason
    case_note = format_cases_for_llm(top_cases) if top_cases else ""
    if case_note:
        llm_reason = f"{reason}\n\n{case_note}"
    code = generate_code(model, request)

    try:
        maas_result = get_maas_recommendation(request, model, llm_reason, checks, code)
        return ModelRecommendation(
            model=maas_result.model,
            reason=maas_result.reason,
            required_checks=maas_result.required_checks,
            generated_code=maas_result.generated_code,
            provider=llm_provider_name(request.llm_config),
            maas_used=True,
            maas_note=maas_result.note,
        )
    except MaasUnavailable as exc:
        return ModelRecommendation(
            model=model,
            reason=reason,
            required_checks=checks,
            generated_code=code,
            provider="rules",
            maas_used=False,
            maas_error=str(exc),
        )


@app.post("/run-model", response_model=RunModelResponse)
async def run_model_endpoint(
    file: UploadFile = File(...),
    model_type: str = Form(...),
    dependent_variable: str = Form(...),
    independent_variables: str = Form(...),
    entity_column: str | None = Form(None),
    time_column: str | None = Form(None),
    treatment_column: str | None = Form(None),
    running_variable: str | None = Form(None),
    instrument_variable: str | None = Form(None),
    policy_period: float | None = Form(None),
    cutoff: float | None = Form(None),
    bandwidth: float | None = Form(None),
    selection_column: str | None = Form(None),
    quantile: float | None = Form(None),
    spatial_weights_json: str | None = Form(None),
    doubleml_learner: str | None = Form(None),
    doubleml_n_folds: int | None = Form(None),
) -> RunModelResponse:
    try:
        df = await read_upload_dataframe(file)
    except ValueError as exc:
        return RunModelResponse(model_type=model_type, success=False, error=str(exc))

    xs = [item.strip() for item in independent_variables.split(",") if item.strip()]
    spatial_weights = None
    if spatial_weights_json and spatial_weights_json.strip():
        import json as _json

        try:
            spatial_weights = _json.loads(spatial_weights_json)
        except Exception as exc:
            return RunModelResponse(
                model_type=model_type,
                success=False,
                execution_status="failed",
                error=f"spatial_weights_json 不是合法 JSON：{exc}",
            )
    return run_model(
        df=df,
        model_type=model_type,
        dependent_variable=dependent_variable,
        independent_variables=xs,
        entity_column=entity_column,
        time_column=time_column,
        treatment_column=treatment_column,
        running_variable=running_variable,
        instrument_variable=instrument_variable,
        policy_period=policy_period,
        cutoff=cutoff,
        bandwidth=bandwidth,
        selection_column=selection_column,
        quantile=quantile,
        spatial_weights=spatial_weights,
        doubleml_learner=doubleml_learner,
        doubleml_n_folds=doubleml_n_folds,
    )


@app.post("/relationship/scatter", response_model=ScatterResponse)
async def relationship_scatter(
    file: UploadFile = File(...),
    x_column: str = Form(...),
    y_column: str = Form(...),
) -> ScatterResponse:
    try:
        df = await read_upload_dataframe(file)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    try:
        return scatter_stats(df, x_column, y_column)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/relationship/corr-heatmap", response_model=CorrHeatmapResponse)
async def relationship_corr_heatmap(
    file: UploadFile = File(...),
    columns: str = Form(...),
) -> CorrHeatmapResponse:
    try:
        df = await read_upload_dataframe(file)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    selected = [item.strip() for item in columns.split(",") if item.strip()]
    try:
        return corr_heatmap(df, selected)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/relationship/histogram", response_model=HistogramResponse)
async def relationship_histogram(
    file: UploadFile = File(...),
    column: str = Form(...),
    bins: int = Form(12),
) -> HistogramResponse:
    try:
        df = await read_upload_dataframe(file)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    try:
        return histogram_stats(df, column, bins=bins)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/relationship/boxplot", response_model=BoxplotResponse)
async def relationship_boxplot(
    file: UploadFile = File(...),
    columns: str = Form(...),
) -> BoxplotResponse:
    try:
        df = await read_upload_dataframe(file)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    selected = [item.strip() for item in columns.split(",") if item.strip()]
    try:
        return boxplot_stats(df, selected)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/relationship/category-bar", response_model=CategoryBarResponse)
async def relationship_category_bar(
    file: UploadFile = File(...),
    column: str = Form(...),
    top_n: int = Form(10),
    value_column: str | None = Form(None),
) -> CategoryBarResponse:
    try:
        df = await read_upload_dataframe(file)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    try:
        return category_bar_stats(df, column, top_n=top_n, value_column=value_column)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/explain/model", response_model=ModelExplanation)
def explain_model_endpoint(request: ExplainModelRequest) -> ModelExplanation:
    return explain_model(request)


@app.post("/model-runs", response_model=ModelRunRecord)
def create_model_run_endpoint(request: ModelRunCreateRequest) -> ModelRunRecord:
    try:
        return create_run(request)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.delete("/projects/{dataset_id}/history")
def clear_project_history_endpoint(dataset_id: str) -> dict:
    """清空该数据集的运行/检查点/批次历史（示例重载前调用，避免版本图堆满旧节点）。"""
    from sidecar.services import project_store

    try:
        removed = project_store.clear_run_history(dataset_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return {"dataset_id": dataset_id, "removed": removed}


@app.get("/model-runs", response_model=ModelRunListResponse)
def list_model_runs_endpoint(dataset_id: str) -> ModelRunListResponse:
    try:
        return ModelRunListResponse(runs=list_runs(dataset_id))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/model-runs/compare", response_model=ModelRunCompareResponse)
def compare_model_runs_endpoint(request: ModelRunCompareRequest) -> ModelRunCompareResponse:
    try:
        return compare_runs(request.dataset_id, request.left_id, request.right_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.get("/model-runs/{version_id}", response_model=ModelRunRecord)
def get_model_run_endpoint(version_id: str, dataset_id: str) -> ModelRunRecord:
    try:
        record = get_run(dataset_id, version_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    if record is None:
        raise HTTPException(status_code=404, detail=f"版本 {version_id} 不存在。")
    return record


@app.post("/model-runs/{version_id}/explanation", response_model=ModelRunRecord)
def attach_model_explanation_endpoint(
    version_id: str,
    dataset_id: str,
    explanation: ModelExplanation,
) -> ModelRunRecord:
    try:
        record = attach_explanation(dataset_id, version_id, explanation)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    if record is None:
        raise HTTPException(status_code=404, detail=f"版本 {version_id} 不存在。")
    return record


@app.post("/chat", response_model=ChatResponse)
def chat(request: ChatRequest) -> ChatResponse:
    return chat_with_agent(request)


@app.post("/export-report-docx")
def export_report_docx(request: ReportRequest) -> dict:
    import base64

    from sidecar.services.docx_export import markdown_to_docx_bytes
    from sidecar.services.report_generator import generate_markdown_report

    # 若前端已有完整报告 markdown（放在 inference_notes 且以标题开头），直接导出；否则模板生成。
    notes = (request.inference_notes or "").strip()
    if notes.startswith("#"):
        markdown = notes
    else:
        markdown = generate_markdown_report(request).markdown
    payload = markdown_to_docx_bytes(markdown, title=request.research_question or "分析报告")
    safe_name = (request.research_question or "分析报告").strip()[:18] or "分析报告"
    return {
        "filename": f"{safe_name}.docx",
        "content_base64": base64.b64encode(payload).decode("ascii"),
        "markdown": markdown,
    }


@app.post("/generate-report", response_model=ReportResponse)
def generate_report(request: ReportRequest) -> ReportResponse:
    return generate_markdown_report(request)
