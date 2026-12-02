import { splitList } from "./chatContextBuilders";
import { formatPercent, modelLabel } from "./resultFormatters";
import { SAMPLE_SCENARIO } from "./sampleScenario";
import type { DataProfile, ModelRecommendation } from "./types";

export type CheckpointTarget = "question" | "data" | "variables" | "recommendation" | "risk";

export interface ResearchPath {
  question: string;
  questionCandidates: string[];
  structure: string;
  outcome: string;
  coreVariables: string[];
  controls: string[];
  model: string;
  assumptions: string[];
  risks: string[];
  nextSteps: string[];
}

export interface CollaborationCheckpoint {
  id: string;
  target: CheckpointTarget;
  title: string;
  detail: string;
  badge: string;
}

export function firstExistingColumn(profile: DataProfile, names: string[]): string | null {
  const available = new Set(profile.columns.map((column) => column.name));
  return names.find((name) => available.has(name)) ?? null;
}

export function fallbackOutcome(profile: DataProfile): string {
  return (
    firstExistingColumn(profile, ["创新指数", "收入", "就业率", "gdp", "得分"]) ??
    profile.columns.find((column) => column.kind === "数值")?.name ??
    SAMPLE_SCENARIO.dependentVariable
  );
}

export function fallbackCoreVariables(profile: DataProfile, outcome: string): string[] {
  const preferred = [
    "数字经济发展指数",
    "宽带接入率",
    "财政科技支出",
    "人力资本",
    "产业结构升级",
    "人口密度",
    "智慧城市试点",
  ];
  const picked = preferred.filter((name) => profile.columns.some((column) => column.name === name && name !== outcome));
  if (picked.length) return picked;

  return profile.columns
    .filter((column) => column.name !== outcome && (column.kind === "数值" || column.kind === "二元/布尔"))
    .map((column) => column.name)
    .slice(0, 5);
}

export function questionCandidates(profile: DataProfile, outcome: string, coreVariables: string[]): string[] {
  const hasCityDemo = Boolean(firstExistingColumn(profile, ["数字经济发展指数"])) && outcome === "创新指数";
  if (hasCityDemo) {
    return [
      "数字经济发展是否会提升城市创新水平？",
      "智慧城市试点后，城市创新指数是否出现更快增长？",
      "数字基础设施、财政科技支出和人力资本中，哪类因素更能解释城市创新差异？",
    ];
  }

  const core = coreVariables[0] ?? "核心解释变量";
  return [
    `${core} 与 ${outcome} 是否存在稳定关系？`,
    `在加入控制变量后，${core} 对 ${outcome} 的关系是否仍然明显？`,
    `不同个体或时期之间，${outcome} 的变化是否具有结构性差异？`,
  ];
}

export function structureSummary(profile: DataProfile, entityColumn: string | null, timeColumn: string | null): string {
  const panel = profile.diagnostics?.panel_hint;
  if (panel) {
    return `识别到 ${panel.entity_column} × ${panel.time_column} 面板结构：${panel.units} 个个体、${panel.periods} 期，${panel.is_balanced ? "平衡面板" : `缺 ${panel.missing_cells} 个观测格`}。`;
  }
  if (entityColumn && timeColumn) {
    return `已配置 ${entityColumn} × ${timeColumn} 面板结构，可进一步确认是否加入个体和时间固定效应。`;
  }
  return `当前数据包含 ${profile.rows} 行、${profile.columns_count} 个字段，适合先做变量识别和数据质量核查。`;
}

export function modelFromPath(
  modelType: string,
  recommendation: ModelRecommendation | null,
  entityColumn: string | null,
  timeColumn: string | null
): string {
  if (recommendation?.model) return recommendation.model;
  if (entityColumn && timeColumn) return "Panel Fixed Effects";
  return modelType || "OLS";
}

