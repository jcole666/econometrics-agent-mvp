import { describe, expect, it } from "vitest";

import {
  OFFLINE_DEMO_WARNING,
  buildOfflineDemoProfile,
  buildOfflineDemoRecommendation,
  buildOfflineDemoReport,
  buildOfflineDemoRun,
  createOfflineDemoFile,
  offlineDemoSupportedModel
} from "./offlineDemo";

describe("offlineDemo", () => {
  it("builds a 126-row synthetic panel profile", () => {
    const profile = buildOfflineDemoProfile();
    expect(profile.rows).toBe(126);
    expect(profile.columns_count).toBe(13);
    expect(profile.diagnostics?.panel_hint?.units).toBe(14);
    expect(createOfflineDemoFile().name).toContain("离线演示");
  });

  it("returns labeled mock results only for OLS / panel FE", () => {
    expect(offlineDemoSupportedModel("OLS")).toBe(true);
    expect(offlineDemoSupportedModel("RDD")).toBe(false);
    const run = buildOfflineDemoRun("OLS", ["数字经济发展指数", "宽带接入率"]);
    expect(run.success).toBe(true);
    expect(run.warnings[0]).toBe(OFFLINE_DEMO_WARNING);
    expect(run.results?.coefficients[0].coefficient).toBe(0.284);
    expect(buildOfflineDemoRecommendation().provider).toBe("offline-demo");
    expect(buildOfflineDemoReport("q", "y", ["x"], "OLS")).toContain(OFFLINE_DEMO_WARNING);
  });
});
