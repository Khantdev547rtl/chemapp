'use client';

import { useState, useMemo } from 'react';
import { BaseQuestion, QuestionType } from '@/types/quiz';
import { ArrowLeft, CheckCircle2, XCircle, ChevronRight, RotateCcw } from 'lucide-react';

interface QuizEngineProps {
  title: string;
  subtitle: string;
  type: QuestionType | 'MIXED';
  instruction: string;
  questions: BaseQuestion[];
  onBack: () => void;
  onRecordMistake?: (q: BaseQuestion, userAnswer: string, qType: QuestionType) => void;
}

function resolveQuestionType(fallbackType: QuestionType | 'MIXED', q: BaseQuestion): QuestionType {
  if (q.type) return q.type;
  if (fallbackType !== 'MIXED') return fallbackType;
  if (q.options) return 'MULTIPLE_CHOICE';
  const upper = (q.answer || '').trim().toUpperCase();
  if (upper === 'TRUE' || upper === 'FALSE' || upper === 'TRUE/FALSE') return 'TRUE_OR_FALSE';
  return 'FILL_IN_THE_BLANKS';
}

function checkAnswerMatch(qType: QuestionType, answer: string, givenRaw: string): boolean {
  const expected = (answer || '').trim().toLowerCase();
  const given = (givenRaw || '').trim().toLowerCase();
  if (!given) return false;

  if (qType === 'FILL_IN_THE_BLANKS') {
    const parts = expected.split('/').map((s) => s.replace(/[()]/g, '').trim());
    return parts.some((p) => p.length > 0 && (given === p || (p.length > 2 && given.includes(p))));
  }

  return expected === given || expected.includes(given);
}