export function assumptionsForModel(model: string): string[] {
  if (model === "Panel Fixed Effects") {
    return ["个体固定效应能够吸收不随时间变化的城市特征", "年份冲击需要通过时间固定效应或年份变量控制", "核心解释变量仍需满足严格外生性假设"];
  }
  if (model === "DID") {
    return ["处理组和对照组在政策前具有可比趋势", "政策实施时间和处理状态定义清楚", "需要检查是否存在提前反应或其他同期政策冲击"];
  }
  if (model === "Logit") {
    return ["被解释变量应为 0/1 结果", "需要关注类别不平衡和边际效应解释", "线性概率模型可作为可解释性对照"];
  }
  if (model === "IV-2SLS") {
    return ["工具变量要与内生解释变量相关", "工具变量不能直接影响结果变量", "需要报告弱工具变量检验"];
  }
  return ["解释变量与误差项外生", "函数形式设定合理", "建议使用稳健标准误并检查多重共线性"];
}

export function risksFromProfile(profile: DataProfile, model: string): string[] {
  const warnings = profile.diagnostics?.modeling_warnings.map((item) => `${item.name}：${item.reason}`) ?? [];
  const risks = warnings.slice(0, 3);

  if (model === "Panel Fixed Effects") {
    risks.push("面板固定效应可以降低遗漏的时间不变因素影响，但不能自动解决反向因果。");
  } else {
    risks.push("当前路径首先支持相关性分析，若要做因果解释，需要补充识别策略。");
  }

  if (profile.diagnostics?.outlier_columns.length) {
    risks.push("部分数值字段存在 IQR 异常值，建模前需要确认是否截尾或保留。");
  }
  return risks;
}

export function nextStepsForPath(model: string): string[] {
  if (model === "Panel Fixed Effects") {
    return ["确认城市和年份固定效应设定", "准备聚类稳健标准误", "比较加入/不加入控制变量时核心系数是否稳定"];
  }
  if (model === "DID") {
    return ["画出政策前趋势", "确认处理组和对照组定义", "设计安慰剂检验或事件研究图"];
  }
  return ["确认 Y 和核心 X", "检查缺失值和异常值处理", "准备稳健性检验和替代变量设定"];
}

export function buildResearchPath({
  profile,
  question,
  dependentVariable,
  independentVariables,
  entityColumn,
  timeColumn,
  modelType,
  recommendation,
}: {
  profile: DataProfile | null;
  question: string;
  dependentVariable: string;
  independentVariables: string;
  entityColumn: string;
  timeColumn: string;
  modelType: string;
  recommendation: ModelRecommendation | null;
}): ResearchPath | null {
  if (!profile) return null;

  const panel = profile.diagnostics?.panel_hint;
  const entity = entityColumn.trim() || panel?.entity_column || null;
  const time = timeColumn.trim() || panel?.time_column || null;
  const outcome = dependentVariable.trim() || fallbackOutcome(profile);
  const coreVariables = splitList(independentVariables).length ? splitList(independentVariables) : fallbackCoreVariables(profile, outcome);
  const model = modelFromPath(modelType, recommendation, entity, time);

  return {
    question: question.trim() || "尚未填写研究问题",
    questionCandidates: questionCandidates(profile, outcome, coreVariables),
    structure: structureSummary(profile, entity, time),
    outcome,
    coreVariables: coreVariables.slice(0, 3),
    controls: coreVariables.slice(3, 8),
    model,
    assumptions: assumptionsForModel(model),
    risks: risksFromProfile(profile, model),
    nextSteps: nextStepsForPath(model),
  };
}

export function buildCollaborationCheckpoints({
  profile,
  path,
  question,
  dependentVariable,
  independentVariables,
  recommendation,
}: {
  profile: DataProfile | null;
  path: ResearchPath | null;
  question: string;
  dependentVariable: string;
  independentVariables: string;
  recommendation: ModelRecommendation | null;
}): CollaborationCheckpoint[] {
  const checkpoints: CollaborationCheckpoint[] = [];
  const hasQuestion = Boolean(question.trim());
  const hasVariables = Boolean(dependentVariable.trim() && independentVariables.trim());

  checkpoints.push({
    id: "question",
    target: "question",
    title: "研究问题",
    detail: hasQuestion ? question.trim() : "先把问题写成「X 是否影响 Y」的形式。",
    badge: hasQuestion ? "待确认" : "待填写"
  });

  checkpoints.push({
    id: "data",
    target: "data",
    title: "数据结构",
    detail: path?.structure ?? "先加载数据并生成字段画像。",
    badge: profile ? "已画像" : "待画像"
  });

  checkpoints.push({
    id: "variables",
    target: "variables",
    title: "变量设定",
    detail: hasVariables
      ? `Y：${dependentVariable.trim()}；X：${splitList(independentVariables).slice(0, 4).join(", ")}`
      : "先确认被解释变量和核心解释变量。",
    badge: hasVariables ? "待确认" : "待补全"
  });

  checkpoints.push({
    id: "recommendation",
    target: "recommendation",
    title: "识别策略",
    detail: recommendation?.reason ?? (path ? `当前倾向：${modelLabel(path.model)}` : "生成模型推荐后再确认识别策略。"),
    badge: recommendation ? modelLabel(recommendation.model) : "待推荐"
  });

  checkpoints.push({
    id: "risk",
    target: "risk",
    title: "风险边界",
    detail: path?.risks[0] ?? "确认缺失、异常值、内生性和因果解释边界。",
    badge: "需确认"
  });

  return checkpoints;
}

