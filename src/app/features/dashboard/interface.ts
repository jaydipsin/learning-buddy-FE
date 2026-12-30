export interface HistoricalComparison {
  year: number; booklet: string; appeared: number; source: string;
  percentile: [number, number] | null; rank: [number, number] | null;
}

interface StudyArea {
  subject?: string; topic: string; score: number; level?: 'topic' | 'subject';
  correct?: number; attempted?: number;
}

export interface IDashboardInitialState {
  isLoading: boolean;
  loadFailed: boolean;
  userName: string;
  blitz: {
    courseId: string;
    played: number;
    wins: number;
    draws: number;
    losses: number;
    accuracy: number | null;
    recent: { matchId: string; date: string; durationSeconds: number; outcome: 'win' | 'loss' | 'draw' | 'no-contest' }[];
  } | null;
  airRank: number | null;
  lastMockTestDetails: ILastMockTestDetails | null;
  comparison: (HistoricalComparison & { attemptId: string; date: string; title: string; marks: number }) | null;
  activeAttempt: { attemptId: string; title: string; expiresAt: number | null; status?: 'ready' | 'in-progress' } | null;
  coach: { source: 'groq' | 'study-rules'; note: string } | null;
  recommendations: { weakTopics: string[]; suggestedResources: string[]; nextSteps: string[] };
  strengthAreas: StudyArea[];
  needsImprovementAreas: StudyArea[];
  recentMockTests: {
    _id: string; date?: string | null; score?: number | null; percentile: number | null;
    mockTestType: string; mockTestLabel: string; reviewAvailable?: boolean; courseId?: string;
  }[];
  whatToDoNext: { action: string; details: string; tag: string; attemptId?: string; subject?: string }[];
}

export interface ILastMockTestDetails {
  attemptId?: string; reviewAvailable?: boolean; date?: string | null;
  scoreDetails: {
    score: number | null; marksObtained: number | null; totalMarks: number | null; percentile: number | null;
  };
  questionAnalysis: {
    totalQuestions: number; correctAnswers: number; wrongAnswers: number; unanswered?: number; accuracy?: number | null;
  };
  attemptDetails: { attempts: number; timeTaken: number | null; timeLimit: number | null };
  subjectWisePerformance: {
    subjectName: string; subjectId: string | null; score: number; marksObtained?: number;
    totalMarks?: number; attempted?: number; correct?: number; averageTimePerQuestion?: number | null;
  }[];
  mockRank: number | null;
}

export function comparisonRange(value: [number, number] | null | undefined): string {
  if (!value) return '—';
  const format = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 7 });
  return value[0] === value[1] ? format.format(value[0]) : value.map(n => format.format(n)).join('–');
}
