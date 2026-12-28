'use client';

import { useEffect, useMemo, useState } from 'react';
import { KeyTerm } from '@/types/quiz';
import ChemText from '@/components/ChemText';
import {
  RotateCw,
  Shuffle,
  ChevronLeft,
  ChevronRight,
  Check,
  Search,
  BookOpen,
  RotateCcw,
} from 'lucide-react';

export interface FlashcardEntry {
  uid: string;
  subject: 'Chemistry' | 'Physics';
  chapter: string;
  chapterNumber?: number;
  term: string;
  definition: string;
  formula?: string;
  symbols?: Record<string, string>;
  example?: string;
  notes?: string[];
  fm?: string[];
  am?: string[];
}

interface RawPhysicsDef {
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
}

interface RawPhysicsChapter {
  chapter: number;
  title: string;
  definitions: RawPhysicsDef[];
}

interface RawPhysicsFile {
  title?: string;
  by_chapter?: RawPhysicsChapter[];
}

interface FlashcardDeckProps {
  terms?: KeyTerm[];
  defaultSubject?: 'all' | 'physics' | 'chemistry';
}

const STORAGE_KEY = 'ttpt-flashcard-mastered-v2';

function flattenPhysicsChapters(chapters: RawPhysicsChapter[] = []): FlashcardEntry[] {
  const cards: FlashcardEntry[] = [];
  for (const ch of chapters) {
    const chLabel = `Chapter ${ch.chapter}: ${ch.title}`;
    for (const d of ch.definitions || []) {
      const extraNotes = [...(d.notes || [])];
      if (d.advantages?.length) {
        extraNotes.push(`Advantages: ${d.advantages.join(' | ')}`);
      }
      if (d.disadvantages?.length) {
        extraNotes.push(`Disadvantages: ${d.disadvantages.join(' | ')}`);
      }
      if (d.truth_table?.length) {
        extraNotes.push(
          `Truth table: ${d.truth_table.map((row) => JSON.stringify(row)).join(', ')}`
        );
      }

      cards.push({
        uid: `phy-${d.id}`,
        subject: 'Physics',
        chapter: chLabel,
        chapterNumber: ch.chapter,
        term: d.term,
        definition: d.definition || '',
        formula: d.formula,
        symbols: d.symbols && Object.keys(d.symbols).length > 0 ? d.symbols : undefined,
        example: d.example,
        notes: extraNotes.length > 0 ? extraNotes : undefined,
        fm: d.fm,
        am: d.am,
      });
    }
  }
  return cards;
}

