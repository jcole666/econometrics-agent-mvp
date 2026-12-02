import type {
  CaseMatchItem,
  ChatContext,
  DataProfile,
  ModelRecommendation,
  ModelRunRecord,
  RunModelResponse,
  VariableDictionary
} from "./types";

export type ResearchPathLike = {
  question: string;
  structure: string;
  model: string;
  nextSteps: string[];
  risks: string[];
} | null;

export function splitList(value: string): string[] {
  return value
    .split(/[,，、;；]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

export function buildDataSummary(profile: DataProfile | null): string | null {
  if (!profile?.diagnostics) return null;
  const diagnostics = profile.diagnostics;
  const parts = [
    `${profile.rows} 行`,
    `${profile.columns_count} 列`,
    `缺失率 ${((diagnostics.missing_rate ?? 0) * 100).toFixed(1)}%`,
    `重复行 ${diagnostics.duplicate_rows}`
  ];
  if (diagnostics.panel_hint) {
    const panel = diagnostics.panel_hint;
    parts.push(
      `${panel.entity_column} × ${panel.time_column}，${panel.is_balanced ? "平衡面板" : `缺 ${panel.missing_cells} 个观测格`}`
    );
  }
  return parts.join("；");
}

export function buildChatContext(args: {
  columns: string[];
  profile: DataProfile | null;
  path: ResearchPathLike;
  recommendation: ModelRecommendation | null;
  modelType: string;
  runResult: RunModelResponse | null;
  dependentVariable: string;
  independentVariables: string;
  entityColumn: string;
  timeColumn: string;
  matchedCases?: CaseMatchItem[] | null;
  researchQuestion?: string;
  projectMemory?: Record<string, unknown> | null;
  missingChecks?: string[];
}): ChatContext {
  return {
    data_columns: args.columns,
    data_summary: buildDataSummary(args.profile),
    variable_settings: {
      dependent_variable: args.dependentVariable.trim() || null,
      independent_variables: splitList(args.independentVariables),
      entity_column: args.entityColumn.trim() || null,
      time_column: args.timeColumn.trim() || null
    },
    relationship_hints: args.profile?.diagnostics?.relationship_hints?.slice(0, 5) ?? [],
    research_path: args.path
      ? {
          question: args.path.question,
          structure: args.path.structure,
          model: args.path.model,
          next_steps: args.path.nextSteps,
          risks: args.path.risks
        }
      : null,
    recommended_model: args.recommendation?.model ?? args.modelType,
    generated_code: args.recommendation?.generated_code ?? null,
    model_results: args.runResult?.results ?? null,
    matched_cases: args.matchedCases?.slice(0, 3) ?? [],
    research_question: args.researchQuestion?.trim() || args.path?.question || null,
    project_memory: args.projectMemory ?? null,
    missing_checks: args.missingChecks ?? []
  };
}

export function buildProjectMemory(args: {
  dictionary: VariableDictionary | null;
  runs: ModelRunRecord[];
  activeVersionId: string | null;
  activeCheckpointId: string | null;
  activeBatchId: string | null;
  runResult: RunModelResponse | null;
}): Record<string, unknown> {
  const entries = Object.values(args.dictionary?.entries || {});
  const confirmed = entries.filter((item) => item.confirmed).length;
  const recent = [...args.runs]
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, 3)
    .map((run) => {
      const main = run.result?.results?.coefficients?.find(
        (coef) => !/^(const|intercept|截距)$/i.test(coef.variable)
      );
      return {
        version_id: run.version_id,
        model: run.model,
        y: run.config.dependent_variable,
        x: run.config.independent_variables.slice(0, 4),
        checkpoint_id: run.checkpoint_id ?? null,
        batch_id: run.batch_id ?? null,
        parent_id: run.parent_id,
        has_explanation: Boolean(run.ai_explanation),
        main_coef: main?.coefficient ?? null,
        main_p: main?.p_value ?? null
      };
    });
  return {
    dictionary: {
      version: args.dictionary?.version ?? null,
      total: entries.length,
      confirmed,
      pending: Math.max(0, entries.length - confirmed)
    },
    head_version_id: args.activeVersionId,
    freeze_checkpoint_id: args.activeCheckpointId,
    batch_id: args.activeBatchId,
    recent_runs: recent,
    warnings: args.runResult?.warnings?.slice(0, 8) ?? []
  };
}
