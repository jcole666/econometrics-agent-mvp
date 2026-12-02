import type { CaseMatchResponse, ModelRecommendation, ModelRequest, RunModelResponse } from "./types";
import { splitList } from "./chatContextBuilders";

export type SpatialMode = "latlon" | "edges";

export function buildSpatialWeights(args: {
  mode: SpatialMode;
  lat: string;
  lon: string;
  k: string;
  edgesJson: string;
}): ModelRequest["spatial_weights"] {
  if (args.mode === "latlon") {
    if (!args.lat.trim() || !args.lon.trim()) return null;
    const neighbors = Number(args.k);
    return {
      lat: args.lat.trim(),
      lon: args.lon.trim(),
      k: Number.isFinite(neighbors) ? neighbors : 4
    };
  }
  if (!args.edgesJson.trim()) return null;
  try {
    return JSON.parse(args.edgesJson) as ModelRequest["spatial_weights"];
  } catch {
    return null;
  }
}

export function defaultBatchSpecs(args: {
  modelType: string;
  dependentVariable: string;
  independentVariables: string;
  entityColumn: string;
  timeColumn: string;
  treatmentColumn: string;
  runningVariable: string;
  instrumentVariable: string;
  spatialWeights: ModelRequest["spatial_weights"];
  dmlLearner: string;
  dmlFolds: string;
  quantile: string;
  bandwidth: string;
}): Array<Record<string, unknown>> {
  const xs = splitList(args.independentVariables);
  const core = xs[0] || "x1";
  const controls = xs.slice(1);
  const folds = Number(args.dmlFolds);
  return [
    {
      spec_id: "s1",
      model: args.modelType,
      y: args.dependentVariable.trim() || "y",
      x: [core],
      controls,
      params: {
        entity: args.entityColumn.trim() || null,
        time: args.timeColumn.trim() || null,
        treatment: args.treatmentColumn.trim() || null,
        running: args.runningVariable.trim() || null,
        instrument: args.instrumentVariable.trim() || null,
        spatial_weights: args.spatialWeights,
        learner: args.dmlLearner,
        n_folds: Number.isFinite(folds) ? folds : 3,
        quantile: args.quantile.trim() === "" ? null : Number(args.quantile),
        bandwidth: args.bandwidth.trim() === "" ? null : Number(args.bandwidth)
      }
    },
    {
      spec_id: "s2",
      model: args.modelType,
      y: args.dependentVariable.trim() || "y",
      x: xs.length ? xs : [core],
      controls: [],
      params: {}
    }
  ];
}

export function parseBatchSpecs(text: string): Array<Record<string, unknown>> | null {
  try {
    const parsed = JSON.parse(text || "[]") as unknown;
    if (!Array.isArray(parsed)) return null;
    return parsed as Array<Record<string, unknown>>;
  } catch {
    return null;
  }
}

export function applyCaseMappingPayload(
  payload: Record<string, unknown> | null | undefined,
  apply: {
    setDependentVariable: (v: string) => void;
    setIndependentVariables: (v: string) => void;
    setEntityColumn: (v: string) => void;
    setTimeColumn: (v: string) => void;
    setTreatmentColumn: (v: string) => void;
    setRunningVariable: (v: string) => void;
    setInstrumentVariable: (v: string) => void;
    setSelectionColumn: (v: string) => void;
    setModelType: (v: string) => void;
  }
): boolean {
  if (!payload || typeof payload !== "object") return false;
  const pick = (...keys: string[]) => {
    for (const key of keys) {
      const value = payload[key];
      if (value != null && String(value).trim()) return String(value);
    }
    return null;
  };
  const dep = pick("dependent_variable", "y", "dependent");
  if (dep) apply.setDependentVariable(dep);
  const xs = payload.independent_variables ?? payload.x;
  if (Array.isArray(xs)) apply.setIndependentVariables(xs.map(String).join(", "));
  else if (typeof xs === "string") apply.setIndependentVariables(xs);
  const entity = pick("entity_column", "entity");
  if (entity) apply.setEntityColumn(entity);
  const time = pick("time_column", "time");
  if (time) apply.setTimeColumn(time);
  const treatment = pick("treatment_column", "treatment");
  if (treatment) apply.setTreatmentColumn(treatment);
  const running = pick("running_variable", "running");
  if (running) apply.setRunningVariable(running);
  const instrument = pick("instrument_variable", "instrument");
  if (instrument) apply.setInstrumentVariable(instrument);
  const selection = pick("selection_column", "selection");
  if (selection) apply.setSelectionColumn(selection);
  const model = pick("model", "model_id", "model_type");
  if (model) apply.setModelType(model);
  return Boolean(dep || xs || entity || time || treatment || running || instrument || selection || model);
}

export function mergeSuggestedMapping(
  caseMatch: CaseMatchResponse | null,
  topMatchId?: string | null
): Record<string, unknown> | null {
  if (caseMatch?.apply_payload && typeof caseMatch.apply_payload === "object") {
    return caseMatch.apply_payload as Record<string, unknown>;
  }
  const first = caseMatch?.matches?.[0];
  if (!first?.suggested_mapping) return null;
  if (topMatchId && first.case_id !== topMatchId) {
    const hit = caseMatch?.matches?.find((item) => item.case_id === topMatchId);
    if (hit?.suggested_mapping) return hit.suggested_mapping as Record<string, unknown>;
  }
  return first.suggested_mapping as Record<string, unknown>;
}

export function clientMissingChecks(
  recommendation: ModelRecommendation | null,
  runResult: RunModelResponse | null
): string[] {
  const checks = recommendation?.required_checks ?? [];
  if (!runResult?.success) return checks;
  const missing: string[] = [];
  for (const item of checks) {
    if (/VIF|多重共线/i.test(item) && !runResult.diagnostics?.vif?.length) {
      missing.push(item);
      continue;
    }
    if (/残差|异方差|Breusch/i.test(item)) {
      const bp = runResult.diagnostics?.residuals?.breusch_pagan_p;
      if (bp == null) missing.push(item);
      continue;
    }
  }
  return missing;
}