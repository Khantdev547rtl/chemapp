export type QuestionType = 'TRUE_OR_FALSE' | 'FILL_IN_THE_BLANKS' | 'MULTIPLE_CHOICE';

export interface BaseQuestion {
  number: string;
  question: string;
  answer: string;
  options?: Record<string, string>;
  reason?: string;
  sourceLabel?: string;
  type?: QuestionType;
}

export interface QuestionSet {
  type: QuestionType;
  instruction: string;
  set?: number;
  questions: BaseQuestion[];
}

export interface KeyTerm {
  term: string;
  definition: string;
  chapter?: string;
}

export interface Section {
  section: string;
  title: string;
  note?: string;
  key_terms?: KeyTerm[];
  question_sets: QuestionSet[];
}

export interface Chapter {
  chapter: string;
  title: string;
  pages?: string;
  introduction?: string;
  key_terms?: KeyTerm[];
  sections?: Section[];
  question_sets?: QuestionSet[];
}

export interface QuizData {
  title: string;
  total_pages: number;
  chapters: Chapter[];
}

export interface MistakeRecord {
  id: string;
  chapter: string;
  type: QuestionType;
  question: BaseQuestion;
  userAnswer: string;
  wrongCount: number;
  updatedAt: string;
}
