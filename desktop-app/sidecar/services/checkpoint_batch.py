"""跑前检查点 + 批并行估计。"""

from __future__ import annotations

import json
import os
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from typing import Any

import pandas as pd

from sidecar.schemas import (
    BatchRecord,
    BatchSpec,
    CheckpointRecord,
    ModelRunConfig,
    ModelRunRecord,
    RunModelResponse,
    VariableDictionary,
)
from sidecar.services import project_store
from sidecar.services.model_runner import run_model

_CP_ID = __import__("re").compile(r"^cp(\d{3,})$")
_B_ID = __import__("re").compile(r"^b(\d{3,})$")


def checkpoints_dir(dataset_id: str):
    return project_store.project_dir(dataset_id) / "checkpoints"


def batches_dir(dataset_id: str):
    return project_store.project_dir(dataset_id) / "batches"


def create_checkpoint(
    *,
    project_id: str,
    dataset_id: str,
    dataset_hash: str = "",
    dictionary_version: int = 1,
    dictionary_snapshot: VariableDictionary | None = None,
    research_question: str = "",
    model_defaults: dict[str, Any] | None = None,
) -> CheckpointRecord:
    dataset_id = project_store.safe_dataset_id(dataset_id)
    checkpoint_id = _next_id(checkpoints_dir(dataset_id), "cp", _CP_ID)
    snap = dictionary_snapshot
    if snap is None:
        snap = project_store.read_variable_dictionary(dataset_id, dataset_hash or None)
    record = CheckpointRecord(
        checkpoint_id=checkpoint_id,
        project_id=project_id or dataset_id,
        dataset_id=dataset_id,
        dataset_hash=dataset_hash or (snap.dataset_hash if snap else ""),
        dictionary_version=dictionary_version if dictionary_version else (snap.version if snap else 1),
        dictionary_snapshot=snap,
        research_question=research_question,
        model_defaults=model_defaults or {},
        readonly=True,
    )
    _atomic_write(checkpoints_dir(dataset_id) / f"{checkpoint_id}.json", record.model_dump(mode="json"))
    return record


def get_checkpoint(dataset_id: str, checkpoint_id: str) -> CheckpointRecord | None:
    raw = _read(checkpoints_dir(dataset_id) / f"{checkpoint_id}.json")
    if not isinstance(raw, dict):
        return None
    return CheckpointRecord.model_validate(raw)


def list_checkpoints(dataset_id: str) -> list[CheckpointRecord]:
    dataset_id = project_store.safe_dataset_id(dataset_id)
    folder = checkpoints_dir(dataset_id)
    if not folder.exists():
        return []
    items: list[CheckpointRecord] = []
    for path in sorted(folder.glob("cp*.json")):
        raw = _read(path)
        if not isinstance(raw, dict):
            continue
        try:
            items.append(CheckpointRecord.model_validate(raw))
        except Exception:
            continue
    items.sort(key=lambda item: item.created_at)
    return items


def build_version_graph(dataset_id: str) -> dict[str, Any]:
    """检查点 + 运行版本的真实 DAG（供前端 Git 风格图）。"""
    from sidecar.services.model_runs import list_runs

    dataset_id = project_store.safe_dataset_id(dataset_id)
    checkpoints = list_checkpoints(dataset_id)
    runs = list_runs(dataset_id)
    run_ids = {run.version_id for run in runs}
    cp_ids = {cp.checkpoint_id for cp in checkpoints}

    nodes: list[dict[str, Any]] = []
    for cp in checkpoints:
        nodes.append(
            {
                "id": f"checkpoint:{cp.checkpoint_id}",
                "kind": "checkpoint",
                "checkpoint_id": cp.checkpoint_id,
                "created_at": cp.created_at,
                "label": cp.checkpoint_id,
                "research_question": cp.research_question,
                "dataset_hash": cp.dataset_hash,
            }
        )
    for run in runs:
        nodes.append(
            {
                "id": f"run:{run.version_id}",
                "kind": "run",
                "version_id": run.version_id,
                "parent_id": run.parent_id,
                "checkpoint_id": run.checkpoint_id,
                "batch_id": run.batch_id,
                "created_at": run.created_at,
                "label": run.version_id,
                "model": run.model,
                "research_question": run.research_question,
            }
        )

    edges: list[dict[str, str]] = []
    for run in runs:
        child = f"run:{run.version_id}"
        if run.parent_id and run.parent_id in run_ids:
            edges.append({"from": f"run:{run.parent_id}", "to": child, "type": "fork"})
        elif run.checkpoint_id and run.checkpoint_id in cp_ids:
            edges.append({"from": f"checkpoint:{run.checkpoint_id}", "to": child, "type": "from_checkpoint"})
        # 孤立 run 作为根，无边

    return {
        "dataset_id": dataset_id,
        "checkpoints": [item.model_dump(mode="json") for item in checkpoints],
        "runs": [item.model_dump(mode="json") for item in runs],
        "nodes": nodes,
        "edges": edges,
    }


