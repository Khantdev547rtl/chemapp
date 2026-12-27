'use client';

import { useState, useMemo, useEffect, useRef } from 'react';
import { BaseQuestion, QuestionType } from '@/types/quiz';
import { gradeAnswerSmart } from '@/lib/grading';
import { playFeedbackTone } from '@/lib/sound';
import { getCachedAiExplanation, saveCachedAiExplanation } from '@/lib/storage';
import ChemText from '@/components/ChemText';
import {
  ArrowLeft,
  CheckCircle2,
  XCircle,
  ChevronRight,
  RotateCcw,
  Star,
  Flag,
  SkipForward,
  Clock,
  Check,
  Sparkles,
} from 'lucide-react';

interface QuizEngineProps {
  title: string;
  subtitle: string;
  type: QuestionType | 'MIXED';
  instruction: string;
  questions: BaseQuestion[];
  onBack: () => void;
  onRecordMistake?: (q: BaseQuestion, userAnswer: string, qType: QuestionType) => void;
  onRecordAttempt?: (chapter: string, qType: QuestionType, ok: boolean) => void;
  bookmarkedIds?: string[];
  onToggleBookmark?: (id: string) => void;
  muted?: boolean;
  durationMinutes?: number;
  lockAfterSubmit?: boolean;
}

function resolveQuestionType(fallbackType: QuestionType | 'MIXED', q: BaseQuestion): QuestionType {
  if (q.type) return q.type;
  if (fallbackType !== 'MIXED') return fallbackType;
  if (q.options) return 'MULTIPLE_CHOICE';
  const upper = (q.answer || '').trim().toUpperCase();
  if (upper === 'TRUE' || upper === 'FALSE' || upper === 'TRUE/FALSE') return 'TRUE_OR_FALSE';
  return 'FILL_IN_THE_BLANKS';
}

export function getQuestionKey(q: BaseQuestion, qType: QuestionType): string {
  return `${q.sourceLabel || 'chem'}::${qType}::${q.number}::${q.question.slice(0, 36)}`;
}

