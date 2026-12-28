export interface PhysicsFlashcardItem {
  id: string;
  chapter: number;
  chapterLabel: string;
  term: string;
  definition: string;
  formula?: string;
  symbols?: Record<string, string>;
  example?: string;
  notes?: string[];
  advantages?: string[];
  disadvantages?: string[];
  fm?: string[];
  am?: string[];
  truthTable?: Record<string, number | string>[];
  front: string;
  back: string;
}

export interface PhysicsChapterGroup {
  chapter: number;
  title: string;
  definitions: {
    id: string;
    term: string;
    definition?: string;
    formula?: string;
    symbols?: Record<string, string>;
    example?: string;
    notes?: string[];
    advantages?: string[];
    disadvantages?: string[];
    fm?: string[];
    am?: string[];
    truth_table?: Record<string, number | string>[];
  }[];
}

export interface PhysicsFlashcardDataset {
  title: string;
  source: string;
  total_chapters: number;
  total_flashcards: number;
  flashcards: PhysicsFlashcardItem[];
  by_chapter: PhysicsChapterGroup[];
}

import rawDataset from '../../public/data/physics2.json';

export const G12_PHYSICS_FLASHCARDS = rawDataset as unknown as PhysicsFlashcardDataset;

export function getFlashcardsByChapter(chapter: number | 'all'): PhysicsFlashcardItem[] {
  if (chapter === 'all') return G12_PHYSICS_FLASHCARDS.flashcards;
  return G12_PHYSICS_FLASHCARDS.flashcards.filter((card) => card.chapter === chapter);
}