def submit_batch(
    *,
    checkpoint_id: str,
    intent: str,
    specs: list[dict[str, Any]],
    df: pd.DataFrame,
    max_workers: int = 3,
) -> BatchRecord:
    if intent not in {"confirmatory", "exploratory"}:
        raise ValueError("intent 必须是 confirmatory 或 exploratory")
    if not specs:
        raise ValueError("specs 不能为空")

    # resolve dataset via scanning checkpoints dirs is awkward; require checkpoint file lookup
    checkpoint, dataset_id = _find_checkpoint(checkpoint_id)
    if checkpoint is None or dataset_id is None:
        raise ValueError(f"检查点不存在：{checkpoint_id}")

    batch_id = _next_id(batches_dir(dataset_id), "b", _B_ID)
    batch_specs = [
        BatchSpec(
            spec_id=str(item.get("spec_id") or f"s{idx+1}"),
            model=str(item.get("model") or "OLS"),
            y=str(item.get("y") or ""),
            x=[str(v) for v in (item.get("x") or [])],
            controls=[str(v) for v in (item.get("controls") or [])],
            params=dict(item.get("params") or {}),
            status="queued",
        )
        for idx, item in enumerate(specs)
    ]
    record = BatchRecord(
        batch_id=batch_id,
        checkpoint_id=checkpoint_id,
        dataset_id=dataset_id,
        intent=intent,  # type: ignore[arg-type]
        spec_count=len(batch_specs),
        expected_false_positives=round(0.05 * len(batch_specs), 6),
        status="running",
        specs=batch_specs,
    )
    _atomic_write(batches_dir(dataset_id) / f"{batch_id}.json", record.model_dump(mode="json"))

    results: dict[str, dict[str, Any]] = {}
    workers = max(1, min(int(max_workers), len(batch_specs)))
    with ThreadPoolExecutor(max_workers=workers) as pool:
        futures = {
            pool.submit(_run_spec, df, checkpoint, spec, batch_id): spec.spec_id for spec in batch_specs
        }
        for fut in as_completed(futures):
            spec_id = futures[fut]
            try:
                results[spec_id] = fut.result()
            except Exception as exc:
                results[spec_id] = {
                    "status": "failed",
                    "error": str(exc),
                    "run_id": None,
                    "result": None,
                }

    updated_specs: list[BatchSpec] = []
    ok = fail = 0
    for spec in batch_specs:
        payload = results.get(spec.spec_id) or {"status": "failed", "error": "missing"}
        status = str(payload.get("status") or "failed")
        if status == "completed":
            ok += 1
        else:
            fail += 1
        updated_specs.append(
            spec.model_copy(
                update={
                    "status": status,  # type: ignore[arg-type]
                    "run_id": payload.get("run_id"),
                    "error": payload.get("error"),
                }
            )
        )

    final_status = "completed" if fail == 0 else ("failed" if ok == 0 else "partial")
    record = record.model_copy(update={"specs": updated_specs, "status": final_status})
    _atomic_write(batches_dir(dataset_id) / f"{batch_id}.json", record.model_dump(mode="json"))
    return record


def get_batch(dataset_id: str, batch_id: str) -> BatchRecord | None:
    raw = _read(batches_dir(dataset_id) / f"{batch_id}.json")
    if not isinstance(raw, dict):
        return None
    return BatchRecord.model_validate(raw)


def find_batch(batch_id: str) -> BatchRecord | None:
    root = project_store.data_root()
    if not root.exists():
        return None
    for folder in root.iterdir():
        path = folder / "batches" / f"{batch_id}.json"
        if path.exists():
            raw = _read(path)
            if isinstance(raw, dict):
                return BatchRecord.model_validate(raw)
    return None


def compare_batch(batch: BatchRecord, spec_ids: list[str] | None = None) -> dict[str, Any]:
    wanted = set(spec_ids) if spec_ids else {s.spec_id for s in batch.specs}
    rows = []
    for spec in batch.specs:
        if spec.spec_id not in wanted:
            continue
        run = (
            project_store.read_model_run(batch.dataset_id, spec.run_id)
            if spec.run_id
            else None
        )
        coef = None
        if run and run.result.results and run.result.results.coefficients:
            main = next(
                (
                    c
                    for c in run.result.results.coefficients
                    if c.variable.lower() not in {"const", "intercept", "截距"}
                ),
                run.result.results.coefficients[0],
            )
            coef = {
                "variable": main.variable,
                "coefficient": main.coefficient,
                "p_value": main.p_value,
            }
        rows.append(
            {
                "spec_id": spec.spec_id,
                "model": spec.model,
                "status": spec.status,
                "run_id": spec.run_id,
                "y": spec.y,
                "x": spec.x,
                "main_coefficient": coef,
                "error": spec.error,
            }
        )
    return {
        "batch_id": batch.batch_id,
        "intent": batch.intent,
        "expected_false_positives": batch.expected_false_positives,
        "rows": rows,
        "note": "整批对比仅汇总设定与核心系数，不等于模型优劣排序。",
    }


