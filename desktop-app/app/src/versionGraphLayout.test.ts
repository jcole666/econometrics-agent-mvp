import { describe, expect, it } from "vitest";

import { buildRealEdges, layoutVersionGraph } from "./versionGraphLayout";
import type { CheckpointRecord, ModelRunRecord } from "./types";

function run(partial: Partial<ModelRunRecord> & Pick<ModelRunRecord, "version_id">): ModelRunRecord {
  return {
    parent_id: null,
    created_at: "2026-12-02T10:00:00+08:00",
    research_question: "q",
    dataset_id: "d",
    dataset_hash: "h",
    variable_dictionary_snapshot: null,
    model: "OLS",
    config: { dependent_variable: "y", independent_variables: ["x"] },
    result: {
      model_type: "OLS",
      success: true,
      results: { sample_size: 10, r_squared: 0.1, r_squared_adjusted: null, f_statistic: null, f_pvalue: null, log_likelihood: null, coefficients: [] },
      warnings: []
    },
    diagnostics: {},
    ai_explanation: null,
    ...partial
  };
}

describe("versionGraphLayout", () => {
  it("uses real parent/checkpoint edges instead of time-layer fakes", () => {
    const checkpoints: CheckpointRecord[] = [
      {
        checkpoint_id: "cp001",
        project_id: "d",
        dataset_id: "d",
        dataset_hash: "h",
        dictionary_version: 1,
        research_question: "q",
        created_at: "2026-12-02T09:00:00+08:00"
      }
    ];
    const runs = [
      run({ version_id: "v001", checkpoint_id: "cp001", batch_id: "b001", created_at: "2026-12-02T10:01:00+08:00" }),
      run({ version_id: "v002", checkpoint_id: "cp001", batch_id: "b001", created_at: "2026-12-02T10:02:00+08:00" }),
      run({
        version_id: "v003",
        parent_id: "v001",
        checkpoint_id: "cp001",
        created_at: "2026-12-02T10:03:00+08:00"
      })
    ];
    const edges = buildRealEdges(runs, checkpoints);
    const keys = new Set(edges.map((edge) => `${edge.from}->${edge.to}:${edge.type}`));
    expect(keys.has("checkpoint:cp001->run:v001:from_checkpoint")).toBe(true);
    expect(keys.has("checkpoint:cp001->run:v002:from_checkpoint")).toBe(true);
    expect(keys.has("run:v001->run:v003:fork")).toBe(true);
    expect(keys.has("run:v002->run:v003:fork")).toBe(false);

    const layout = layoutVersionGraph(runs, checkpoints, "v003");
    expect(layout.edges).toHaveLength(3);
    expect(layout.nodes.some((node) => node.kind === "checkpoint")).toBe(true);
  });
});
