import type {
  DataProfile,
  ModelRecommendation,
  RunModelResponse,
  VariableDictionary
} from "./types";
import { SAMPLE_SCENARIO } from "./sampleScenario";

export const OFFLINE_DEMO_WARNING =
  "离线演示：合成数据与固定模拟结果，未进行真实估计，不可作为研究结论。";

export type OfflineDemoId = "city-panel" | "wage-ols" | "school-rdd";

export type OfflineDemoOption = {
  id: OfflineDemoId;
  /** 主题，展示在菜单主行 */
  theme: string;
  /** 计量模型，展示在菜单主行 */
  model: string;
  title: string;
  blurb: string;
};

export const OFFLINE_DEMO_OPTIONS: OfflineDemoOption[] = [
  {
    id: "city-panel",
    theme: "城市数字经济面板",
    model: "面板固定效应",
    title: "城市数字经济面板 · 面板固定效应",
    blurb: "14 城 × 9 年，数字经济与绿色全要素生产率"
  },
  {
    id: "wage-ols",
    theme: "截面工资回报",
    model: "OLS 多元回归",
    title: "截面工资回报 · OLS 多元回归",
    blurb: "120 人截面，教育、经验与工资"
  },
  {
    id: "school-rdd",
    theme: "录取分数门槛",
    model: "锐断点回归（RDD）",
    title: "录取分数门槛 · 锐断点回归（RDD）",
    blurb: "合成执行变量与成绩跳跃"
  }
];

type DemoPack = {
  id: OfflineDemoId;
  fileName: string;
  question: string;
  dependentVariable: string;
  independentVariables: string;
  entityColumn: string;
  timeColumn: string;
  runningVariable: string;
  modelType: string;
  columns: string[];
  rows: Array<Array<string | number>>;
};

const CITIES = [
  "杭州",
  "南京",
  "苏州",
  "合肥",
  "宁波",
  "无锡",
  "常州",
  "嘉兴",
  "绍兴",
  "湖州",
  "扬州",
  "镇江",
  "芜湖",
  "南通"
];

function cityPanelRows(): Array<Array<string | number>> {
  return CITIES.flatMap((city, cityIndex) =>
    Array.from({ length: 9 }, (_, yearIndex) => [
      city,
      "示例省份",
      "示例区域",
      2018 + yearIndex,
      +(30 + cityIndex * 2.3 + yearIndex * 1.8).toFixed(2),
      +(0.2 + cityIndex * 0.025 + yearIndex * 0.018).toFixed(3),
      55 + cityIndex + yearIndex,
      +(2 + cityIndex * 0.1 + yearIndex * 0.03).toFixed(2),
      +(0.5 + cityIndex * 0.01).toFixed(2),
      +(1.2 + yearIndex * 0.04).toFixed(2),
      300 + cityIndex * 70,
      cityIndex % 2,
      +(0.1 + yearIndex * 0.015).toFixed(3)
    ])
  );
}

function wageRows(): Array<Array<string | number>> {
  return Array.from({ length: 120 }, (_, i) => {
    const edu = 9 + (i % 8);
    const exp = 1 + (i % 25);
    const female = i % 2;
    const wage = +(8 + edu * 0.42 + exp * 0.11 - female * 0.8 + (i % 5) * 0.05).toFixed(2);
    return [`P${1000 + i}`, edu, exp, female, wage, +(edu * 0.3 + 2).toFixed(1)];
  });
}

function schoolRows(): Array<Array<string | number>> {
  return Array.from({ length: 160 }, (_, i) => {
    const score = +(35 + (i % 60) + (i % 7) * 0.4).toFixed(1);
    const treated = score >= 60 ? 1 : 0;
    const outcome = +(48 + treated * 6.5 + (score - 60) * 0.15 + (i % 5) * 0.2).toFixed(2);
    return [`S${2000 + i}`, score, treated, outcome, i % 2 === 0 ? "城区" : "郊区"];
  });
}

const DEMO_PACKS: Record<OfflineDemoId, DemoPack> = {
  "city-panel": {
    id: "city-panel",
    fileName: "离线演示_城市面板.csv",
    question: SAMPLE_SCENARIO.question,
    dependentVariable: SAMPLE_SCENARIO.dependentVariable,
    independentVariables: SAMPLE_SCENARIO.independentVariables,
    entityColumn: SAMPLE_SCENARIO.entityColumn,
    timeColumn: SAMPLE_SCENARIO.timeColumn,
    runningVariable: "",
    modelType: SAMPLE_SCENARIO.modelType,
    columns: SAMPLE_SCENARIO.columns.split(", "),
    rows: cityPanelRows()
  },
  "wage-ols": {
    id: "wage-ols",
    fileName: "离线演示_工资截面.csv",
    question: "受教育年限是否与工资水平相关？",
    dependentVariable: "对数工资",
    independentVariables: "受教育年限, 工作经验, 女性",
    entityColumn: "",
    timeColumn: "",
    runningVariable: "",
    modelType: "OLS",
    columns: ["编号", "受教育年限", "工作经验", "女性", "对数工资", "培训时长"],
    rows: wageRows()
  },
  "school-rdd": {
    id: "school-rdd",
    fileName: "离线演示_分数门槛.csv",
    question: "录取分数线附近，是否存在成绩跳跃？",
    dependentVariable: "期末成绩",
    independentVariables: "是否过线",
    entityColumn: "",
    timeColumn: "",
    runningVariable: "入学分数",
    modelType: "RDD",
    columns: ["学生编号", "入学分数", "是否过线", "期末成绩", "区域"],
    rows: schoolRows()
  }
};