export default function QuizEngine({
  title,
  subtitle,
  type,
  instruction,
  questions,
  onBack,
  onRecordMistake,
}: QuizEngineProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [userAnswer, setUserAnswer] = useState('');
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);
  const [history, setHistory] = useState<{ q: BaseQuestion; user: string; ok: boolean }[]>([]);

  const currentQ = questions[currentIndex];
  const activeType: QuestionType = currentQ ? resolveQuestionType(type, currentQ) : 'MULTIPLE_CHOICE';
  const progress =
    questions.length > 0 ? ((currentIndex + (isSubmitted ? 1 : 0)) / questions.length) * 100 : 0;

  const isCorrect = useMemo(() => {
    if (!isSubmitted || !currentQ) return false;
    const given = activeType === 'FILL_IN_THE_BLANKS' ? userAnswer : selectedOption || '';
    return checkAnswerMatch(activeType, currentQ.answer, given);
  }, [isSubmitted, currentQ, activeType, userAnswer, selectedOption]);

  const handleCheck = (overrideVal?: string) => {
    const val =
      overrideVal !== undefined
        ? overrideVal
        : activeType === 'FILL_IN_THE_BLANKS'
        ? userAnswer
        : selectedOption || '';
    if (!val.trim() || !currentQ) return;

    if (overrideVal !== undefined) setSelectedOption(overrideVal);
    setIsSubmitted(true);

    const ok = checkAnswerMatch(activeType, currentQ.answer, val);
    if (ok) {
      setScore((s) => s + 1);
    } else if (onRecordMistake) {
      onRecordMistake(currentQ, val, activeType);
    }
    setHistory((h) => [...h, { q: currentQ, user: val, ok }]);
  };

  const handleNext = () => {
    if (currentIndex + 1 < questions.length) {
      setCurrentIndex((i) => i + 1);
      setUserAnswer('');
      setSelectedOption(null);
      setIsSubmitted(false);
    } else {
      setFinished(true);
    }
  };

  const handleRestart = () => {
    setCurrentIndex(0);
    setUserAnswer('');
    setSelectedOption(null);
    setIsSubmitted(false);
    setScore(0);
    setFinished(false);
    setHistory([]);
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
    const percentage = Math.round((score / questions.length) * 100);
    return (
      <div className="w-full max-w-4xl mx-auto px-3 sm:px-6 lg:px-8 py-6 pb-28 ios-animate-in">
        <div className="ios-surface p-6 sm:p-10 text-center">
          <p className="text-xs font-semibold uppercase tracking-widest text-[var(--ios-accent)] mb-2">
            {title}
          </p>
          <h2 className="text-4xl sm:text-5xl font-bold tracking-tight mb-2">{percentage}%</h2>
          <p className="text-sm text-[var(--ios-text-secondary)] mb-8">
            You answered {score} out of {questions.length} correctly.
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
                    {item.q.question}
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
                    Correct: <span className="font-semibold text-[var(--ios-text)]">{item.q.answer}</span>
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
      <div className="flex items-center justify-between mb-5">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full ios-glass text-sm font-medium text-[var(--ios-accent)] active:scale-95 transition"
        >
          <ArrowLeft className="w-4 h-4" /> Back
        </button>
        <div className="text-right">
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--ios-text-tertiary)]">
            {title}
          </p>
          <p className="text-xs font-medium text-[var(--ios-text-secondary)]">{subtitle}</p>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="w-full h-1.5 bg-[var(--ios-hairline)] rounded-full overflow-hidden mb-6">
        <div
          className="h-full bg-[var(--ios-accent)] rounded-full transition-all duration-300 ease-out"
          style={{ width: `${progress}%` }}
        />
      </div>

      <div className="ios-surface p-5 sm:p-8 lg:p-10">
        <div className="flex items-center justify-between gap-2 text-xs font-medium text-[var(--ios-text-tertiary)] mb-4">
          <span>
            Question {currentIndex + 1} of {questions.length}
            {currentQ.sourceLabel ? ` • ${currentQ.sourceLabel}` : ''}
          </span>
          <span className="px-2.5 py-1 rounded-full bg-[var(--ios-bg)] border border-[var(--ios-hairline)] text-[var(--ios-text-secondary)]">
            Score: {score}
          </span>
        </div>

        <p className="text-xs sm:text-sm text-[var(--ios-text-secondary)] mb-5 border-l-2 border-[var(--ios-accent)] pl-3">
          {instruction}
        </p>

        <h2 className="text-lg sm:text-2xl font-semibold leading-snug tracking-tight mb-7">
          <span className="text-[var(--ios-text-tertiary)] mr-2">{currentQ.number}.</span>
          {currentQ.question}
        </h2>

        {activeType === 'TRUE_OR_FALSE' && (
          <div className="grid grid-cols-2 gap-3 sm:gap-4">
            {['TRUE', 'FALSE'].map((opt) => {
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
                  disabled={isSubmitted}
                  onClick={() => handleCheck(opt)}
                  className={`py-4 px-4 ios-squircle border font-semibold text-sm tracking-wide active:scale-[0.98] transition ${btnStyle}`}
                >
                  {opt}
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
                  disabled={isSubmitted}
                  onClick={() => handleCheck(key)}
                  className={`w-full text-left p-4 ios-squircle border flex items-center gap-3.5 active:scale-[0.985] transition ${btnStyle}`}
                >
                  <span className="w-7 h-7 rounded-full border border-[var(--ios-border)] bg-[var(--ios-card)] flex items-center justify-center text-xs font-semibold shrink-0">
                    {key}
                  </span>
                  <span className="text-sm font-medium leading-snug">{label}</span>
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
              disabled={isSubmitted}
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
                  {isCorrect ? 'Correct' : 'Incorrect'}
                </p>
                {!isCorrect && (
                  <p className="text-xs sm:text-sm text-[var(--ios-text-secondary)] mt-1">
                    Answer:{' '}
                    <span className="font-semibold text-[var(--ios-text)]">{currentQ.answer}</span>
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={handleNext}
                className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-full bg-[var(--ios-accent)] text-[var(--ios-accent-text)] font-semibold text-xs sm:text-sm active:scale-95 transition shrink-0"
              >
                {currentIndex + 1 === questions.length ? 'Finish' : 'Next'}
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