export default function FlashcardDeck({
  terms = [],
  defaultSubject = 'all',
}: FlashcardDeckProps) {
  const [physicsChapters, setPhysicsChapters] = useState<RawPhysicsChapter[]>([]);
  const [subjectFilter, setSubjectFilter] = useState<'all' | 'physics' | 'chemistry'>(
    defaultSubject
  );
  const [selectedPhyChapter, setSelectedPhyChapter] = useState<number | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [customOrder, setCustomOrder] = useState<string[] | null>(null);
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState<boolean>(false);
  const [mastered, setMastered] = useState<string[]>([]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setMastered(parsed.filter((x): x is string => typeof x === 'string'));
        }
      }
    } catch {
      // ignore storage read errors
    }

    let cancelled = false;
    fetch('/data/physics2.json')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: RawPhysicsFile | null) => {
        if (!cancelled && data?.by_chapter && Array.isArray(data.by_chapter)) {
          setPhysicsChapters(data.by_chapter);
        }
      })
      .catch(() => {
        // ignore fetch errors if file is missing
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const serializedTerms = JSON.stringify(terms || []);
  const allCards = useMemo<FlashcardEntry[]>(() => {
    const parsedTerms: KeyTerm[] = JSON.parse(serializedTerms);
    const chemCards: FlashcardEntry[] = parsedTerms.map((t, idx) => ({
      uid: `chem-${idx}-${t.term}`,
      subject: 'Chemistry',
      chapter: t.chapter || 'Chemistry Key Term',
      term: t.term,
      definition: t.definition,
    }));

    const phyCards = flattenPhysicsChapters(physicsChapters);
    return [...phyCards, ...chemCards];
  }, [serializedTerms, physicsChapters]);

  const filteredDeck = useMemo<FlashcardEntry[]>(() => {
    const q = searchQuery.trim().toLowerCase();

    let list = allCards.filter((card) => {
      if (subjectFilter === 'physics' && card.subject !== 'Physics') return false;
      if (subjectFilter === 'chemistry' && card.subject !== 'Chemistry') return false;
      if (
        subjectFilter === 'physics' &&
        selectedPhyChapter !== 'all' &&
        card.chapterNumber !== selectedPhyChapter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        card.term.toLowerCase().includes(q) ||
        card.definition.toLowerCase().includes(q) ||
        card.chapter.toLowerCase().includes(q) ||
        (card.formula ?? '').toLowerCase().includes(q)
      );
    });

    if (customOrder && customOrder.length > 0) {
      const orderMap = new Map(customOrder.map((uid, i) => [uid, i]));
      list = [...list].sort(
        (a, b) => (orderMap.get(a.uid) ?? 99999) - (orderMap.get(b.uid) ?? 99999)
      );
    }

    return list;
  }, [allCards, subjectFilter, selectedPhyChapter, searchQuery, customOrder]);

  useEffect(() => {
    setIndex(0);
    setFlipped(false);
  }, [subjectFilter, selectedPhyChapter, searchQuery, customOrder]);

  const resetFilters = () => {
    setSubjectFilter('all');
    setSelectedPhyChapter('all');
    setSearchQuery('');
    setCustomOrder(null);
    setIndex(0);
    setFlipped(false);
  };

  if (filteredDeck.length === 0) {
    return (
      <div className="space-y-4 ios-animate-in">
        <div className="flex items-center justify-between gap-2 px-1">
          <span className="text-xs text-[var(--ios-text-secondary)]">
            Loaded cards: {allCards.length}
          </span>
          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full ios-surface ios-surface-interactive text-xs font-semibold text-[var(--ios-accent)]"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Filters
          </button>
        </div>
        <div className="ios-surface p-8 text-center">
          <p className="text-sm text-[var(--ios-text-secondary)]">
            No flashcards match your current filter.
          </p>
        </div>
      </div>
    );
  }

  const safeIndex = index < filteredDeck.length ? index : 0;
  const current = filteredDeck[safeIndex] || filteredDeck[0];
  const isMastered = mastered.includes(current.uid);
  const visibleMasteredCount = filteredDeck.filter((c) => mastered.includes(c.uid)).length;

  const handleShuffle = () => {
    const uids = filteredDeck.map((c) => c.uid);
    for (let i = uids.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [uids[i], uids[j]] = [uids[j], uids[i]];
    }
    setCustomOrder(uids);
    setIndex(0);
    setFlipped(false);
  };

  const toggleMastered = () => {
    const stampedAt = new Date().toISOString();
    setMastered((prev) => {
      const next = prev.includes(current.uid)
        ? prev.filter((id) => id !== current.uid)
        : [...prev, current.uid];
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        localStorage.setItem(`${STORAGE_KEY}-last-updated`, stampedAt);
      } catch {
        // ignore storage write errors
      }
      return next;
    });
  };

  const goTo = (nextIdx: number) => {
    const bounded = (nextIdx + filteredDeck.length) % filteredDeck.length;
    setIndex(bounded);
    setFlipped(false);
  };

  return (
    <div className="space-y-4 ios-animate-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-1">
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => {
              setSubjectFilter('all');
              setSelectedPhyChapter('all');
            }}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition ${
              subjectFilter === 'all'
                ? 'bg-[var(--ios-accent)] text-[var(--ios-accent-text)]'
                : 'ios-surface ios-surface-interactive text-[var(--ios-text-secondary)]'
            }`}
          >
            All ({allCards.length})
          </button>
          <button
            type="button"
            onClick={() => setSubjectFilter('physics')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition ${
              subjectFilter === 'physics'
                ? 'bg-[var(--ios-accent)] text-[var(--ios-accent-text)]'
                : 'ios-surface ios-surface-interactive text-[var(--ios-text-secondary)]'
            }`}
          >
            Physics ({allCards.filter((c) => c.subject === 'Physics').length})
          </button>
          <button
            type="button"
            onClick={() => {
              setSubjectFilter('chemistry');
              setSelectedPhyChapter('all');
            }}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition ${
              subjectFilter === 'chemistry'
                ? 'bg-[var(--ios-accent)] text-[var(--ios-accent-text)]'
                : 'ios-surface ios-surface-interactive text-[var(--ios-text-secondary)]'
            }`}
          >
            Chemistry ({allCards.filter((c) => c.subject === 'Chemistry').length})
          </button>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {subjectFilter === 'physics' && (
            <select
              aria-label="Select Physics Chapter"
              value={String(selectedPhyChapter)}
              onChange={(e) =>
                setSelectedPhyChapter(
                  e.target.value === 'all' ? 'all' : Number(e.target.value)
                )
              }
              className="rounded-full ios-surface px-3 py-1.5 text-xs font-medium text-[var(--ios-text)]"
            >
              <option value="all">All 13 Chapters</option>
              {physicsChapters.map((ch) => (
                <option key={ch.chapter} value={ch.chapter}>
                  Ch. {ch.chapter}: {ch.title}
                </option>
              ))}
            </select>
          )}

          <div className="relative flex-1 sm:w-48">
            <Search className="w-3.5 h-3.5 text-[var(--ios-text-tertiary)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search term / formula..."
              className="w-full pl-8 pr-3 py-1.5 rounded-full ios-surface text-xs text-[var(--ios-text)] placeholder:text-[var(--ios-text-tertiary)]"
            />
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 flex-wrap px-1">
        <div className="text-xs font-medium text-[var(--ios-text-secondary)]">
          Card <span className="font-semibold text-[var(--ios-text)]">{safeIndex + 1}</span> of{' '}
          {filteredDeck.length} •{' '}
          <span className="text-[var(--ios-accent)]">{visibleMasteredCount} mastered</span>
        </div>
        <div className="flex items-center gap-2">
          {customOrder && (
            <button
              type="button"
              onClick={() => setCustomOrder(null)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full ios-surface ios-surface-interactive text-xs font-medium text-[var(--ios-text-secondary)]"
            >
              <BookOpen className="w-3.5 h-3.5" />
              Default Order
            </button>
          )}
          <button
            type="button"
            onClick={handleShuffle}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full ios-surface ios-surface-interactive text-xs font-semibold"
          >
            <Shuffle className="w-3.5 h-3.5 text-[var(--ios-accent)]" />
            Shuffle
          </button>
          <button
            type="button"
            onClick={toggleMastered}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold active:scale-95 transition ${
              isMastered
                ? 'bg-[#34C759] text-white'
                : 'ios-surface ios-surface-interactive text-[var(--ios-text-secondary)]'
            }`}
          >
            <Check className="w-3.5 h-3.5" />
            {isMastered ? 'Mastered' : 'Mark Mastered'}
          </button>
        </div>
      </div>

      <div
        onClick={() => setFlipped((f) => !f)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setFlipped((f) => !f);
          }
        }}
        className="perspective-1000 w-full cursor-pointer select-none"
      >
        <div
          className={`grid grid-cols-1 w-full h-[290px] sm:h-[330px] transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] preserve-3d ${
            flipped ? 'rotate-y-180' : ''
          }`}
        >
          {/* Front Face */}
          <div className="col-start-1 row-start-1 backface-hidden w-full h-full ios-surface p-6 sm:p-9 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--ios-text-tertiary)]">
              <span>
                [{current.subject}] {current.chapter || 'Key Term'}
              </span>
              <span>Tap to flip</span>
            </div>
            <div className="my-auto py-4 text-center">
              <h3 className="text-xl sm:text-3xl font-bold tracking-tight">
                <ChemText text={current.term} />
              </h3>
            </div>
            <div className="flex items-center justify-end text-xs text-[var(--ios-accent)] font-medium gap-1">
              <RotateCw className="w-3.5 h-3.5" />
              <span>Definition</span>
            </div>
          </div>

          {/* Back Face */}
          <div className="col-start-1 row-start-1 backface-hidden rotate-y-180 w-full h-full ios-surface p-6 sm:p-9 flex flex-col justify-between gap-3 border-[var(--ios-accent)]/40">
            <div className="flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--ios-accent)]">
              <span>{current.subject} Definition</span>
              <span>Tap for term</span>
            </div>

            <div className="flex-1 my-1 space-y-3 overflow-y-auto pr-1">
              {current.definition && (
                <p className="text-sm sm:text-base font-medium leading-relaxed text-[var(--ios-text)]">
                  <ChemText text={current.definition} />
                </p>
              )}

              {current.formula && (
                <div className="rounded-2xl bg-black/25 px-3.5 py-2 font-mono text-xs sm:text-sm text-[var(--ios-accent)]">
                  Formula: {current.formula}
                </div>
              )}

              {current.symbols && (
                <p className="text-xs text-[var(--ios-text-secondary)]">
                  <span className="font-semibold text-[var(--ios-text)]">Symbols: </span>
                  {Object.entries(current.symbols)
                    .map(([k, v]) => `${k} = ${v}`)
                    .join(' • ')}
                </p>
              )}

              {current.example && (
                <p className="font-mono text-xs text-[var(--ios-text-secondary)]">
                  Example: {current.example}
                </p>
              )}

              {current.notes && current.notes.length > 0 && (
                <ul className="list-disc pl-4 space-y-1 text-xs text-[var(--ios-text-secondary)]">
                  {current.notes.map((n, i) => (
                    <li key={i}>{n}</li>
                  ))}
                </ul>
              )}

              {current.fm && current.am && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <div className="rounded-xl bg-black/20 p-2.5">
                    <div className="font-semibold text-[var(--ios-accent)] mb-1">FM</div>
                    <p className="text-[var(--ios-text-secondary)]">{current.fm.join(' • ')}</p>
                  </div>
                  <div className="rounded-xl bg-black/20 p-2.5">
                    <div className="font-semibold text-[var(--ios-accent)] mb-1">AM</div>
                    <p className="text-[var(--ios-text-secondary)]">{current.am.join(' • ')}</p>
                  </div>
                </div>
              )}
            </div>

            <div className="text-xs text-[var(--ios-text-tertiary)] truncate">
              <ChemText text={current.term} />
            </div>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between gap-3 pt-1">
        <button
          type="button"
          onClick={() => goTo(safeIndex - 1)}
          className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-5 py-3 rounded-full ios-surface ios-surface-interactive text-sm font-semibold"
        >
          <ChevronLeft className="w-4 h-4" />
          Previous
        </button>
        <button
          type="button"
          onClick={() => goTo(safeIndex + 1)}
          className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-5 py-3 rounded-full bg-[var(--ios-accent)] text-[var(--ios-accent-text)] text-sm font-semibold active:scale-95 transition"
        >
          Next
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