function packOf(id: OfflineDemoId = "city-panel"): DemoPack {
  return DEMO_PACKS[id] ?? DEMO_PACKS["city-panel"];
}

export function createOfflineDemoFile(id: OfflineDemoId = "city-panel"): File {
  const pack = packOf(id);
  const csv = "\uFEFF" + pack.columns.join(",") + "\n" + pack.rows.map((row) => row.join(",")).join("\n");
  return new File([csv], pack.fileName, { type: "text/csv" });
}

export function buildOfflineDemoProfile(id: OfflineDemoId = "city-panel"): DataProfile {
  const pack = packOf(id);
  const numericStart = pack.id === "city-panel" ? 3 : pack.id === "wage-ols" ? 1 : 1;
  return {
    rows: pack.rows.length,
    columns_count: pack.columns.length,
    columns: pack.columns.map((name, index) => {
      const values = pack.rows.map((row) => row[index]);
      const numeric = index >= numericStart || typeof values[0] === "number";
      const nums = values.map(Number).filter((n) => Number.isFinite(n));
      return {
        name,
        dtype: numeric ? "float64" : "object",
        kind: numeric ? "数值" : "分类/文本",
        missing: 0,
        missing_rate: 0,
        unique: new Set(values).size,
        sample_values: values.slice(0, 3).map(String),
        min: numeric && nums.length ? Math.min(...nums) : null,
        max: numeric && nums.length ? Math.max(...nums) : null,
        non_null: values.length
      };
    }),
    diagnostics: {
      total_missing: 0,
      missing_rate: 0,
      duplicate_rows: 0,
      numeric_columns: pack.columns.filter((_, i) => i >= numericStart).length,
      categorical_columns: numericStart,
      datetime_columns: 0,
      possible_time_columns: pack.timeColumn ? [pack.timeColumn] : [],
      possible_entity_columns: pack.entityColumn ? [pack.entityColumn] : [],
      high_missing_columns: [],
      constant_columns: [],
      categorical_summaries: [],
      outlier_columns: [],
      modeling_warnings: [{ name: "合成数据", reason: OFFLINE_DEMO_WARNING }],
      relationship_hints: [
        {
          left: pack.dependentVariable,
          right: pack.independentVariables.split(",")[0].trim(),
          method: "演示关联",
          score: 0.88,
          direction: "正相关",
          note: "示意关系，不是实际统计检验。"
        }
      ],
      panel_hint:
        pack.id === "city-panel"
          ? {
              entity_column: "城市",
              time_column: "年份",
              units: 14,
              periods: 9,
              observed_cells: 126,
              expected_cells: 126,
              is_balanced: true,
              missing_cells: 0
            }
          : null
    }
  };
}

export function buildOfflineDemoDictionary(id: OfflineDemoId = "city-panel"): VariableDictionary {
  const pack = packOf(id);
  const now = new Date().toISOString();
  return {
    dataset_id: `offline-demo-${pack.id}`,
    dataset_hash: `synthetic-${pack.id}`,
    version: 1,
    entries: Object.fromEntries(
      pack.columns.map((column, index) => [
        column,
        {
          column,
          label: column,
          description: "合成演示字段，真实口径待核验",
          type: index === 0 && pack.id !== "city-panel" ? "text" : index >= 1 ? "numeric" : "text",
          unit: null,
          value_labels: {},
          confidence: null,
          confirmed: false,
          source: "ai" as const,
          updated_at: now
        }
      ])
    )
  };
}

export function buildOfflineDemoRecommendation(id: OfflineDemoId = "city-panel"): ModelRecommendation {
  const pack = packOf(id);
  const reasonById: Record<OfflineDemoId, string> = {
    "city-panel":
      "【离线演示推荐】数据包含多个城市的跨年观测，可用城市与年份固定效应作为分析起点；不代表因果识别已成立。",
    "wage-ols": "【离线演示推荐】截面个体数据，可用 OLS 观察教育与工资的相关；不是因果结论。",
    "school-rdd": "【离线演示推荐】存在分数门槛，可用锐断点回归观察局部跳跃；需制度背景核对。"
  };
  return {
    model: pack.modelType,
    reason: reasonById[pack.id],
    required_checks: ["核对变量口径与来源", "检查遗漏变量和反向因果", "补充稳健性检验"],
    generated_code: "# 离线演示，未运行 Python；正式分析需要连接本地服务。",
    provider: "offline-demo",
    maas_used: false
  };
}

