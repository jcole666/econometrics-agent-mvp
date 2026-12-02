import type { DataProfile, ModelRecommendation, RunModelResponse } from "../types";

export function AnalysisFlow({
  activeStep,
  profile,
  dependentVariable,
  independentVariables,
  recommendation,
  runResult,
  isWorking,
  file,
  onShowStep,
  onRun,
  onMakeReport
}: {
  activeStep: number;
  profile: DataProfile | null;
  dependentVariable: string;
  independentVariables: string;
  recommendation: ModelRecommendation | null;
  runResult: RunModelResponse | null;
  isWorking: boolean;
  file: File | null;
  onShowStep: (step: number) => void;
  onRun: () => void;
  onMakeReport: () => void;
}) {
  const stepHint =
    activeStep === 1
      ? "下一步：确认变量"
      : activeStep === 2
        ? "下一步：形成模型路径"
        : activeStep === 3
          ? "下一步：解释结果"
          : "分析完成";

  return (
    <div className="flow-overview">
      <div className="flow-overview-head">
        <h2>分析流程</h2>
        <span className="note">{stepHint}</span>
      </div>
      <div className="flow-step-grid">
        <button
          className={`flow-step ${activeStep === 1 ? "flow-step-active" : ""} ${profile ? "flow-step-done" : ""}`}
          type="button"
          onClick={() => onShowStep(1)}
        >
          <span className="flow-step-index">1</span>
          <div className="flow-step-copy">
            <span className="flow-step-title">
              <strong>读取数据</strong>
            </span>
            <span>选择 CSV 或 Excel 后生成画像</span>
          </div>
        </button>
        <button
          className={`flow-step ${activeStep === 2 ? "flow-step-active" : ""} ${dependentVariable || independentVariables ? "flow-step-done" : ""}`}
          type="button"
          onClick={() => onShowStep(2)}
        >
          <span className="flow-step-index">2</span>
          <div className="flow-step-copy">
            <span className="flow-step-title">
              <strong>确认变量</strong>
            </span>
            <span>识别或手动填写 Y / X</span>
          </div>
        </button>
        <button
          className={`flow-step ${activeStep === 3 ? "flow-step-active" : ""} ${recommendation ? "flow-step-done" : ""}`}
          type="button"
          onClick={() => onShowStep(3)}
        >
          <span className="flow-step-index">3</span>
          <div className="flow-step-copy">
            <span className="flow-step-title">
              <strong>形成模型路径</strong>
            </span>
            <span>结合研究问题推荐模型</span>
          </div>
        </button>
        <button
          className={`flow-step ${activeStep === 4 ? "flow-step-active" : ""} ${runResult ? "flow-step-done" : ""}`}
          type="button"
          onClick={() => onShowStep(4)}
        >
          <span className="flow-step-index">4</span>
          <div className="flow-step-copy">
            <span className="flow-step-title">
              <strong>解释结果</strong>
            </span>
            <span>查看系数、显著性和边界</span>
          </div>
        </button>
      </div>
    </div>
  );
}