import { BaseQuestion, QuestionType } from '@/types/quiz';

export interface SpacedRetryItem {
  id: string;
  chapter: string;
  type: QuestionType;
  question: BaseQuestion;
  dueAtTurn: number;
  reason: 'wrong' | 'skipped';
}

export interface MasteryEntry {
  correct: number;
  attempts: number;
  lastPracticed: string;
}

export type MasteryMap = Record<string, MasteryEntry>;

export interface ExamConfig {
  selectedChapters: string[];
  questionCount: number;
  durationMinutes: number;
  lockAfterSubmit: boolean;
}