export function buildReportNotes({
  profile,
  path,
  recommendation,
  inferenceReasoning
}: {
  profile: DataProfile | null;
  path: ResearchPath | null;
  recommendation: ModelRecommendation | null;
  inferenceReasoning?: string | null;
}): string {
  const lines: string[] = [];

  if (profile?.diagnostics) {
    const diagnostics = profile.diagnostics;
    const panel = diagnostics.panel_hint;
    lines.push(`- 数据概览：${profile.rows} 行、${profile.columns_count} 列，总缺失率 ${formatPercent(diagnostics.missing_rate)}，重复行 ${diagnostics.duplicate_rows} 行。`);

    if (panel) {
      lines.push(`- 结构判断：数据接近 ${panel.entity_column} × ${panel.time_column} 的${panel.is_balanced ? "平衡" : "非平衡"}面板。`);
    }

    if (diagnostics.relationship_hints?.length) {
      const hints = diagnostics.relationship_hints.slice(0, 3).map((item) => (
        `${item.left} 与 ${item.right} ${item.direction}(${item.method}=${item.score.toFixed(3)})`
      ));
      lines.push(`- 关系线索：${hints.join("；")}。这些线索用于提出问题，不直接代表因果结论。`);
    }
  }

  if (path) {
    lines.push(`- 研究路径：当前主线为"${path.question}"，建议下一步关注：${path.nextSteps.slice(0, 3).join("；")}。`);
    if (path.risks.length) {
      lines.push(`- 风险边界：${path.risks.slice(0, 3).join("；")}。`);
    }
  }

  if (recommendation) {
    lines.push(`- 模型推荐：${modelLabel(recommendation.model)}。${recommendation.reason}`);
  }

  if (inferenceReasoning?.trim()) {
    lines.push(`- 变量识别：${inferenceReasoning.trim()}`);
  }

  return lines.join("\n");
}

export function dataFileType(fileName: string) {
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".csv")) return "text/csv";
  if (lower.endsWith(".xlsx")) return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  if (lower.endsWith(".xls")) return "application/vnd.ms-excel";
  return "application/octet-stream";
}

export function dataQualityRisks(profile: DataProfile): string[] {
  const diagnostics = profile.diagnostics;
  if (!diagnostics) return [];

  const risks: string[] = [];
  if (diagnostics.duplicate_rows > 0) {
    risks.push(`重复行 ${diagnostics.duplicate_rows} 行，建模前需要确认是否重复采样。`);
  }
  diagnostics.high_missing_columns.slice(0, 2).forEach((item) => {
    risks.push(`${item.name} 缺失率 ${formatPercent(item.missing_rate)}，可能影响样本保留。`);
  });
  diagnostics.constant_columns.slice(0, 2).forEach((name) => {
    risks.push(`${name} 近似常量，进入回归前要确认是否有解释价值。`);
  });
  diagnostics.outlier_columns.slice(0, 2).forEach((item) => {
    risks.push(`${item.name} 有 ${item.outliers} 个 IQR 异常值，建议先看分布或做稳健处理。`);
  });
  diagnostics.modeling_warnings.slice(0, 3).forEach((item) => {
    risks.push(`${item.name}：${item.reason}`);
  });

  return Array.from(new Set(risks)).slice(0, 4);
}