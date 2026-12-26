'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { QuizData, Chapter, QuestionSet, QuestionType } from '@/types/quiz';
import QuizEngine from '@/components/QuizEngine';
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
} from 'lucide-react';

interface ActiveQuiz {
  title: string;
  subtitle: string;
  set: QuestionSet;
}

type FilterMode = 'ALL' | QuestionType;

const FILTER_OPTIONS: { id: FilterMode; label: string }[] = [
  { id: 'ALL', label: 'All Types' },
  { id: 'MULTIPLE_CHOICE', label: 'MCQ' },
  { id: 'FILL_IN_THE_BLANKS', label: 'Fill Blanks' },
  { id: 'TRUE_OR_FALSE', label: 'True / False' },
];

export default function Home() {
  const [data, setData] = useState<QuizData | null>(null);
  const [selectedChapter, setSelectedChapter] = useState<Chapter | null>(null);
  const [activeQuiz, setActiveQuiz] = useState<ActiveQuiz | null>(null);
  const [tab, setTab] = useState<'chapters' | 'terms'>('chapters');
  const [filterType, setFilterType] = useState<FilterMode>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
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

  const toggleTheme = () => {
    setIsDark((prev) => !prev);
  };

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
        const terms = [
          ...(ch.key_terms || []),
          ...(ch.sections?.flatMap((s) => s.key_terms || []) || []),
        ].filter((kt) => {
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
          type={activeQuiz.set.type}
          instruction={activeQuiz.set.instruction}
          questions={activeQuiz.set.questions}
          onBack={() => setActiveQuiz(null)}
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
              onClick={toggleTheme}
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
        {!selectedChapter && (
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
                <span className="ml-auto text-xs text-[var(--ios-text-tertiary)] hidden sm:inline whitespace-nowrap">
                  {filteredChapters.length} shown • {data.total_pages} pages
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
            <button
              type="button"
              onClick={() => setSelectedChapter(null)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full ios-glass text-sm font-medium text-[var(--ios-accent)] active:scale-95 transition"
            >
              <ArrowLeft className="w-4 h-4" />
              All Chapters
            </button>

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
                        set: qs,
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
                              set: qs,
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

        {/* KEY TERMS TAB */}
        {tab === 'terms' && (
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
      </main>

      {/* Floating iOS Segmented Tab Switcher */}
      <div className="fixed bottom-5 sm:bottom-7 inset-x-0 flex justify-center px-4 z-50 pointer-events-none">
        <nav
          aria-label="Primary view switcher"
          className="pointer-events-auto relative ios-glass rounded-full p-1.5 flex items-center w-full max-w-[300px] sm:max-w-[330px]"
        >
          <span
            aria-hidden="true"
            className={`absolute top-1.5 bottom-1.5 left-1.5 w-[calc(50%-6px)] rounded-full bg-[var(--ios-accent)] shadow-sm transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
              tab === 'terms' ? 'translate-x-full' : 'translate-x-0'
            }`}
          />

          <button
            type="button"
            onClick={() => {
              setTab('chapters');
              setSelectedChapter(null);
            }}
            className={`relative z-10 flex-1 flex items-center justify-center gap-2 py-2.5 rounded-full text-xs sm:text-sm font-semibold transition-colors duration-200 ${
              tab === 'chapters'
                ? 'text-[var(--ios-accent-text)]'
                : 'text-[var(--ios-text-secondary)] hover:text-[var(--ios-text)]'
            }`}
          >
            <Layers className="w-4 h-4 shrink-0" />
            <span>Chapters</span>
          </button>

          <button
            type="button"
            onClick={() => setTab('terms')}
            className={`relative z-10 flex-1 flex items-center justify-center gap-2 py-2.5 rounded-full text-xs sm:text-sm font-semibold transition-colors duration-200 ${
              tab === 'terms'
                ? 'text-[var(--ios-accent-text)]'
                : 'text-[var(--ios-text-secondary)] hover:text-[var(--ios-text)]'
            }`}
          >
            <BookOpen className="w-4 h-4 shrink-0" />
            <span>Key Terms</span>
          </button>
        </nav>
      </div>
    </div>
  );
}
