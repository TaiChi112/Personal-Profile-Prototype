import { describe, it, expect } from "bun:test";
import { AnalyticsRepository } from "@/lib/repositories/analytics.repository";

describe("AnalyticsRepository", () => {
  it("should instantiate class correctly", () => {
    const repo = new AnalyticsRepository();
    expect(repo).toBeInstanceOf(AnalyticsRepository);
  });

  it("should return safe empty metrics when quizScore model is archived", async () => {
    const result = await AnalyticsRepository.getDashboardMetrics();

    expect(result.scores).toEqual([]);
    expect(result.totalAttempts).toBe(0);
    expect(result.correctAttempts).toBe(0);
    expect(result.overallAccuracy).toBe(0);
  });
});
