import type {
  DataProfile,
  ModelRecommendation,
  RunModelResponse,
  VariableDictionary
} from "./types";
import { SAMPLE_SCENARIO } from "./sampleScenario";

export const OFFLINE_DEMO_WARNING =
  "离线演示：合成数据与固定模拟结果，未进行真实估计，不可作为研究结论。";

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

const COLUMNS = SAMPLE_SCENARIO.columns.split(", ");

function buildRows(): Array<Array<string | number>> {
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

const ROWS = buildRows();

export function createOfflineDemoFile(): File {
  const csv =
    "\uFEFF" +
    COLUMNS.join(",") +
    "\n" +
    ROWS.map((row) => row.join(",")).join("\n");
  return new File([csv], "离线演示_城市面板.csv", { type: "text/csv" });
}

export function buildOfflineDemoProfile(): DataProfile {
  return {
    rows: ROWS.length,
    columns_count: COLUMNS.length,
    columns: COLUMNS.map((name, index) => {
      const values = ROWS.map((row) => row[index]);
      const numeric = index >= 3;
      return {
        name,
        dtype: numeric ? "float64" : "object",
        kind: numeric ? "数值" : "分类/文本",
        missing: 0,
        missing_rate: 0,
        unique: new Set(values).size,
        sample_values: values.slice(0, 3).map(String),
        min: numeric ? Math.min(...values.map(Number)) : null,
        max: numeric ? Math.max(...values.map(Number)) : null,
        non_null: values.length
      };
    }),
    diagnostics: {
      total_missing: 0,
      missing_rate: 0,
      duplicate_rows: 0,
      numeric_columns: 10,
      categorical_columns: 3,
      datetime_columns: 0,
      possible_time_columns: ["年份"],
      possible_entity_columns: ["城市"],
      high_missing_columns: [],
      constant_columns: ["省份", "区域"],
      categorical_summaries: [],
      outlier_columns: [],
      modeling_warnings: [{ name: "合成数据", reason: OFFLINE_DEMO_WARNING }],
      relationship_hints: [
        {
          left: "创新指数",
          right: "数字经济发展指数",
          method: "演示关联",
          score: 0.92,
          direction: "正相关",
          note: "示意关系，不是实际统计检验。"
        }
      ],
      panel_hint: {
        entity_column: "城市",
        time_column: "年份",
        units: 14,
        periods: 9,
        observed_cells: 126,
        expected_cells: 126,
        is_balanced: true,
        missing_cells: 0
      }
    }
  };
}

export function buildOfflineDemoDictionary(): VariableDictionary {
  const now = new Date().toISOString();
  return {
    dataset_id: "offline-demo",
    dataset_hash: "synthetic-demo",
    version: 1,
    entries: Object.fromEntries(
      COLUMNS.map((column, index) => [
        column,
        {
          column,
          label: column,
          description: "合成演示字段，真实口径待核验",
          type: index >= 3 ? "numeric" : "text",
          unit: null,
          value_labels: {},
          confidence: null,
          confirmed: false,
          source: "ai",
          updated_at: now
        }
      ])
    )
  };
}

export function buildOfflineDemoRecommendation(): ModelRecommendation {
  return {
    model: "Panel Fixed Effects",
    reason:
      "【离线演示推荐】数据包含多个城市的跨年观测，可用城市与年份固定效应作为分析起点；不代表因果识别已成立。",
    required_checks: ["核对变量口径与来源", "检查遗漏变量和反向因果", "补充稳健性检验"],
    generated_code: "# 离线演示，未运行 Python；正式分析需要连接本地服务。",
    provider: "offline-demo",
    maas_used: false
  };
}

export function buildOfflineDemoRun(modelType: string, independents: string[]): RunModelResponse {
  return {
    model_type: modelType,
    success: true,
    warnings: [OFFLINE_DEMO_WARNING],
    results: {
      sample_size: 126,
      r_squared: 0.73,
      r_squared_adjusted: 0.7,
      f_statistic: null,
      f_pvalue: null,
      log_likelihood: null,
      coefficients: independents.map((variable, index) => ({
        variable,
        coefficient: index === 0 ? 0.284 : 0.082,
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
  modelType: string
): string {
  return `# 离线演示研究报告

> ${OFFLINE_DEMO_WARNING}

## 研究问题
${question}

## 数据与设定
合成城市面板：14 城市、2018–2026 年、126 条观测。

研究结果：${dependent}；影响因素：${independents.join("、")}；模型：${modelType}。

## 模拟结果
核心变量系数为 0.284，标准误 0.091，p 值 0.003。数值固定，仅用于体验阅读流程，不会随设定重新估计。

## 风险与边界
没有执行真实回归、诊断或因果识别。变量单位与来源待核验；不能据此作出研究结论。

## 下一步
退出演示，导入真实数据并连接分析服务，再核对模型假设和稳健性。
`;
}

export function offlineDemoSupportedModel(modelType: string): boolean {
  return modelType === "Panel Fixed Effects" || modelType === "OLS";
}

export function applyOfflineDemoScenario() {
  return {
    question: SAMPLE_SCENARIO.question,
    dependentVariable: SAMPLE_SCENARIO.dependentVariable,
    independentVariables: SAMPLE_SCENARIO.independentVariables,
    entityColumn: SAMPLE_SCENARIO.entityColumn,
    timeColumn: SAMPLE_SCENARIO.timeColumn,
    modelType: SAMPLE_SCENARIO.modelType,
    columnsInput: SAMPLE_SCENARIO.columns
  };
}