export default function QuizEngine({
  title,
  subtitle,
  type,
  instruction,
  questions,
  onBack,
  onRecordMistake,
  onRecordAttempt,
  bookmarkedIds = [],
  onToggleBookmark,
  muted = false,
  durationMinutes,
  lockAfterSubmit = false,
}: QuizEngineProps) {
  const [queue, setQueue] = useState<BaseQuestion[]>(questions);
  const [spacedPool, setSpacedPool] = useState<{ q: BaseQuestion; dueTurn: number }[]>([]);
  const [turn, setTurn] = useState(0);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [userAnswer, setUserAnswer] = useState('');
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [overriddenCorrect, setOverriddenCorrect] = useState(false);
  const [nearTypo, setNearTypo] = useState(false);
  const [aiExplanation, setAiExplanation] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);
  const [flaggedIds, setFlaggedIds] = useState<string[]>([]);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(
    durationMinutes && durationMinutes > 0 ? durationMinutes * 60 : null
  );
  const [history, setHistory] = useState<
    { q: BaseQuestion; user: string; ok: boolean; skipped?: boolean }[]
  >([]);

  const currentQ = queue[currentIndex];
  const activeType: QuestionType = currentQ ? resolveQuestionType(type, currentQ) : 'MULTIPLE_CHOICE';
  const qKey = currentQ ? getQuestionKey(currentQ, activeType) : '';
  const isBookmarked = qKey ? bookmarkedIds.includes(qKey) : false;
  const isFlagged = qKey ? flaggedIds.includes(qKey) : false;
  const isLocked = isSubmitted && lockAfterSubmit;

  const progress =
    queue.length > 0 ? ((currentIndex + (isSubmitted ? 1 : 0)) / queue.length) * 100 : 0;

  useEffect(() => {
    if (secondsLeft === null || finished || secondsLeft <= 0) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((s) => {
        if (s === null) return null;
        if (s <= 1) {
          setFinished(true);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [secondsLeft, finished]);

  const baseCorrect = useMemo(() => {
    if (!isSubmitted || !currentQ) return false;
    const given = activeType === 'FILL_IN_THE_BLANKS' ? userAnswer : selectedOption || '';
    return gradeAnswerSmart(activeType, currentQ.answer, given).isMatch;
  }, [isSubmitted, currentQ, activeType, userAnswer, selectedOption]);

  const isCorrect = baseCorrect || overriddenCorrect;

  const fetchShortReason = async (q: BaseQuestion, given: string, qType: QuestionType) => {
    const cacheKey = `en-3-4lines-v3::${getQuestionKey(q, qType)}::${given.trim().toLowerCase()}`;
    setAiLoading(true);
    setAiExplanation(null);

    try {
      const cached = await getCachedAiExplanation(cacheKey);
      if (cached) {
        setAiExplanation(cached);
        setAiLoading(false);
        return;
      }

      const res = await fetch('/api/explain', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: q.question,
          userAnswer: given,
          correctAnswer: q.answer,
          chapter: q.sourceLabel || title,
        }),
      });
      const data = await res.json();
      const note = data.explanation || data.error || 'Could not load reason.';
      setAiExplanation(note);
      if (data.explanation) {
        await saveCachedAiExplanation(cacheKey, data.explanation);
      }
    } catch {
      setAiExplanation('Offline or network error while fetching note.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleCheck = (overrideVal?: string) => {
    if (!currentQ || isSubmitted) return;
    const val =
      overrideVal !== undefined
        ? overrideVal
        : activeType === 'FILL_IN_THE_BLANKS'
        ? userAnswer
        : selectedOption || '';
    if (!val.trim()) return;

    if (overrideVal !== undefined) setSelectedOption(overrideVal);
    const graded = gradeAnswerSmart(activeType, currentQ.answer, val);
    setNearTypo(graded.nearTypo);
    setOverriddenCorrect(false);
    setIsSubmitted(true);

    const chLabel = currentQ.sourceLabel || title;
    if (graded.isMatch) {
      setScore((s) => s + 1);
      playFeedbackTone('correct', muted);
      onRecordAttempt?.(chLabel, activeType, true);
    } else {
      playFeedbackTone('wrong', muted);
      onRecordMistake?.(currentQ, val, activeType);
      onRecordAttempt?.(chLabel, activeType, false);
      setSpacedPool((pool) => [
        ...pool,
        { q: { ...currentQ, type: activeType }, dueTurn: turn + 3 },
      ]);
      // Automatically fetch short cached Chemistry reason on wrong answer
      void fetchShortReason(currentQ, val, activeType);
    }
    setHistory((h) => [...h, { q: currentQ, user: val, ok: graded.isMatch }]);
  };

  const handleOverrideCorrect = () => {
    if (!isSubmitted || isCorrect || !currentQ) return;
    setOverriddenCorrect(true);
    setScore((s) => s + 1);
    playFeedbackTone('correct', muted);
    setHistory((h) => {
      const next = [...h];
      if (next.length > 0) next[next.length - 1] = { ...next[next.length - 1], ok: true };
      return next;
    });
  };

  const handleNext = () => {
    const nextTurn = turn + 1;
    setTurn(nextTurn);

    const dueItems = spacedPool.filter((item) => item.dueTurn <= nextTurn).map((item) => item.q);
    const remainingPool = spacedPool.filter((item) => item.dueTurn > nextTurn);

    if (dueItems.length > 0) {
      setSpacedPool(remainingPool);
      setQueue((prev) => {
        const before = prev.slice(0, currentIndex + 1);
        const after = prev.slice(currentIndex + 1);
        return [...before, ...dueItems, ...after];
      });
    }

    if (currentIndex + 1 < queue.length + dueItems.length) {
      setCurrentIndex((i) => i + 1);
      setUserAnswer('');
      setSelectedOption(null);
      setIsSubmitted(false);
      setOverriddenCorrect(false);
      setNearTypo(false);
      setAiExplanation(null);
      setAiLoading(false);
      playFeedbackTone('click', muted);
    } else {
      setFinished(true);
    }
  };

  const handleSkip = () => {
    if (!currentQ || isSubmitted) return;
    playFeedbackTone('skip', muted);
    // Memorize skipped question in Mistake Bank for future mistake practice
    onRecordMistake?.(currentQ, '[Skipped]', activeType);
    onRecordAttempt?.(currentQ.sourceLabel || title, activeType, false);
    setSpacedPool((pool) => [
      ...pool,
      { q: { ...currentQ, type: activeType }, dueTurn: turn + 2 },
    ]);
    setHistory((h) => [...h, { q: currentQ, user: '[Skipped]', ok: false, skipped: true }]);
    handleNext();
  };

  const toggleFlag = () => {
    if (!qKey) return;
    setFlaggedIds((prev) =>
      prev.includes(qKey) ? prev.filter((x) => x !== qKey) : [...prev, qKey]
    );
  };

  const handlersRef = useRef({ handleCheck, handleSkip, handleNext });
  useEffect(() => {
    handlersRef.current = { handleCheck, handleSkip, handleNext };
  });

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (finished || !currentQ) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      const key = e.key.toUpperCase();
      if (!isSubmitted) {
        if (activeType === 'TRUE_OR_FALSE') {
          if (key === '1') handlersRef.current.handleCheck('TRUE');
          if (key === '2') handlersRef.current.handleCheck('FALSE');
        }
        if (activeType === 'MULTIPLE_CHOICE' && currentQ.options) {
          const keys = Object.keys(currentQ.options);
          if (['A', 'B', 'C', 'D'].includes(key) && keys.includes(key)) {
            handlersRef.current.handleCheck(key);
          }
        }
        if (key === 'S') {
          e.preventDefault();
          handlersRef.current.handleSkip();
        }
      } else if (key === 'ENTER') {
        e.preventDefault();
        handlersRef.current.handleNext();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [finished, currentQ, isSubmitted, activeType]);

  const handleRestart = () => {
    setQueue(questions);
    setSpacedPool([]);
    setTurn(0);
    setCurrentIndex(0);
    setUserAnswer('');
    setSelectedOption(null);
    setIsSubmitted(false);
    setOverriddenCorrect(false);
    setNearTypo(false);
    setAiExplanation(null);
    setAiLoading(false);
    setScore(0);
    setFinished(false);
    setHistory([]);
    if (durationMinutes && durationMinutes > 0) setSecondsLeft(durationMinutes * 60);
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  if (!currentQ) {
    return (
      <div className="w-full max-w-4xl mx-auto px-3 sm:px-6 lg:px-8 py-8 ios-animate-in">
        <div className="ios-surface p-6 sm:p-8 text-center space-y-4">
          <p className="text-sm text-[var(--ios-text-secondary)]">No questions found in this set.</p>
          <button
            type="button"
            onClick={onBack}
            className="px-5 py-2.5 rounded-full bg-[var(--ios-accent)] text-[var(--ios-accent-text)] text-xs font-semibold active:scale-95 transition"
          >
            Back to Chapters
          </button>
        </div>
      </div>
    );
  }

  if (finished) {
    const percentage = Math.round((score / Math.max(1, queue.length)) * 100);
    return (
      <div className="w-full max-w-4xl mx-auto px-3 sm:px-6 lg:px-8 py-6 pb-28 ios-animate-in">
        <div className="ios-surface p-6 sm:p-10 text-center">
          <p className="text-xs font-semibold uppercase tracking-widest text-[var(--ios-accent)] mb-2">
            {title}
          </p>
          <h2 className="text-4xl sm:text-5xl font-bold tracking-tight mb-2">{percentage}%</h2>
          <p className="text-sm text-[var(--ios-text-secondary)] mb-8">
            You answered {score} out of {queue.length} correctly.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3 mb-8">
            <button
              type="button"
              onClick={handleRestart}
              className="flex items-center gap-2 px-6 py-3 rounded-full bg-[var(--ios-accent)] text-[var(--ios-accent-text)] font-semibold text-sm active:scale-95 transition"
            >
              <RotateCcw className="w-4 h-4" /> Retry
            </button>
            <button
              type="button"
              onClick={onBack}
              className="px-6 py-3 rounded-full border border-[var(--ios-border)] bg-[var(--ios-card)] font-semibold text-sm active:scale-95 transition"
            >
              Back to Chapters
            </button>
          </div>

          <div className="text-left space-y-3 border-t border-[var(--ios-hairline)] pt-6">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--ios-text-tertiary)] mb-3">
              Answer Review
            </h3>
            {history.map((item, idx) => (
              <div
                key={idx}
                className="p-4 ios-squircle border border-[var(--ios-hairline)] bg-[var(--ios-bg)]/60"
              >
                <div className="flex items-start justify-between gap-3">
                  <p className="text-sm font-medium leading-relaxed">
                    <span className="text-[var(--ios-text-tertiary)] mr-2">{item.q.number}.</span>
                    <ChemText text={item.q.question} />
                  </p>
                  {item.ok ? (
                    <CheckCircle2 className="w-4 h-4 text-[#34C759] dark:text-[#30D158] shrink-0 mt-0.5" />
                  ) : (
                    <XCircle className="w-4 h-4 text-[#FF3B30] dark:text-[#FF453A] shrink-0 mt-0.5" />
                  )}
                </div>
                <div className="mt-2 text-xs space-y-1">
                  {!item.ok && (
                    <p className="text-[#FF3B30] dark:text-[#FF453A] font-medium">
                      Your answer: {item.user}
                    </p>
                  )}
                  <p className="text-[var(--ios-text-secondary)]">
                    Correct:{' '}
                    <span className="font-semibold text-[var(--ios-text)]">
                      <ChemText text={item.q.answer} />
                    </span>
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-4xl mx-auto px-3 sm:px-6 lg:px-8 py-5 pb-32 ios-animate-in">
      <div className="flex items-center justify-between gap-2 mb-5">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full ios-glass text-sm font-medium text-[var(--ios-accent)] active:scale-95 transition"
        >
          <ArrowLeft className="w-4 h-4" /> Back
        </button>

        <div className="flex items-center gap-2">
          {secondsLeft !== null && (
            <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full ios-surface text-xs font-semibold text-[var(--ios-accent)]">
              <Clock className="w-3.5 h-3.5" />
              {formatTimer(secondsLeft)}
            </span>
          )}
          <div className="text-right">
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--ios-text-tertiary)]">
              {title}
            </p>
            <p className="text-xs font-medium text-[var(--ios-text-secondary)]">{subtitle}</p>
          </div>
        </div>
      </div>

      <div className="w-full h-1.5 bg-[var(--ios-hairline)] rounded-full overflow-hidden mb-6">
        <div
          className="h-full bg-[var(--ios-accent)] rounded-full transition-all duration-300 ease-out"
          style={{ width: `${progress}%` }}
        />
      </div>

      <div className="ios-surface p-5 sm:p-8 lg:p-10">
        <div className="flex items-center justify-between gap-2 text-xs font-medium text-[var(--ios-text-tertiary)] mb-4 flex-wrap">
          <span>
            Question {currentIndex + 1} of {queue.length}
            {currentQ.sourceLabel ? ` • ${currentQ.sourceLabel}` : ''}
          </span>

          <div className="flex items-center gap-2">
            {onToggleBookmark && (
              <button
                type="button"
                onClick={() => onToggleBookmark(qKey)}
                aria-label="Bookmark question"
                className={`px-2.5 py-1 rounded-full border text-xs font-semibold inline-flex items-center gap-1 transition ${
                  isBookmarked
                    ? 'border-[#FF9F0A] bg-[#FF9F0A]/15 text-[#FF9F0A]'
                    : 'border-[var(--ios-hairline)] bg-[var(--ios-bg)] text-[var(--ios-text-secondary)]'
                }`}
              >
                <Star className="w-3.5 h-3.5" />
                {isBookmarked ? 'Saved' : 'Save'}
              </button>
            )}

            <button
              type="button"
              onClick={toggleFlag}
              className={`px-2.5 py-1 rounded-full border text-xs font-semibold inline-flex items-center gap-1 transition ${
                isFlagged
                  ? 'border-[var(--ios-accent)] bg-[var(--ios-accent-soft)] text-[var(--ios-accent)]'
                  : 'border-[var(--ios-hairline)] bg-[var(--ios-bg)] text-[var(--ios-text-secondary)]'
              }`}
            >
              <Flag className="w-3.5 h-3.5" />
              {isFlagged ? 'Flagged' : 'Flag'}
            </button>

            <span className="px-2.5 py-1 rounded-full bg-[var(--ios-bg)] border border-[var(--ios-hairline)] text-[var(--ios-text-secondary)]">
              Score: {score}
            </span>
          </div>
        </div>

        <p className="text-xs sm:text-sm text-[var(--ios-text-secondary)] mb-5 border-l-2 border-[var(--ios-accent)] pl-3">
          <ChemText text={instruction} />
        </p>

        <h2 className="text-lg sm:text-2xl font-semibold leading-snug tracking-tight mb-7">
          <span className="text-[var(--ios-text-tertiary)] mr-2">{currentQ.number}.</span>
          <ChemText text={currentQ.question} />
        </h2>

        {activeType === 'TRUE_OR_FALSE' && (
          <div className="grid grid-cols-2 gap-3 sm:gap-4">
            {['TRUE', 'FALSE'].map((opt, i) => {
              const active = selectedOption === opt;
              let btnStyle =
                'border-[var(--ios-border)] bg-[var(--ios-bg)]/60 hover:bg-[var(--ios-card-hover)]';
              if (isSubmitted) {
                if (currentQ.answer.toUpperCase().includes(opt)) {
                  btnStyle =
                    'border-[#34C759]/60 bg-[#34C759]/15 text-[#248A3D] dark:text-[#30D158]';
                } else if (active) {
                  btnStyle =
                    'border-[#FF3B30]/60 bg-[#FF3B30]/15 text-[#D70015] dark:text-[#FF453A]';
                } else {
                  btnStyle = 'border-[var(--ios-hairline)] opacity-45';
                }
              } else if (active) {
                btnStyle =
                  'border-[var(--ios-accent)] bg-[var(--ios-accent)] text-[var(--ios-accent-text)]';
              }
              return (
                <button
                  key={opt}
                  type="button"
                  disabled={isSubmitted || isLocked}
                  onClick={() => handleCheck(opt)}
                  className={`py-4 px-4 ios-squircle border font-semibold text-sm tracking-wide active:scale-[0.98] transition flex items-center justify-center gap-2 ${btnStyle}`}
                >
                  <span className="text-[11px] opacity-60">[{i + 1}]</span>
                  <span>{opt}</span>
                </button>
              );
            })}
          </div>
        )}

        {activeType === 'MULTIPLE_CHOICE' && currentQ.options && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {Object.entries(currentQ.options).map(([key, label]) => {
              const active = selectedOption === key;
              let btnStyle =
                'border-[var(--ios-border)] bg-[var(--ios-bg)]/60 hover:bg-[var(--ios-card-hover)]';
              if (isSubmitted) {
                if (currentQ.answer.includes(key)) {
                  btnStyle =
                    'border-[#34C759]/60 bg-[#34C759]/15 text-[#248A3D] dark:text-[#30D158]';
                } else if (active) {
                  btnStyle =
                    'border-[#FF3B30]/60 bg-[#FF3B30]/15 text-[#D70015] dark:text-[#FF453A]';
                } else {
                  btnStyle = 'border-[var(--ios-hairline)] opacity-45';
                }
              } else if (active) {
                btnStyle = 'border-[var(--ios-accent)] bg-[var(--ios-accent)]/12';
              }
              return (
                <button
                  key={key}
                  type="button"
                  disabled={isSubmitted || isLocked}
                  onClick={() => handleCheck(key)}
                  className={`w-full text-left p-4 ios-squircle border flex items-center gap-3.5 active:scale-[0.985] transition ${btnStyle}`}
                >
                  <span className="w-7 h-7 rounded-full border border-[var(--ios-border)] bg-[var(--ios-card)] flex items-center justify-center text-xs font-semibold shrink-0">
                    {key}
                  </span>
                  <span className="text-sm font-medium leading-snug">
                    <ChemText text={label} />
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {activeType === 'FILL_IN_THE_BLANKS' && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!isSubmitted) handleCheck();
              else handleNext();
            }}
            className="space-y-4"
          >
            <input
              type="text"
              value={userAnswer}
              onChange={(e) => setUserAnswer(e.target.value)}
              disabled={isSubmitted || isLocked}
              placeholder="Type your answer..."
              className="w-full px-4 py-3.5 ios-squircle bg-[var(--ios-bg)] border border-[var(--ios-border)] text-[var(--ios-text)] placeholder-[var(--ios-text-tertiary)] focus:outline-none focus:border-[var(--ios-accent)] transition text-sm sm:text-base"
              autoFocus
            />
            {!isSubmitted && (
              <button
                type="submit"
                className="w-full sm:w-auto px-7 py-3.5 rounded-full bg-[var(--ios-accent)] text-[var(--ios-accent-text)] font-semibold text-sm active:scale-[0.98] transition"
              >
                Check Answer
              </button>
            )}
          </form>
        )}

        {!isSubmitted && (
          <div className="mt-5 flex items-center justify-between text-xs text-[var(--ios-text-tertiary)]">
            <span>Shortcuts: 1/2 True-False • A-D MCQ • S Skip (saved to Mistakes) • Enter Next</span>
            <button
              type="button"
              onClick={handleSkip}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-[var(--ios-hairline)] text-[var(--ios-text-secondary)] hover:text-[var(--ios-text)] transition"
            >
              <SkipForward className="w-3.5 h-3.5" />
              Skip
            </button>
          </div>
        )}

        {isSubmitted && (
          <div
            className={`mt-6 p-4 ios-squircle border ios-animate-in ${
              isCorrect
                ? 'border-[#34C759]/40 bg-[#34C759]/12'
                : 'border-[#FF3B30]/40 bg-[#FF3B30]/12'
            }`}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p
                  className={`text-sm font-semibold ${
                    isCorrect
                      ? 'text-[#248A3D] dark:text-[#30D158]'
                      : 'text-[#D70015] dark:text-[#FF453A]'
                  }`}
                >
                  {isCorrect
                    ? nearTypo
                      ? 'Correct (Minor spelling/typo accepted)'
                      : overriddenCorrect
                      ? 'Correct (Marked by you)'
                      : 'Correct'
                    : 'Incorrect'}
                </p>
                {!isCorrect && (
                  <p className="text-xs sm:text-sm text-[var(--ios-text-secondary)] mt-1">
                    Answer:{' '}
                    <span className="font-semibold text-[var(--ios-text)]">
                      <ChemText text={currentQ.answer} />
                    </span>
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {!isCorrect && !isLocked && (
                  <button
                    type="button"
                    onClick={handleOverrideCorrect}
                    className="inline-flex items-center gap-1 px-3.5 py-2 rounded-full border border-[var(--ios-border)] bg-[var(--ios-card)] text-xs font-semibold active:scale-95 transition"
                  >
                    <Check className="w-3.5 h-3.5 text-[#34C759]" />
                    Mark Correct
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleNext}
                  className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-full bg-[var(--ios-accent)] text-[var(--ios-accent-text)] font-semibold text-xs sm:text-sm active:scale-95 transition"
                >
                  {currentIndex + 1 === queue.length ? 'Finish' : 'Next'}
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {!isCorrect && (aiLoading || aiExplanation) && (
              <div className="mt-3 p-3 ios-squircle border border-[var(--ios-hairline)] bg-[var(--ios-card)] text-xs sm:text-sm leading-relaxed text-[var(--ios-text)]">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--ios-accent)] mb-1">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Quick Note</span>
                </div>
                {aiLoading ? (
                  <p className="text-[var(--ios-text-secondary)]">Checking reason...</p>
                ) : (
                  <ChemText text={aiExplanation || ''} />
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
