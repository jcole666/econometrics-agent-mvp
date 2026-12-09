import { describe, expect, it } from "vitest";

import {
  canEnterStep,
  primaryActionForStep,
  runSucceeded,
  variablesReady
} from "./workflowNavigation";

describe("workflowNavigation", () => {
  it("labels primary actions by step", () => {
    expect(primaryActionForStep(1, { profile: false, question: false, variables: false, success: false, report: false }).label).toBe(
      "读取数据"
    );
    expect(primaryActionForStep(2, { profile: true, question: true, variables: true, success: false, report: false })).toEqual({
      label: "确认设定",
      disabled: false
    });
    expect(primaryActionForStep(3, { profile: true, question: true, variables: false, success: false, report: false }).disabled).toBe(
      true
    );
    expect(primaryActionForStep(3, { profile: true, question: true, variables: true, success: false, report: false }).label).toBe(
      "运行模型"
    );
    expect(primaryActionForStep(4, { profile: true, question: true, variables: true, success: true, report: true }).label).toBe(
      "打开分析报告"
    );
  });

  it("gates later steps until prerequisites hold", () => {
    expect(canEnterStep(2, { profile: false, question: false, variables: false, success: false, report: false }).ok).toBe(false);
    expect(canEnterStep(3, { profile: true, question: false, variables: true, success: false, report: false }).ok).toBe(false);
    expect(canEnterStep(4, { profile: true, question: true, variables: true, success: false, report: false }).ok).toBe(false);
    expect(
      canEnterStep(4, { profile: true, question: true, variables: true, success: false, report: false }, { allowHistoryResult: true })
        .ok
    ).toBe(true);
  });

  it("requires both Y and X", () => {
    expect(variablesReady("创新指数", "")).toBe(false);
    expect(variablesReady("创新指数", "数字经济发展指数")).toBe(true);
    expect(runSucceeded({ success: true })).toBe(true);
    expect(runSucceeded({ success: false })).toBe(false);
  });
});
