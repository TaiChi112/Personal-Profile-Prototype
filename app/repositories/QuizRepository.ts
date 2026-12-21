export interface QuizScore {
  id: string;
  question: string;
  isCorrect: boolean;
  userId?: string | null;
  sessionId?: string | null;
  createdAt: Date | string;
}

export class QuizRepository {
  async getMetrics(): Promise<{ totalAttempts: number; correctAttempts: number }> {
    return {
      totalAttempts: 0,
      correctAttempts: 0,
    };
  }

  public async getScores(): Promise<QuizScore[]> {
    return [];
  }

  public async saveScore(_data: {
    question: string;
    isCorrect: boolean;
    userId?: string | null;
    sessionId?: string | null;
  }): Promise<QuizScore | null> {
    void _data;
    return null;
  }
}
