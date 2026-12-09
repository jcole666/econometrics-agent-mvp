import { describe, expect, it } from "vitest";

import {
  OFFLINE_DEMO_OPTIONS,
  OFFLINE_DEMO_WARNING,
  buildOfflineDemoProfile,
  buildOfflineDemoRecommendation,
  buildOfflineDemoReport,
  buildOfflineDemoRun,
  createOfflineDemoFile,
  offlineDemoSupportedModel
} from "./offlineDemo";

describe("offlineDemo", () => {
  it("exposes three selectable demo packs", () => {
    expect(OFFLINE_DEMO_OPTIONS).toHaveLength(3);
    expect(OFFLINE_DEMO_OPTIONS.map((item) => item.id)).toEqual(["city-panel", "wage-ols", "school-rdd"]);
    expect(OFFLINE_DEMO_OPTIONS.every((item) => item.theme && item.model)).toBe(true);
  });

  it("builds a 126-row synthetic panel profile", () => {
    const profile = buildOfflineDemoProfile("city-panel");
    expect(profile.rows).toBe(126);
    expect(profile.columns_count).toBe(13);
    expect(profile.diagnostics?.panel_hint?.units).toBe(14);
    expect(createOfflineDemoFile("city-panel").name).toContain("城市面板");
  });

  it("builds wage and school demos with different shapes", () => {
    expect(buildOfflineDemoProfile("wage-ols").rows).toBe(120);
    expect(buildOfflineDemoRecommendation("wage-ols").model).toBe("OLS");
    expect(offlineDemoSupportedModel("OLS", "wage-ols")).toBe(true);
    expect(offlineDemoSupportedModel("RDD", "wage-ols")).toBe(false);

    expect(buildOfflineDemoProfile("school-rdd").rows).toBe(160);
    expect(buildOfflineDemoRecommendation("school-rdd").model).toBe("RDD");
    expect(offlineDemoSupportedModel("RDD", "school-rdd")).toBe(true);
    expect(createOfflineDemoFile("school-rdd").name).toContain("分数门槛");
  });

  it("returns labeled mock results", () => {
    const run = buildOfflineDemoRun("OLS", ["数字经济发展指数", "宽带接入率"], "city-panel");
    expect(run.success).toBe(true);
    expect(run.warnings[0]).toBe(OFFLINE_DEMO_WARNING);
    expect(run.results?.coefficients[0].coefficient).toBe(0.284);
    expect(buildOfflineDemoReport("q", "y", ["x"], "OLS", "city-panel")).toContain(OFFLINE_DEMO_WARNING);
  });
});
