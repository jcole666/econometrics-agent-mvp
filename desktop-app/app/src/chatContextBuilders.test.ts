import { describe, expect, it } from "vitest";

import { buildChatContext, buildProjectMemory, splitList } from "./chatContextBuilders";

describe("chatContextBuilders", () => {
  it("splits Chinese separators", () => {
    expect(splitList("a，b、c;d")).toEqual(["a", "b", "c", "d"]);
  });

  it("builds project memory with head and recent runs", () => {
    const memory = buildProjectMemory({
      dictionary: {
        dataset_id: "d",
        dataset_hash: "h",
        entries: {
          y: {
            column: "y",
            label: "Y",
            description: null,
            type: "numeric",
            unit: null,
            value_labels: {},
            confidence: 1,
            confirmed: true,
            source: "user",
            updated_at: "2026-12-02T10:00:00+08:00"
          }
        },
        version: 1
      },
      runs: [
        {
          version_id: "v001",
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
            results: {
              sample_size: 10,
              r_squared: 0.2,
              r_squared_adjusted: null,
              f_statistic: null,
              f_pvalue: null,
              log_likelihood: null,
              coefficients: [
                {
                  variable: "x",
                  coefficient: 1,
                  std_error: 0.1,
                  t_statistic: 10,
                  p_value: 0.01,
                  ci_lower: null,
                  ci_upper: null
                }
              ]
            },
            warnings: []
          },
          diagnostics: {},
          ai_explanation: null
        }
      ],
      activeVersionId: "v001",
      activeCheckpointId: "cp001",
      activeBatchId: null,
      runResult: null
    });
    expect(memory.head_version_id).toBe("v001");
    expect(memory.freeze_checkpoint_id).toBe("cp001");
    expect((memory.dictionary as { confirmed: number }).confirmed).toBe(1);
  });

  it("includes matched cases and memory in chat context", () => {
    const ctx = buildChatContext({
      columns: ["y", "x"],
      profile: null,
      path: null,
      recommendation: null,
      modelType: "OLS",
      runResult: null,
      dependentVariable: "y",
      independentVariables: "x",
      entityColumn: "",
      timeColumn: "",
      matchedCases: [{ case_id: "c1", similarity: 0.9 }],
      researchQuestion: "q",
      projectMemory: { head_version_id: "v001" },
      missingChecks: ["VIF"]
    });
    expect(ctx.matched_cases?.[0].case_id).toBe("c1");
    expect(ctx.project_memory?.head_version_id).toBe("v001");
    expect(ctx.missing_checks).toEqual(["VIF"]);
  });
});
