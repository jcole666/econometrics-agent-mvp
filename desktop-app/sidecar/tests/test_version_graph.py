from __future__ import annotations

from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from sidecar.api import app
from sidecar.services import project_store
from sidecar.services.checkpoint_batch import build_version_graph, create_checkpoint, list_checkpoints

client = TestClient(app)
DATASET_ID = "version_graph_panel"


@pytest.fixture(autouse=True)
def isolated_store(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    monkeypatch.setenv(project_store.DATA_DIR_ENV, str(tmp_path))
    return tmp_path


def _run_payload(
    *,
    parent_id: str | None = None,
    checkpoint_id: str | None = None,
    batch_id: str | None = None,
    model: str = "OLS",
) -> dict:
    return {
        "parent_id": parent_id,
        "research_question": "数字经济发展是否会提升城市创新水平？",
        "dataset_id": DATASET_ID,
        "dataset_hash": "hash-graph",
        "variable_dictionary_snapshot": None,
        "model": model,
        "config": {
            "dependent_variable": "创新指数",
            "independent_variables": ["数字经济发展指数"],
            "entity_column": "城市",
            "time_column": "年份",
        },
        "result": {
            "model_type": model,
            "success": True,
            "results": {
                "sample_size": 126,
                "r_squared": 0.5,
                "r_squared_adjusted": 0.48,
                "f_statistic": 10.0,
                "f_pvalue": 0.01,
                "log_likelihood": None,
                "coefficients": [
                    {
                        "variable": "数字经济发展指数",
                        "coefficient": 0.4,
                        "std_error": 0.1,
                        "t_statistic": 4.0,
                        "p_value": 0.001,
                        "ci_lower": None,
                        "ci_upper": None,
                    }
                ],
            },
            "warnings": [],
            "execution_status": "executed",
        },
        "diagnostics": {},
        "ai_explanation": None,
        "checkpoint_id": checkpoint_id,
        "batch_id": batch_id,
        "spec_id": None,
    }


def test_list_checkpoints_and_version_graph_real_edges() -> None:
    created = client.post(
        "/checkpoints",
        json={
            "project_id": DATASET_ID,
            "dataset_id": DATASET_ID,
            "dataset_hash": "hash-graph",
            "research_question": "数字经济发展是否会提升城市创新水平？",
        },
    )
    assert created.status_code == 200, created.text
    checkpoint_id = created.json()["checkpoint_id"]

    listed = client.get("/checkpoints", params={"dataset_id": DATASET_ID})
    assert listed.status_code == 200
    assert [item["checkpoint_id"] for item in listed.json()["checkpoints"]] == [checkpoint_id]

    sibling_a = client.post(
        "/model-runs",
        json=_run_payload(checkpoint_id=checkpoint_id, batch_id="b001", model="OLS"),
    )
    sibling_b = client.post(
        "/model-runs",
        json=_run_payload(checkpoint_id=checkpoint_id, batch_id="b001", model="Panel Fixed Effects"),
    )
    assert sibling_a.status_code == 200 and sibling_b.status_code == 200
    v1 = sibling_a.json()["version_id"]
    v2 = sibling_b.json()["version_id"]

    child = client.post(
        "/model-runs",
        json=_run_payload(parent_id=v1, checkpoint_id=checkpoint_id, model="IV-2SLS"),
    )
    assert child.status_code == 200
    v3 = child.json()["version_id"]

    graph = client.get("/version-graph", params={"dataset_id": DATASET_ID})
    assert graph.status_code == 200, graph.text
    body = graph.json()
    edge_set = {(edge["from"], edge["to"], edge["type"]) for edge in body["edges"]}

    assert (f"checkpoint:{checkpoint_id}", f"run:{v1}", "from_checkpoint") in edge_set
    assert (f"checkpoint:{checkpoint_id}", f"run:{v2}", "from_checkpoint") in edge_set
    assert (f"run:{v1}", f"run:{v3}", "fork") in edge_set
    # 禁止按时间假父子：v2 与 v3 无边
    assert not any(edge[0] == f"run:{v2}" and edge[1] == f"run:{v3}" for edge in edge_set)
    assert not any(edge[0] == f"run:{v3}" and edge[1] == f"run:{v2}" for edge in edge_set)

    built = build_version_graph(DATASET_ID)
    assert len(built["checkpoints"]) == 1
    assert len(built["runs"]) == 3
    assert list_checkpoints(DATASET_ID)[0].checkpoint_id == checkpoint_id


def test_create_checkpoint_helper_lists() -> None:
    record = create_checkpoint(
        project_id=DATASET_ID,
        dataset_id=DATASET_ID,
        dataset_hash="h1",
        research_question="q",
    )
    items = list_checkpoints(DATASET_ID)
    assert items[0].checkpoint_id == record.checkpoint_id