export function buildOfflineDemoRun(
  modelType: string,
  independents: string[],
  id: OfflineDemoId = "city-panel"
): RunModelResponse {
  const pack = packOf(id);
  const coef0 = pack.id === "school-rdd" ? 6.5 : pack.id === "wage-ols" ? 0.42 : 0.284;
  return {
    model_type: modelType || pack.modelType,
    success: true,
    warnings: [OFFLINE_DEMO_WARNING],
    results: {
      sample_size: pack.rows.length,
      r_squared: pack.id === "wage-ols" ? 0.41 : 0.73,
      r_squared_adjusted: pack.id === "wage-ols" ? 0.39 : 0.7,
      f_statistic: null,
      f_pvalue: null,
      log_likelihood: null,
      coefficients: independents.map((variable, index) => ({
        variable,
        coefficient: index === 0 ? coef0 : 0.082,
        std_error: index === 0 ? 0.091 : 0.057,
        t_statistic: null,
        p_value: index === 0 ? 0.003 : 0.15,
        ci_lower: null,
        ci_upper: null
      }))
    }
  };
}

export function buildOfflineDemoReport(
  question: string,
  dependent: string,
  independents: string[],
  modelType: string,
  id: OfflineDemoId = "city-panel"
): string {
  const pack = packOf(id);
  const option = OFFLINE_DEMO_OPTIONS.find((item) => item.id === pack.id);
  const run = buildOfflineDemoRun(modelType || pack.modelType, independents, id);
  const results = run.results;
  const coefRows = (results?.coefficients ?? [])
    .map((item) => {
      const coef = item.coefficient == null ? "—" : String(item.coefficient);
      const se = item.std_error == null ? "—" : String(item.std_error);
      const p = item.p_value == null ? "—" : String(item.p_value);
      return `| ${item.variable} | 待核 | ${coef} | ${se} | — | ${p} |`;
    })
    .join("\n");
  const generatedAt = new Date().toISOString().slice(0, 16).replace("T", " ");
  const shortQuestion = question.trim().replace(/\s+/g, " ");
  const titleQuestion = shortQuestion.length > 42 ? `${shortQuestion.slice(0, 42)}…` : shortQuestion;

  return `# 计量分析报告（离线演示）

> **重要声明**：${OFFLINE_DEMO_WARNING}

| 项目 | 内容 |
| --- | --- |
| 报告标题 | 计量分析报告（离线演示） |
| 研究问题 | ${titleQuestion || "（未填写）"} |
| 演示主题 | ${option?.theme ?? pack.id} |
| 计量模型 | ${modelType || pack.modelType} |
| 有效样本量 | ${pack.rows.length} |
| 生成时间 | ${generatedAt} |
| 文档性质 | 教学演示草稿，不可作为研究结论 |

---

## 一、研究问题

${question.trim() || "（未填写）"}

## 二、数据与模型设定

| 项目 | 设定 |
| --- | --- |
| 演示包 | ${option?.title ?? pack.id} |
| 被解释变量（Y） | ${dependent || "—"} |
| 解释变量（X） | ${independents.join("、") || "—"} |
| 估计模型 | ${modelType || pack.modelType} |
| 样本量 | ${pack.rows.length} 条观测 |

${option?.blurb ? `说明：${option.blurb}。` : ""}

## 三、估计结果（演示值）

### 3.1 拟合概览

- 有效样本量：${results?.sample_size ?? pack.rows.length}
- R²：${results?.r_squared ?? "—"}
- 调整后 R²：${results?.r_squared_adjusted ?? "—"}

### 3.2 系数表

| 变量 | 单位 | 系数 | 标准误 | 统计量 | p 值 |
| --- | --- | ---: | ---: | ---: | ---: |
${coefRows || "| — | — | — | — | — | — |"}

> 上表系数为固定演示值，仅用于体验报告阅读流程；切换变量后不会重新估计。

## 四、风险与边界

- 未执行真实回归、诊断或因果识别。
- 变量单位与来源待核验。
- 不能据此作出政策或学术研究结论。

## 五、下一步建议

1. 退出离线演示，导入真实数据。
2. 连接分析服务并完成字段核对。
3. 按识别策略补充稳健性检验后，再撰写正式报告。
`;
}

export function offlineDemoSupportedModel(modelType: string, id: OfflineDemoId = "city-panel"): boolean {
  const pack = packOf(id);
  if (pack.id === "city-panel") return modelType === "Panel Fixed Effects" || modelType === "OLS";
  if (pack.id === "wage-ols") return modelType === "OLS";
  return modelType === "RDD" || modelType === "OLS";
}

export function applyOfflineDemoScenario(id: OfflineDemoId = "city-panel") {
  const pack = packOf(id);
  return {
    question: pack.question,
    dependentVariable: pack.dependentVariable,
    independentVariables: pack.independentVariables,
    entityColumn: pack.entityColumn,
    timeColumn: pack.timeColumn,
    runningVariable: pack.runningVariable,
    modelType: pack.modelType,
    columnsInput: pack.columns.join(", ")
  };
}
