import { MODEL_OPTIONS } from "./modelOptions";
import type { CoefficientResult, ProfileColumn, VariableDictionary } from "./types";

export function formatNumber(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "";
  }
  return Math.abs(value) >= 1000 ? value.toFixed(1) : value.toFixed(4);
}

export function formatPercent(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "0%";
  }
  return `${(value * 100).toFixed(value > 0 && value < 0.01 ? 1 : 0)}%`;
}

/** 画像里的数值范围：没有范围（文本列、全空列）一律「—」，不假装有。 */
export function formatRangeBound(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  const abs = Math.abs(value);
  const digits = abs >= 1000 ? 0 : abs >= 1 ? 3 : 4;
  return value
    .toFixed(digits)
    .replace(/(\.\d*?)0+$/, "$1")
    .replace(/\.$/, "");
}

/** 样例值的编码还原：字典里录了 1=高一，就把 1 显示成「高一」（去重，样例值常有重复）。 */
export function decodeSamples(column: ProfileColumn, dictionary?: VariableDictionary | null): string | null {
  const labels = dictionary?.entries?.[column.name]?.value_labels;
  if (!labels) return null;
  const decoded = Array.from(
    new Set(
      column.sample_values
        .map((value) => labels[String(value).trim()])
        .filter((item): item is string => Boolean(item))
    )
  );
  return decoded.length > 0 ? `编码：${decoded.join("、")}` : null;
}

export function providerLabel(provider: string | undefined): string {
  if (provider === "custom_model") return "自定义模型";
  if (provider === "huawei_maas") return "华为云 MaaS";
  if (provider === "model_error") return "模型连接";
  return "本地规则";
}

export function modelLabel(model: string | undefined): string {
  return MODEL_OPTIONS.find((item) => item.value === model)?.label ?? model ?? "";
}

export function hasNumber(value: number | null | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

export function isIntercept(variable: string): boolean {
  return variable.trim().toLowerCase() === "const";
}

export function translateVariable(variable: string): string {
  if (variable.trim().toLowerCase() === "const") return "截距";
  return variable;
}

export function coefficientDirection(value: number | null | undefined): string {
  if (!hasNumber(value) || Math.abs(value) < 1e-10) return "接近 0";
  return value > 0 ? "正向" : "负向";
}

export function significanceText(pValue: number | null | undefined): string {
  if (!hasNumber(pValue)) return "p 值暂缺";
  if (pValue <= 0.01) return "1% 水平显著";
  if (pValue <= 0.05) return "5% 水平显著";
  if (pValue <= 0.1) return "10% 水平边际显著";
  return "暂未通过常用显著性检验";
}

export function mainCoefficient(coefficients: CoefficientResult[]): CoefficientResult | null {
  return (
    coefficients.find((item) => !isIntercept(item.variable) && hasNumber(item.coefficient)) ??
    coefficients.find((item) => hasNumber(item.coefficient)) ??
    null
  );
}

export function significantCoefficients(coefficients: CoefficientResult[]): CoefficientResult[] {
  return coefficients
    .filter((item) => !isIntercept(item.variable) && hasNumber(item.p_value) && item.p_value <= 0.05)
    .sort((left, right) => (left.p_value ?? 1) - (right.p_value ?? 1))
    .slice(0, 3);
}

export function resultBoundary(model: string | undefined): string {
  const name = model ?? "";
  if (name === "DID") return "基准 DID；政策前导检验在 warnings。平行趋势未过关时勿写强因果。";
  if (name === "Event Study") return "动态效应路径；关注政策前系数是否贴近 0。";
  if (name === "Staggered DID") return "组-时 ATT 汇总，非完整 doubly-robust CS；异质性场景请对照原程序。";
  if (name === "Synthetic Control") return "凸组合权重 SCM；关注预处理拟合与供体安慰剂 p。";
  if (name === "RDD" || name === "Fuzzy RDD") return "局部效应，外推危险；密度不对称时警惕操纵。";
  if (name === "IV-2SLS") return "排除限制无法数据证明，须制度论证；关注弱工具警告。";
  if (name === "GMM") return "差分一步 GMM，非完整系统 GMM。";
  if (name === "PSM") return "可观测选择假设；请核对共同支撑与匹配后平衡。";
  if (name === "Heckman") return "两步纠正；选择方程排除限制须论证。";
  if (name === "SpatialLag" || name === "SpatialError") return "横截面空间模型；面板空间不在范围。";
  if (name.startsWith("DoubleML")) return "关注处理效应区间，不要把 ML 拟合优度当因果强度。";
  if (name === "Tobit") return "潜变量尺度系数；归并比例过低时更宜 OLS。";
  if (name === "Probit" || name === "Logit") return "系数非边际概率，解释概率请看边际效应。";
  if (name.includes("Panel") || name.includes("Fixed")) {
    return "固定效应看组内变化；识别假设、遗漏变量与反向因果仍要交代。";
  }
  if (name === "OLS") return "条件相关；能否谈因果取决于识别设计。";
  return "请阅读结果区 warnings 中的诊断与边界，再写入报告。";
}