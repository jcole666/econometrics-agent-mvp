import type { DataProfile, ModelRecommendation, RunModelResponse } from "../types";
import { variablesReady, runSucceeded } from "../workflowNavigation";

export function AnalysisFlow({
  activeStep,
  profile,
  question,
  dependentVariable,
  independentVariables,
  recommendation,
  runResult,
  isWorking,
  file,
  onShowStep
}: {
  activeStep: number;
  profile: DataProfile | null;
  question: string;
  dependentVariable: string;
  independentVariables: string;
  recommendation: ModelRecommendation | null;
  runResult: RunModelResponse | null;
  isWorking: boolean;
  file: File | null;
  onShowStep: (step: number) => void;
  onRun?: () => void;
  onMakeReport?: () => void;
  allowHistoryResult?: boolean;
}) {
  const flags = {
    profile: Boolean(profile),
    question: question.trim().length > 0,
    variables: variablesReady(dependentVariable, independentVariables),
    success: runSucceeded(runResult),
    report: false
  };

  const stepHint =
    activeStep === 1
      ? "下一步：明确研究问题"
      : activeStep === 2
        ? "下一步：确认分析方案"
        : activeStep === 3
          ? "下一步：阅读研究结果"
          : "分析完成";

  function go(step: number) {
    if (isWorking) return;
    onShowStep(step);
  }

  return (
    <div className="flow-overview workflow-chrome">
      <div className="flow-overview-head">
        <h2>分析流程</h2>
        <span className="note">{stepHint}</span>
      </div>
      <div className="flow-step-grid">
        <button
          className={`flow-step ${activeStep === 1 ? "flow-step-active" : ""} ${profile || file ? "flow-step-done" : ""}`}
          type="button"
          disabled={isWorking}
          onClick={() => go(1)}
        >
          <span className="flow-step-index">1</span>
          <div className="flow-step-copy">
            <span className="flow-step-title">
              <strong>导入数据</strong>
            </span>
            <span>选择文件、示例或离线演示</span>
          </div>
        </button>
        <button
          className={`flow-step ${activeStep === 2 ? "flow-step-active" : ""} ${flags.variables ? "flow-step-done" : ""}`}
          type="button"
          disabled={isWorking}
          onClick={() => go(2)}
        >
          <span className="flow-step-index">2</span>
          <div className="flow-step-copy">
            <span className="flow-step-title">
              <strong>明确研究问题</strong>
            </span>
            <span>核对问题、字段与 Y / X</span>
          </div>
        </button>
        <button
          className={`flow-step ${activeStep === 3 ? "flow-step-active" : ""} ${recommendation ? "flow-step-done" : ""}`}
          type="button"
          disabled={isWorking}
          onClick={() => go(3)}
        >
          <span className="flow-step-index">3</span>
          <div className="flow-step-copy">
            <span className="flow-step-title">
              <strong>确认分析方案</strong>
            </span>
            <span>检查模型、参数与边界</span>
          </div>
        </button>
        <button
          className={`flow-step ${activeStep === 4 ? "flow-step-active" : ""} ${flags.success ? "flow-step-done" : ""}`}
          type="button"
          disabled={isWorking}
          onClick={() => go(4)}
        >
          <span className="flow-step-index">4</span>
          <div className="flow-step-copy">
            <span className="flow-step-title">
              <strong>阅读研究结果</strong>
            </span>
            <span>查看系数、解读与报告</span>
          </div>
        </button>
      </div>
    </div>
  );
}
