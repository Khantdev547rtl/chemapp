'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  QuizData,
  Chapter,
  QuestionSet,
  QuestionType,
  BaseQuestion,
  KeyTerm,
  MistakeRecord,
} from '@/types/quiz';
import QuizEngine from '@/components/QuizEngine';
import FlashcardDeck from '@/components/FlashcardDeck';
import {
  BookOpen,
  ChevronRight,
  Layers,
  ListChecks,
  Sun,
  Moon,
  ArrowLeft,
  Search,
  X,
  Shuffle,
  AlertCircle,
  Trash2,
  CreditCard,
} from 'lucide-react';

interface ActiveQuiz {
  title: string;
  subtitle: string;
  type: QuestionType | 'MIXED';
  instruction: string;
  questions: BaseQuestion[];
}

type FilterMode = 'ALL' | QuestionType;
type MainTab = 'chapters' | 'terms' | 'mistakes';

const FILTER_OPTIONS: { id: FilterMode; label: string }[] = [
  { id: 'ALL', label: 'All Types' },
  { id: 'MULTIPLE_CHOICE', label: 'MCQ' },
  { id: 'FILL_IN_THE_BLANKS', label: 'Fill Blanks' },
  { id: 'TRUE_OR_FALSE', label: 'True / False' },
];

const MISTAKES_STORAGE_KEY = 'chem-g12-mistakes-v1';