def export_batch(batch: BatchRecord) -> dict[str, Any]:
    return {
        "export_version": 1,
        "batch": batch.model_dump(mode="json"),
        "compare": compare_batch(batch),
    }


def _run_spec(
    df: pd.DataFrame,
    checkpoint: CheckpointRecord,
    spec: BatchSpec,
    batch_id: str | None = None,
) -> dict[str, Any]:
    params = dict(spec.params or {})
    x = list(spec.x) + list(spec.controls)
    response: RunModelResponse = run_model(
        df=df,
        model_type=spec.model,
        dependent_variable=spec.y,
        independent_variables=x,
        entity_column=params.get("entity") or params.get("entity_column"),
        time_column=params.get("time") or params.get("time_column"),
        treatment_column=params.get("treatment") or params.get("treatment_column"),
        running_variable=params.get("running") or params.get("running_variable"),
        instrument_variable=params.get("instrument") or params.get("instrument_variable"),
        policy_period=_as_float(params.get("policy_period")),
        cutoff=_as_float(params.get("cutoff")),
        bandwidth=_as_float(params.get("bandwidth") or checkpoint.model_defaults.get("rdd_bandwidth")),
        spatial_weights=params.get("spatial_weights") or checkpoint.model_defaults.get("spatial_weights"),
        doubleml_learner=params.get("learner")
        or params.get("doubleml_learner")
        or checkpoint.model_defaults.get("doubleml_learner"),
        doubleml_n_folds=_as_int(
            params.get("n_folds")
            or params.get("doubleml_n_folds")
            or checkpoint.model_defaults.get("doubleml_n_folds")
            or checkpoint.model_defaults.get("n_folds")
        ),
        selection_column=params.get("selection")
        or params.get("selection_column"),
        quantile=_as_float(params.get("quantile")),
    )
    if not response.success:
        return {"status": "failed", "error": response.error or response.execution_status, "run_id": None}

    run = ModelRunRecord(
        version_id="v000",
        parent_id=None,
        research_question=checkpoint.research_question,
        dataset_id=checkpoint.dataset_id,
        dataset_hash=checkpoint.dataset_hash,
        variable_dictionary_snapshot=checkpoint.dictionary_snapshot,
        model=spec.model,
        config=ModelRunConfig(
            dependent_variable=spec.y,
            independent_variables=list(spec.x),
            entity_column=params.get("entity") or params.get("entity_column"),
            time_column=params.get("time") or params.get("time_column"),
            treatment_column=params.get("treatment") or params.get("treatment_column"),
            running_variable=params.get("running") or params.get("running_variable"),
            instrument_variable=params.get("instrument") or params.get("instrument_variable"),
        ),
        result=response,
        diagnostics={"batch_spec_id": spec.spec_id, "intent": "batch"},
        checkpoint_id=checkpoint.checkpoint_id,
        batch_id=batch_id,
        spec_id=spec.spec_id,
    )
    saved = project_store.create_model_run(run)
    return {"status": "completed", "run_id": saved.version_id, "error": None, "result": response.model_dump(mode="json")}


def _find_checkpoint(checkpoint_id: str) -> tuple[CheckpointRecord | None, str | None]:
    root = project_store.data_root()
    if not root.exists():
        return None, None
    for folder in root.iterdir():
        path = folder / "checkpoints" / f"{checkpoint_id}.json"
        if path.exists():
            raw = _read(path)
            if isinstance(raw, dict):
                return CheckpointRecord.model_validate(raw), folder.name
    return None, None


def _next_id(folder, prefix: str, pattern) -> str:
    folder.mkdir(parents=True, exist_ok=True)
    last = 0
    for path in folder.glob(f"{prefix}*.json"):
        match = pattern.match(path.stem)
        if match:
            last = max(last, int(match.group(1)))
    return f"{prefix}{last + 1:03d}"


def _atomic_write(path, payload) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(f".{path.name}.{os.getpid()}.{time.time_ns()}.tmp")
    text = json.dumps(payload, ensure_ascii=False, indent=2)
    try:
        with open(tmp, "w", encoding="utf-8", newline="\n") as handle:
            handle.write(text)
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(tmp, path)
    finally:
        if tmp.exists():
            try:
                tmp.unlink()
            except OSError:
                pass


def _read(path):
    if not path.exists():
        return None
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        return None


def _as_float(value) -> float | None:
    if value is None or value == "":
        return None
    try:
        return float(value)
    except Exception:
        return None


def _as_int(value) -> int | None:
    if value is None or value == "":
        return None
    try:
        return int(value)
    except Exception:
        return None
