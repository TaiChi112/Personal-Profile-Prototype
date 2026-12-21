export interface QuizScoreRecord {
  id: string;
  question: string;
  isCorrect: boolean;
  createdAt: Date | string;
}

export interface AnalyticsDashboardMetrics {
  scores: QuizScoreRecord[];
  totalAttempts: number;
  correctAttempts: number;
  overallAccuracy: number;
}

export class AnalyticsRepository {
  static async getDashboardMetrics(): Promise<AnalyticsDashboardMetrics> {
    return {
      scores: [],
      totalAttempts: 0,
      correctAttempts: 0,
      overallAccuracy: 0,
    };
  }
}
