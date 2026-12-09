import type { DataProfile, ModelRecommendation, RunModelResponse } from "../types";
import { variablesReady, runSucceeded } from "../workflowNavigation";

const STEPS = [
  { id: 1, title: "导入数据", hint: "文件 / 示例 / 演示" },
  { id: 2, title: "研究设定", hint: "问题与 Y / X" },
  { id: 3, title: "选模型", hint: "核对后运行" },
  { id: 4, title: "看结果", hint: "系数与报告" }
] as const;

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

  const doneByStep: Record<number, boolean> = {
    1: Boolean(profile || file),
    2: flags.variables && flags.question,
    3: Boolean(recommendation) || flags.success,
    4: flags.success
  };

  const stepHint =
    activeStep === 1
      ? "下一步：研究设定"
      : activeStep === 2
        ? "下一步：选模型"
        : activeStep === 3
          ? "下一步：看结果"
          : "分析完成";

  return (
    <div className="flow-overview workflow-chrome">
      <div className="flow-overview-head">
        <h2>分析流程</h2>
        <span className="note">{stepHint}</span>
      </div>
      <div className="flow-step-grid">
        {STEPS.map((step) => {
          const active = activeStep === step.id;
          const done = !active && doneByStep[step.id];
          return (
            <button
              key={step.id}
              className={`flow-step${active ? " flow-step-active" : ""}${done ? " flow-step-done" : ""}`}
              type="button"
              disabled={isWorking}
              onClick={() => {
                if (!isWorking) onShowStep(step.id);
              }}
            >
              <span className="flow-step-index">{step.id}</span>
              <div className="flow-step-copy">
                <span className="flow-step-title">
                  <strong>{step.title}</strong>
                </span>
                <span>{step.hint}</span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
