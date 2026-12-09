import { displayName } from "../variableDictionary";
import {
  coefficientDirection,
  formatNumber as formatNumberShared,
  hasNumber,
  mainCoefficient,
  modelLabel,
  resultBoundary,
  significantCoefficients,
  significanceText
} from "../resultFormatters";
import type { CoefficientResult, ModelExplanation, RunModelResponse, VariableDictionary } from "../types";
import { ExplanationCard } from "./ExplanationCard";

function formatNumber(value: number | null | undefined): string {
  const formatted = formatNumberShared(value);
  return formatted === "" ? "—" : formatted;
}

export function RunResultPanel({
  result,
  notice,
  dictionary,
  explanation,
  explainLoading,
  onExplain
}: {
  result: RunModelResponse | null;
  notice: string | null;
  dictionary?: VariableDictionary | null;
  explanation?: ModelExplanation | null;
  explainLoading?: boolean;
  onExplain?: () => void;
}) {
  if (!result) {
    return (
      <div className="empty">
        {notice ? <p className="note">{notice}</p> : null}
        模型结果会显示样本量、R2、系数、标准误、统计量和 p 值。
      </div>
    );
  }
  if (!result.success || !result.results) {
    return (
      <div className="empty">
        {notice ? <p className="note">{notice}</p> : null}
        {result.error ?? "模型没有返回结果。"}
      </div>
    );
  }

  const diagnostics = result.diagnostics || {};
  const vif = Array.isArray(diagnostics.vif) ? diagnostics.vif : [];
  const residuals = diagnostics.residuals && typeof diagnostics.residuals === "object" ? diagnostics.residuals : null;
  const balance =
    diagnostics.class_balance && typeof diagnostics.class_balance === "object" ? diagnostics.class_balance : null;

  return (
    <div className="table-wrap">
      {notice ? <p className="note">{notice}</p> : null}
      <div className="metric-row">
        <span>{modelLabel(result.model_type)}</span>
        <span>状态={result.execution_status ?? (result.success ? "executed" : "failed")}</span>
        <span>样本量={result.results.sample_size}</span>
        {result.results.r_squared !== null ? <span>R2={formatNumber(result.results.r_squared)}</span> : null}
      </div>
      {result.warnings.length ? (
        <div className="result-warnings">
          <strong>诊断与边界</strong>
          {result.warnings.map((warning) => (
            <p className="note" key={warning}>
              {warning}
            </p>
          ))}
        </div>
      ) : null}
      {vif.length || residuals || balance ? (
        <details className="advanced-diagnostics">
          <summary>进阶诊断（VIF / 残差 / 类别平衡）</summary>
          {vif.length ? (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>变量</th>
                    <th>VIF</th>
                  </tr>
                </thead>
                <tbody>
                  {vif.slice(0, 12).map((row) => (
                    <tr key={row.variable}>
                      <td>{row.variable}</td>
                      <td>{row.vif == null ? row.note || "—" : formatNumber(row.vif)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
          {residuals ? (
            <p className="note">
              残差：n={String(residuals.n ?? "—")} · 均值={formatNumber(residuals.mean ?? null)} · 标准差=
              {formatNumber(residuals.std ?? null)} · 偏度={formatNumber(residuals.skewness ?? null)} · BP p=
              {formatNumber(residuals.breusch_pagan_p ?? null)}
            </p>
          ) : null}
          {balance?.counts ? (
            <p className="note">
              类别计数：
              {Object.entries(balance.counts)
                .map(([key, value]) => `${key}=${value}`)
                .join("、")}
            </p>
          ) : null}
        </details>
      ) : null}
      {onExplain ? (
        <ExplanationCard explanation={explanation ?? null} loading={Boolean(explainLoading)} onRegenerate={onExplain} />
      ) : null}
      <ResultInterpretation result={result} />
      <CoefficientTable coefficients={result.results.coefficients} dictionary={dictionary} />
    </div>
  );
}

function ResultInterpretation({ result }: { result: RunModelResponse }) {
  if (!result.results) return null;

  const primary = mainCoefficient(result.results.coefficients);
  const significant = significantCoefficients(result.results.coefficients);
  const primaryText =
    primary && hasNumber(primary.coefficient)
      ? `${primary.variable} 为${coefficientDirection(primary.coefficient)}，系数 ${formatNumber(primary.coefficient)}，${significanceText(primary.p_value)}。`
      : "还没有可直接解读的核心系数。";
  const significantText_ =
    significant.length > 0
      ? significant
          .map((item) => `${item.variable}（${coefficientDirection(item.coefficient)}，p=${formatNumber(item.p_value)}）`)
          .join("；")
      : "暂未看到 5% 水平显著的解释变量。";

  return (
    <div className="result-insights">
      <section className="result-insight-card">
        <span>核心变量</span>
        <p>{primaryText}</p>
      </section>
      <section className="result-insight-card">
        <span>显著项</span>
        <p>{significantText_}</p>
      </section>
      <section className="result-insight-card">
        <span>解释边界</span>
        <p>{resultBoundary(result.model_type)}</p>
      </section>
    </div>
  );
}

function CoefficientTable({
  coefficients,
  dictionary
}: {
  coefficients: CoefficientResult[];
  dictionary?: VariableDictionary | null;
}) {
  return (
    <table>
      <thead>
        <tr>
          <th>变量</th>
          <th>单位</th>
          <th>系数</th>
          <th>标准误</th>
          <th>统计量</th>
          <th>p 值</th>
        </tr>
      </thead>
      <tbody>
        {coefficients.map((item) => (
          <tr key={item.variable}>
            <td>{displayName(item.variable, dictionary) || item.variable}</td>
            <td>{item.unit_display || "待核"}</td>
            <td>{formatNumber(item.coefficient)}</td>
            <td>{formatNumber(item.std_error)}</td>
            <td>{formatNumber(item.t_statistic)}</td>
            <td>{formatNumber(item.p_value)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}