function shuffleList<T>(list: T[]): T[] {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export default function Home() {
  const [data, setData] = useState<QuizData | null>(null);
  const [selectedChapter, setSelectedChapter] = useState<Chapter | null>(null);
  const [activeQuiz, setActiveQuiz] = useState<ActiveQuiz | null>(null);
  const [tab, setTab] = useState<MainTab>('chapters');
  const [termsView, setTermsView] = useState<'list' | 'flashcards'>('flashcards');
  const [filterType, setFilterType] = useState<FilterMode>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [mistakes, setMistakes] = useState<MistakeRecord[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = localStorage.getItem(MISTAKES_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as MistakeRecord[]) : [];
    } catch {
      return [];
    }
  });
  const [isDark, setIsDark] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    const saved = localStorage.getItem('ios-theme');
    return saved ? saved === 'dark' : true;
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    localStorage.setItem('ios-theme', isDark ? 'dark' : 'light');
  }, [isDark]);

  useEffect(() => {
    try {
      localStorage.setItem(MISTAKES_STORAGE_KEY, JSON.stringify(mistakes));
    } catch {
      // ignore storage quota errors
    }
  }, [mistakes]);

  useEffect(() => {
    let active = true;
    fetch('/data/questions.json')
      .then((res) => res.json())
      .then((json: QuizData) => {
        if (active) setData(json);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleRecordMistake = useCallback(
    (q: BaseQuestion, userAnswer: string, qType: QuestionType) => {
      const id = `${q.sourceLabel || 'chem'}-${qType}-${q.number}-${q.question.slice(0, 32)}`;
      setMistakes((prev) => {
        const existing = prev.find((m) => m.id === id);
        if (existing) {
          return prev.map((m) =>
            m.id === id
              ? {
                  ...m,
                  userAnswer,
                  wrongCount: m.wrongCount + 1,
                  updatedAt: new Date().toISOString(),
                }
              : m
          );
        }
        return [
          {
            id,
            chapter: q.sourceLabel || 'Chemistry',
            type: qType,
            question: { ...q, type: qType },
            userAnswer,
            wrongCount: 1,
            updatedAt: new Date().toISOString(),
          },
          ...prev,
        ];
      });
    },
    []
  );

  const formatType = (t: string) =>
    t.replace(/_/g, ' ').replace(/\b\w/g, (l) => l.toUpperCase());

  const getAllSetsForChapter = useCallback(
    (ch: Chapter): QuestionSet[] => {
      const direct = ch.question_sets || [];
      const fromSections = ch.sections?.flatMap((s) => s.question_sets) || [];
      const all = [...direct, ...fromSections];
      if (filterType === 'ALL') return all;
      return all.filter((qs) => qs.type === filterType);
    },
    [filterType]
  );

  const filteredChapters = useMemo(() => {
    if (!data) return [];
    const q = searchQuery.trim().toLowerCase();
    return data.chapters.filter((ch) => {
      const setsMatch = getAllSetsForChapter(ch).length > 0;
      if (!q) return setsMatch;
      const textMatch =
        ch.chapter.toLowerCase().includes(q) ||
        ch.title.toLowerCase().includes(q) ||
        (ch.introduction || '').toLowerCase().includes(q);
      return textMatch && setsMatch;
    });
  }, [data, searchQuery, getAllSetsForChapter]);

  const filteredTermGroups = useMemo(() => {
    if (!data) return [];
    const q = searchQuery.trim().toLowerCase();
    return data.chapters
      .map((ch) => {
        const terms: KeyTerm[] = [
          ...(ch.key_terms || []),
          ...(ch.sections?.flatMap((s) => s.key_terms || []) || []),
        ]
          .map((kt) => ({ ...kt, chapter: ch.chapter }))
          .filter((kt) => {
            if (!q) return true;
            return (
              kt.term.toLowerCase().includes(q) ||
              kt.definition.toLowerCase().includes(q) ||
              ch.title.toLowerCase().includes(q)
            );
          });
        return { chapter: ch, terms };
      })
      .filter((group) => group.terms.length > 0);
  }, [data, searchQuery]);

  const allFlattenedTerms = useMemo(
    () => filteredTermGroups.flatMap((g) => g.terms),
    [filteredTermGroups]
  );

  const startRandomDrill = (count: number, sourceChapters?: Chapter[]) => {
    if (!data) return;
    const pool: BaseQuestion[] = [];
    const targetChapters = sourceChapters && sourceChapters.length > 0 ? sourceChapters : data.chapters;

    targetChapters.forEach((ch) => {
      const sets = getAllSetsForChapter(ch);
      sets.forEach((qs) => {
        qs.questions.forEach((q) => {
          pool.push({
            ...q,
            type: qs.type,
            sourceLabel: ch.chapter,
          });
        });
      });
    });

    const picked = shuffleList(pool).slice(0, Math.min(count, pool.length));
    if (picked.length === 0) return;

    setActiveQuiz({
      title:
        sourceChapters && sourceChapters.length === 1
          ? `${sourceChapters[0].chapter} Random Drill`
          : 'Random Chemistry Mix',
      subtitle: `${picked.length} Questions • ${
        filterType === 'ALL' ? 'Mixed Types' : formatType(filterType)
      }`,
      type: filterType === 'ALL' ? 'MIXED' : filterType,
      instruction:
        'Randomized practice questions. Answers are checked automatically and missed items are saved.',
      questions: picked,
    });
  };

  const startMistakeDrill = () => {
    if (mistakes.length === 0) return;
    const qs: BaseQuestion[] = shuffleList(mistakes).map((m) => ({
      ...m.question,
      type: m.type,
      sourceLabel: m.chapter,
    }));
    setActiveQuiz({
      title: 'Mistake Review Drill',
      subtitle: `${qs.length} Saved Mistakes`,
      type: 'MIXED',
      instruction: 'Re-practice questions you previously answered incorrectly.',
      questions: qs,
    });
  };

  if (!data) {
    return (
      <div className="min-h-screen w-full flex items-center justify-center px-4">
        <div className="ios-glass px-6 py-4 rounded-full">
          <p className="text-sm font-medium text-[var(--ios-text-secondary)]">
            Loading Chemistry Bank...
          </p>
        </div>
      </div>
    );
  }

  if (activeQuiz) {
    return (
      <div className="min-h-screen w-full">
        <QuizEngine
          title={activeQuiz.title}
          subtitle={activeQuiz.subtitle}
          type={activeQuiz.type}
          instruction={activeQuiz.instruction}
          questions={activeQuiz.questions}
          onBack={() => setActiveQuiz(null)}
          onRecordMistake={handleRecordMistake}
        />
      </div>
    );
  }

  const totalQuestionSets = data.chapters.reduce(
    (sum, ch) =>
      sum +
      (ch.question_sets?.length || 0) +
      (ch.sections?.reduce((sAcc, s) => sAcc + s.question_sets.length, 0) || 0),
    0
  );

  const totalQuestions = data.chapters.reduce(
    (sum, ch) =>
      sum +
      (ch.question_sets?.reduce((qAcc, qs) => qAcc + qs.questions.length, 0) || 0) +
      (ch.sections?.reduce(
        (sAcc, s) =>
          sAcc + s.question_sets.reduce((qAcc, qs) => qAcc + qs.questions.length, 0),
        0
      ) || 0),
    0
  );

  return (
    <div className="min-h-screen w-full flex flex-col">
      {/* Sticky iOS Top Navigation Bar */}
      <header className="sticky top-0 z-40 w-full ios-glass border-x-0 border-t-0">
        <div className="max-w-6xl mx-auto px-3.5 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--ios-accent)] block leading-none mb-1">
              Grade 12 Objective Bank
            </span>
            <h1 className="text-lg sm:text-xl font-bold tracking-tight truncate leading-tight">
              Chemistry
            </h1>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <div className="hidden md:flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[var(--ios-card)] border border-[var(--ios-hairline)] text-xs font-medium text-[var(--ios-text-secondary)]">
              <span>{data.chapters.length} Chapters</span>
              <span className="opacity-40">•</span>
              <span>{totalQuestionSets} Sets</span>
              <span className="opacity-40">•</span>
              <span>{totalQuestions} Questions</span>
            </div>

            <button
              type="button"
              onClick={() => setIsDark((prev) => !prev)}
              aria-label="Toggle color mode"
              className="ios-surface ios-surface-interactive w-10 h-10 rounded-full flex items-center justify-center"
            >
              {isDark ? (
                <Sun className="w-4 h-4 text-[#FFD60A]" />
              ) : (
                <Moon className="w-4 h-4 text-[var(--ios-accent)]" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-3.5 sm:px-6 lg:px-8 pt-5 sm:pt-7 pb-36 ios-animate-in">
        {/* Search & Filter Bar */}
        {!selectedChapter && tab !== 'mistakes' && (
          <div className="space-y-3.5 mb-6 sm:mb-8">
            <div className="relative flex items-center">
              <Search className="w-4 h-4 text-[var(--ios-text-tertiary)] absolute left-4 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  tab === 'chapters'
                    ? 'Search chapters or topics...'
                    : 'Search chemistry terms or definitions...'
                }
                className="w-full pl-11 pr-10 py-3 rounded-2xl ios-surface text-sm text-[var(--ios-text)] placeholder-[var(--ios-text-tertiary)] focus:outline-none focus:border-[var(--ios-accent)] transition"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-3 p-1 rounded-full text-[var(--ios-text-tertiary)] hover:text-[var(--ios-text)] transition"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {tab === 'chapters' && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2 overflow-x-auto pb-1">
                  {FILTER_OPTIONS.map((opt) => {
                    const active = filterType === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setFilterType(opt.id)}
                        className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap active:scale-95 transition ${
                          active
                            ? 'bg-[var(--ios-accent)] text-[var(--ios-accent-text)] shadow-sm'
                            : 'ios-surface text-[var(--ios-text-secondary)] hover:text-[var(--ios-text)]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>

                {/* Quick Random Mix Buttons */}
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--ios-text-tertiary)]">
                    <Shuffle className="w-3.5 h-3.5 text-[var(--ios-accent)]" />
                    Random Mix:
                  </span>
                  {[10, 20, 30].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => startRandomDrill(n)}
                      className="px-3 py-1 rounded-full ios-surface ios-surface-interactive text-xs font-semibold"
                    >
                      {n}Q
                    </button>
                  ))}
                </div>
              </div>
            )}

            {tab === 'terms' && (
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex items-center p-1 rounded-full ios-surface">
                  <button
                    type="button"
                    onClick={() => setTermsView('flashcards')}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition ${
                      termsView === 'flashcards'
                        ? 'bg-[var(--ios-accent)] text-[var(--ios-accent-text)]'
                        : 'text-[var(--ios-text-secondary)]'
                    }`}
                  >
                    <CreditCard className="w-3.5 h-3.5" />
                    Flashcards
                  </button>
                  <button
                    type="button"
                    onClick={() => setTermsView('list')}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold transition ${
                      termsView === 'list'
                        ? 'bg-[var(--ios-accent)] text-[var(--ios-accent-text)]'
                        : 'text-[var(--ios-text-secondary)]'
                    }`}
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    List
                  </button>
                </div>
                <span className="text-xs text-[var(--ios-text-tertiary)]">
                  {allFlattenedTerms.length} terms
                </span>
              </div>
            )}
          </div>
        )}

        {/* CHAPTER LIST */}
        {tab === 'chapters' && !selectedChapter && (
          <>
            {filteredChapters.length === 0 ? (
              <div className="ios-surface p-8 text-center">
                <p className="text-sm font-medium text-[var(--ios-text-secondary)]">
                  No matching chapters or question sets found.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-4">
                {filteredChapters.map((ch, idx) => {
                  const visibleSets = getAllSetsForChapter(ch);
                  const questionCount = visibleSets.reduce(
                    (acc, qs) => acc + qs.questions.length,
                    0
                  );

                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setSelectedChapter(ch)}
                      className="w-full ios-surface ios-surface-interactive p-5 sm:p-6 text-left flex items-center justify-between gap-4 group"
                    >
                      <div className="min-w-0 space-y-1.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--ios-accent-soft)] text-[var(--ios-accent)]">
                            {ch.chapter}
                          </span>
                          {ch.pages && (
                            <span className="text-[11px] text-[var(--ios-text-tertiary)]">
                              p.{ch.pages}
                            </span>
                          )}
                        </div>
                        <h2 className="text-base sm:text-lg font-semibold leading-snug pt-0.5">
                          {ch.title}
                        </h2>
                        <p className="text-xs sm:text-sm text-[var(--ios-text-secondary)]">
                          {visibleSets.length} {visibleSets.length === 1 ? 'set' : 'sets'} •{' '}
                          {questionCount} questions
                        </p>
                      </div>

                      <div className="w-9 h-9 rounded-full bg-[var(--ios-bg)] border border-[var(--ios-hairline)] flex items-center justify-center shrink-0 group-hover:border-[var(--ios-accent)] transition">
                        <ChevronRight className="w-4 h-4 text-[var(--ios-text-tertiary)] group-hover:text-[var(--ios-accent)] group-hover:translate-x-0.5 transition" />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </>
        )}

        {/* CHAPTER DETAIL */}
        {tab === 'chapters' && selectedChapter && (
          <div className="space-y-6 ios-animate-in">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <button
                type="button"
                onClick={() => setSelectedChapter(null)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-full ios-glass text-sm font-medium text-[var(--ios-accent)] active:scale-95 transition"
              >
                <ArrowLeft className="w-4 h-4" />
                All Chapters
              </button>

              <button
                type="button"
                onClick={() => startRandomDrill(15, [selectedChapter])}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--ios-accent)] text-[var(--ios-accent-text)] text-xs sm:text-sm font-semibold active:scale-95 transition"
              >
                <Shuffle className="w-3.5 h-3.5" />
                Random 15Q Drill
              </button>
            </div>

            <div className="ios-surface p-5 sm:p-7">
              <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--ios-accent-soft)] text-[var(--ios-accent)] mb-2">
                {selectedChapter.chapter}
              </span>
              <h2 className="text-xl sm:text-2xl font-bold tracking-tight">
                {selectedChapter.title}
              </h2>
              {selectedChapter.introduction && (
                <p className="text-sm text-[var(--ios-text-secondary)] mt-3 leading-relaxed">
                  {selectedChapter.introduction}
                </p>
              )}
            </div>

            {selectedChapter.question_sets && selectedChapter.question_sets.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {selectedChapter.question_sets.map((qs, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() =>
                      setActiveQuiz({
                        title: selectedChapter.chapter,
                        subtitle: formatType(qs.type),
                        type: qs.type,
                        instruction: qs.instruction,
                        questions: qs.questions,
                      })
                    }
                    className="w-full ios-surface ios-surface-interactive p-4 sm:p-5 text-left flex items-center justify-between gap-3"
                  >
                    <div>
                      <p className="text-sm sm:text-base font-semibold">
                        {formatType(qs.type)} {qs.set ? `(Set ${qs.set})` : ''}
                      </p>
                      <p className="text-xs sm:text-sm text-[var(--ios-text-secondary)] mt-0.5">
                        {qs.questions.length} questions
                      </p>
                    </div>
                    <div className="w-9 h-9 rounded-full bg-[var(--ios-accent-soft)] flex items-center justify-center shrink-0">
                      <ListChecks className="w-4 h-4 text-[var(--ios-accent)]" />
                    </div>
                  </button>
                ))}
              </div>
            )}

            {selectedChapter.sections && selectedChapter.sections.length > 0 && (
              <div className="space-y-6">
                {selectedChapter.sections.map((sec, sIdx) => (
                  <div key={sIdx} className="space-y-3">
                    <div className="px-1">
                      <p className="text-xs font-semibold text-[var(--ios-text-tertiary)] uppercase tracking-wider">
                        {sec.section}
                      </p>
                      <h3 className="text-sm sm:text-base font-semibold">{sec.title}</h3>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                      {sec.question_sets.map((qs, qIdx) => (
                        <button
                          key={qIdx}
                          type="button"
                          onClick={() =>
                            setActiveQuiz({
                              title: `${selectedChapter.chapter} • ${sec.section}`,
                              subtitle: formatType(qs.type),
                              type: qs.type,
                              instruction: qs.instruction,
                              questions: qs.questions,
                            })
                          }
                          className="w-full ios-surface ios-surface-interactive p-4 sm:p-5 text-left flex items-center justify-between gap-3"
                        >
                          <div>
                            <p className="text-sm sm:text-base font-semibold">
                              {formatType(qs.type)}
                            </p>
                            <p className="text-xs sm:text-sm text-[var(--ios-text-secondary)] mt-0.5">
                              {qs.questions.length} questions
                            </p>
                          </div>
                          <div className="w-9 h-9 rounded-full bg-[var(--ios-accent-soft)] flex items-center justify-center shrink-0">
                            <ListChecks className="w-4 h-4 text-[var(--ios-accent)]" />
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* KEY TERMS / FLASHCARDS TAB */}
        {tab === 'terms' && termsView === 'flashcards' && (
          <FlashcardDeck terms={allFlattenedTerms} />
        )}

        {tab === 'terms' && termsView === 'list' && (
          <div className="space-y-7 ios-animate-in">
            {filteredTermGroups.length === 0 ? (
              <div className="ios-surface p-8 text-center">
                <p className="text-sm font-medium text-[var(--ios-text-secondary)]">
                  No matching key terms found.
                </p>
              </div>
            ) : (
              filteredTermGroups.map(({ chapter: ch, terms }, idx) => (
                <div key={idx} className="space-y-3">
                  <div className="flex items-center justify-between px-1">
                    <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--ios-text-tertiary)]">
                      {ch.chapter} — {ch.title}
                    </h2>
                    <span className="text-[11px] font-medium text-[var(--ios-text-tertiary)]">
                      {terms.length}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    {terms.map((kt, kIdx) => (
                      <div key={kIdx} className="ios-surface p-4 sm:p-5">
                        <p className="text-sm sm:text-base font-semibold text-[var(--ios-text)]">
                          {kt.term}
                        </p>
                        <p className="text-xs sm:text-sm text-[var(--ios-text-secondary)] mt-1.5 leading-relaxed">
                          {kt.definition}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* MISTAKES BANK TAB */}
        {tab === 'mistakes' && (
          <div className="space-y-5 ios-animate-in">
            <div className="ios-surface p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-lg sm:text-xl font-bold">Mistake Bank</h2>
                <p className="text-xs sm:text-sm text-[var(--ios-text-secondary)] mt-0.5">
                  {mistakes.length} {mistakes.length === 1 ? 'question' : 'questions'} saved from
                  incorrect attempts
                </p>
              </div>

              {mistakes.length > 0 && (
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={startMistakeDrill}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-[var(--ios-accent)] text-[var(--ios-accent-text)] text-xs sm:text-sm font-semibold active:scale-95 transition"
                  >
                    <Shuffle className="w-4 h-4" />
                    Practice All
                  </button>
                  <button
                    type="button"
                    onClick={() => setMistakes([])}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-full border border-[var(--ios-border)] text-xs sm:text-sm font-medium text-[var(--ios-text-secondary)] hover:text-[#FF3B30] transition"
                  >
                    <Trash2 className="w-4 h-4" />
                    Clear
                  </button>
                </div>
              )}
            </div>

            {mistakes.length === 0 ? (
              <div className="ios-surface p-8 text-center">
                <p className="text-sm font-medium text-[var(--ios-text-secondary)]">
                  No mistakes recorded yet. Any question you miss during a quiz will appear here.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {mistakes.map((m) => (
                  <div key={m.id} className="ios-surface p-4 sm:p-5 space-y-2">
                    <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[var(--ios-text-tertiary)]">
                      <span>{m.chapter}</span>
                      <span>Missed {m.wrongCount}x</span>
                    </div>
                    <p className="text-sm font-semibold leading-snug">{m.question.question}</p>
                    <p className="text-xs text-[#D70015] dark:text-[#FF453A]">
                      Last answer: {m.userAnswer}
                    </p>
                    <p className="text-xs text-[var(--ios-text-secondary)]">
                      Correct:{' '}
                      <span className="font-semibold text-[var(--ios-text)]">
                        {m.question.answer}
                      </span>
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Floating iOS Segmented Tab Switcher */}
      <div className="fixed bottom-16 sm:bottom-7 inset-x-0 flex justify-center px-3 z-50 pointer-events-none">
        <nav
          aria-label="Primary view switcher"
          className="pointer-events-auto relative ios-glass rounded-full p-1.5 grid grid-cols-3 w-full max-w-[360px] sm:max-w-[420px]"
        >
          <span
            aria-hidden="true"
            className={`absolute top-1.5 bottom-1.5 left-1.5 w-[calc((100%-12px)/3)] rounded-full bg-[var(--ios-accent)] shadow-sm transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              tab === 'terms'
                ? 'translate-x-full'
                : tab === 'mistakes'
                ? 'translate-x-[200%]'
                : 'translate-x-0'
            }`}
          />

          <button
            type="button"
            onClick={() => {
              setTab('chapters');
              setSelectedChapter(null);
            }}
            className={`relative z-10 flex items-center justify-center gap-1.5 py-2.5 rounded-full text-xs sm:text-sm font-semibold transition-colors duration-200 ${
              tab === 'chapters'
                ? 'text-[var(--ios-accent-text)]'
                : 'text-[var(--ios-text-secondary)] hover:text-[var(--ios-text)]'
            }`}
          >
            <Layers className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            <span>Chapters</span>
          </button>

          <button
            type="button"
            onClick={() => setTab('terms')}
            className={`relative z-10 flex items-center justify-center gap-1.5 py-2.5 rounded-full text-xs sm:text-sm font-semibold transition-colors duration-200 ${
              tab === 'terms'
                ? 'text-[var(--ios-accent-text)]'
                : 'text-[var(--ios-text-secondary)] hover:text-[var(--ios-text)]'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            <span>Cards</span>
          </button>

          <button
            type="button"
            onClick={() => setTab('mistakes')}
            className={`relative z-10 flex items-center justify-center gap-1.5 py-2.5 rounded-full text-xs sm:text-sm font-semibold transition-colors duration-200 ${
              tab === 'mistakes'
                ? 'text-[var(--ios-accent-text)]'
                : 'text-[var(--ios-text-secondary)] hover:text-[var(--ios-text)]'
            }`}
          >
            <AlertCircle className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            <span>Mistakes{mistakes.length > 0 ? ` (${mistakes.length})` : ''}</span>
          </button>
        </nav>
      </div>
    </div>
  );
}
