/** 四步主路径的底部主按钮与前置条件（对齐前端修正包说明）。 */

export type WorkflowFlags = {
  profile: boolean;
  question: boolean;
  variables: boolean;
  success: boolean;
  report: boolean;
};

export type PrimaryAction = {
  label: string;
  disabled: boolean;
};

export function primaryActionForStep(step: number, flags: WorkflowFlags): PrimaryAction {
  if (step === 1) {
    return { label: flags.profile ? "继续：明确研究问题" : "读取数据", disabled: false };
  }
  if (step === 2) {
    return {
      label: "确认研究设定",
      disabled: !flags.profile || !flags.question || !flags.variables
    };
  }
  if (step === 3) {
    return {
      label: "确认方案并运行",
      disabled: !flags.profile || !flags.question || !flags.variables
    };
  }
  return {
    label: flags.report ? "打开分析报告" : "生成分析报告",
    disabled: !flags.success
  };
}

export function canEnterStep(
  target: number,
  flags: WorkflowFlags,
  options?: { allowHistoryResult?: boolean }
): { ok: boolean; reason?: string } {
  if (target <= 1) return { ok: true };
  if (!flags.profile) {
    return { ok: false, reason: "请先导入并读取数据。" };
  }
  if (target === 2) return { ok: true };
  if (!flags.question || !flags.variables) {
    return { ok: false, reason: "请先确认研究问题与 Y / X。" };
  }
  if (target === 3) return { ok: true };
  if (options?.allowHistoryResult) return { ok: true };
  if (!flags.success) {
    return { ok: false, reason: "请先成功运行模型后再查看结果。" };
  }
  return { ok: true };
}

export function variablesReady(dependent: string, independent: string): boolean {
  return dependent.trim().length > 0 && independent.split(",").some((part) => part.trim().length > 0);
}

export function runSucceeded(result: { success?: boolean } | null | undefined): boolean {
  return result?.success === true;
}
