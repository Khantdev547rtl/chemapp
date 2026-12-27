import { Chapter, QuestionType } from '@/types/quiz';
import { MasteryMap } from '@/types/study';

const DB_NAME = 'chem_g12_study_db';
const DB_VERSION = 2;
const STORE_SHARDS = 'chapter_shards';
const STORE_AI = 'ai_explanations';

const MASTERY_KEY = 'chem-g12-mastery-v1';
const BOOKMARKS_KEY = 'chem-g12-bookmarks-v1';
const MUTE_KEY = 'chem-g12-muted-v1';

function openStudyDB(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_SHARDS)) {
        db.createObjectStore(STORE_SHARDS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_AI)) {
        db.createObjectStore(STORE_AI, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
  });
}

export async function getCachedAiExplanation(key: string): Promise<string | null> {
  const db = await openStudyDB();
  if (!db) return null;
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_AI, 'readonly');
    const req = tx.objectStore(STORE_AI).get(key);
    req.onsuccess = () => resolve((req.result?.explanation as string) ?? null);
    req.onerror = () => resolve(null);
  });
}

export async function saveCachedAiExplanation(key: string, explanation: string): Promise<void> {
  const db = await openStudyDB();
  if (!db) return;
  const tx = db.transaction(STORE_AI, 'readwrite');
  tx.objectStore(STORE_AI).put({
    id: key,
    explanation,
    cachedAt: Date.now(),
  });
}

export async function cacheChapterShards(chapters: Chapter[]): Promise<void> {
  const db = await openStudyDB();
  if (!db) return;
  const tx = db.transaction(STORE_SHARDS, 'readwrite');
  const store = tx.objectStore(STORE_SHARDS);
  chapters.forEach((ch, idx) => {
    store.put({
      id: `shard-${idx}-${ch.chapter}`,
      chapter: ch,
      cachedAt: Date.now(),
    });
  });
}

export async function loadCachedChaptersFromIDB(): Promise<Chapter[]> {
  const db = await openStudyDB();
  if (!db) return [];
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_SHARDS, 'readonly');
    const req = tx.objectStore(STORE_SHARDS).getAll();
    req.onsuccess = () => {
      const rows = (req.result || []) as { chapter: Chapter }[];
      resolve(rows.map((r) => r.chapter));
    };
    req.onerror = () => resolve([]);
  });
}

export function loadMastery(): MasteryMap {
  if (typeof window === 'undefined') return {};
  try {
    return JSON.parse(localStorage.getItem(MASTERY_KEY) || '{}') as MasteryMap;
  } catch {
    return {};
  }
}

export function recordMasteryAttempt(
  chapter: string,
  type: QuestionType,
  isCorrect: boolean
): MasteryMap {
  const current = loadMastery();
  const key = `${chapter}::${type}`;
  const prev = current[key] || { correct: 0, attempts: 0, lastPracticed: '' };
  const updated: MasteryMap = {
    ...current,
    [key]: {
      correct: prev.correct + (isCorrect ? 1 : 0),
      attempts: prev.attempts + 1,
      lastPracticed: new Date().toISOString(),
    },
  };
  try {
    localStorage.setItem(MASTERY_KEY, JSON.stringify(updated));
  } catch {
    // ignore storage errors
  }
  return updated;
}

export function loadBookmarks(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    return JSON.parse(localStorage.getItem(BOOKMARKS_KEY) || '[]') as string[];
  } catch {
    return [];
  }
}

export function toggleBookmarkId(id: string): string[] {
  const current = loadBookmarks();
  const next = current.includes(id) ? current.filter((x) => x !== id) : [id, ...current];
  try {
    localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return next;
}

export function loadMutedPref(): boolean {
  if (typeof window === 'undefined') return false;
  return localStorage.getItem(MUTE_KEY) === '1';
}

export function saveMutedPref(muted: boolean): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
}
