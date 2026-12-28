'use client';

import React, { useMemo, useState } from 'react';
import { ArrowLeft, CheckCircle2, RotateCcw, Sparkles, XCircle } from 'lucide-react';
import { buildInstantNote } from '@/lib/studyNote';

export type PhysicsQType = 'ALL' | 'TRUE_FALSE' | 'CHOOSE' | 'FILL_IN_THE_BLANK';

export interface UnifiedPhysicsQuestion {
  id: string;
  chapterLabel: string;
  qType: Exclude<PhysicsQType, 'ALL'>;
  question: string;
  options?: Record<string, string>;
  answer: string | boolean;
  answerText?: string;
  note?: string;
}

interface PhysicsOneMarkQuizProps {
  title: string;
  subtitle: string;
  questions: UnifiedPhysicsQuestion[];
  onBack: () => void;
  onAttemptResult?: (item: UnifiedPhysicsQuestion, userAnswerText: string, isCorrect: boolean) => void;
}

export default function PhysicsOneMarkQuiz({
  title,
  subtitle,
  questions,
  onBack,
  onAttemptResult,
}: PhysicsOneMarkQuizProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedChoice, setSelectedChoice] = useState<string | null>(null);
  const [selectedBool, setSelectedBool] = useState<boolean | null>(null);
  const [fillInput, setFillInput] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [lastIsCorrect, setLastIsCorrect] = useState(false);
  const [score, setScore] = useState(0);
  const [answeredCount, setAnsweredCount] = useState(0);
  const [completed, setCompleted] = useState(false);

  const current = questions[currentIndex];

  const progressPct = useMemo(() => {
    if (questions.length === 0) return 0;
    return Math.round(((currentIndex + (submitted ? 1 : 0)) / questions.length) * 100);
  }, [currentIndex, submitted, questions.length]);

  const evaluateAnswer = (): { ok: boolean; userText: string; expectedText: string } => {
    if (!current) return { ok: false, userText: '', expectedText: '' };

    if (current.qType === 'TRUE_FALSE') {
      const expectedBool = Boolean(current.answer);
      const ok = selectedBool === expectedBool;
      return {
        ok,
        userText: selectedBool === null ? '' : selectedBool ? 'TRUE' : 'FALSE',
        expectedText: expectedBool ? 'TRUE' : 'FALSE',
      };
    }

    if (current.qType === 'CHOOSE') {
      const expectedKey = String(current.answer).trim();
      const expectedOption = current.options?.[expectedKey];
      const expectedText = expectedOption ? `${expectedKey}. ${expectedOption}` : expectedKey;
      const userOpt = selectedChoice && current.options?.[selectedChoice];
      const userText = selectedChoice
        ? userOpt
          ? `${selectedChoice}. ${userOpt}`
          : selectedChoice
        : '';
      return {
        ok: selectedChoice === expectedKey,
        userText,
        expectedText,
      };
    }

    const expectedRaw = String(current.answer).trim();
    const userRaw = fillInput.trim();
    const cleanUser = userRaw.toLowerCase().replace(/\s+/g, ' ');
    const cleanAns = expectedRaw.toLowerCase().replace(/\s+/g, ' ');
    const ok =
      cleanUser.length > 0 &&
      (cleanAns === cleanUser || (cleanUser.length >= 2 && cleanAns.includes(cleanUser)));

    return {
      ok,
      userText: userRaw,
      expectedText: expectedRaw,
    };
  };

  const handleCheck = () => {
    if (submitted || !current) return;
    if (current.qType === 'TRUE_FALSE' && selectedBool === null) return;
    if (current.qType === 'CHOOSE' && !selectedChoice) return;
    if (current.qType === 'FILL_IN_THE_BLANK' && !fillInput.trim()) return;

    const { ok, userText } = evaluateAnswer();
    setLastIsCorrect(ok);
    setSubmitted(true);
    setAnsweredCount((c) => c + 1);
    if (ok) setScore((s) => s + 1);
    onAttemptResult?.(current, userText, ok);
  };

  const handleNext = () => {
    if (currentIndex + 1 < questions.length) {
      setCurrentIndex((i) => i + 1);
      setSelectedChoice(null);
      setSelectedBool(null);
      setFillInput('');
      setSubmitted(false);
      setLastIsCorrect(false);
    } else {
      setCompleted(true);
    }
  };

  const handleRestart = () => {
    setCurrentIndex(0);
    setSelectedChoice(null);
    setSelectedBool(null);
    setFillInput('');
    setSubmitted(false);
    setLastIsCorrect(false);
    setScore(0);
    setAnsweredCount(0);
    setCompleted(false);
  };

  if (!current) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-8">
        <div className="ios-surface p-6 text-center space-y-4">
          <p className="text-sm text-[var(--ios-text-secondary)]">
            No Physics questions found for the selected filter.
          </p>
          <button
            type="button"
            onClick={onBack}
            className="liquid-glass-active px-5 py-2.5 rounded-full text-xs font-semibold"
          >
            Back to Home
          </button>
        </div>
      </div>
    );
  }

  if (completed) {
    const pct = questions.length > 0 ? Math.round((score / questions.length) * 100) : 0;
    return (
      <div className="max-w-2xl mx-auto px-4 py-8 ios-animate-in">
        <div className="ios-surface p-6 sm:p-8 text-center space-y-5">
          <div className="w-12 h-12 rounded-full bg-[var(--ios-accent-soft)] flex items-center justify-center mx-auto">
            <Sparkles className="w-6 h-6 text-[var(--ios-accent)]" />
          </div>
          <div>
            <h2 className="text-xl sm:text-2xl font-bold">Physics Session Completed</h2>
            <p className="text-xs sm:text-sm text-[var(--ios-text-secondary)] mt-1">
              {title} • {subtitle}
            </p>
          </div>
          <div className="text-4xl font-extrabold text-[var(--ios-accent)]">
            {score} / {questions.length} ({pct}%)
          </div>
          <div className="flex items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={handleRestart}
              className="liquid-glass-btn inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full text-xs sm:text-sm font-semibold"
            >
              <RotateCcw className="w-4 h-4" />
              Retry
            </button>
            <button
              type="button"
              onClick={onBack}
              className="liquid-glass-active px-5 py-2.5 rounded-full text-xs sm:text-sm font-semibold"
            >
              Back to Home
            </button>
          </div>
        </div>
      </div>
    );
  }

  const evalNow = evaluateAnswer();
  const canSubmit =
    (current.qType === 'TRUE_FALSE' && selectedBool !== null) ||
    (current.qType === 'CHOOSE' && selectedChoice !== null) ||
    (current.qType === 'FILL_IN_THE_BLANK' && fillInput.trim().length > 0);

  const instantNote = buildInstantNote({
    subject: 'Physics',
    question: current.question,
    correctAnswer: evalNow.expectedText,
    userAnswer: evalNow.userText,
    isCorrect: lastIsCorrect,
    existingNote: current.note,
  });

  return (
    <div className="max-w-3xl mx-auto px-4 py-5 pb-32 space-y-5 ios-animate-in">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="liquid-glass-btn inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs sm:text-sm font-semibold"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back</span>
        </button>
        <div className="text-xs font-semibold text-[var(--ios-text-secondary)]">
          Question {currentIndex + 1} / {questions.length} • Score {score}/{answeredCount}
        </div>
      </div>

      <div className="w-full h-2 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
        <div
          className="h-full bg-[var(--ios-accent)] transition-all duration-300"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      <div className="ios-surface p-5 sm:p-7 space-y-5">
        <div className="flex items-center justify-between gap-2 flex-wrap text-[11px] font-semibold uppercase tracking-wider text-[var(--ios-text-tertiary)]">
          <span>{current.chapterLabel}</span>
          <span className="px-2.5 py-0.5 rounded-full bg-[var(--ios-accent-soft)] text-[var(--ios-accent)]">
            {current.qType === 'TRUE_FALSE'
              ? 'True / False'
              : current.qType === 'CHOOSE'
              ? 'Choose'
              : 'Fill in the Blank'}
          </span>
        </div>

        <h2 className="text-base sm:text-lg font-bold leading-relaxed">{current.question}</h2>

        {current.qType === 'TRUE_FALSE' && (
          <div className="grid grid-cols-2 gap-3">
            {[
              { label: 'TRUE', val: true },
              { label: 'FALSE', val: false },
            ].map((item) => {
              const active = selectedBool === item.val;
              return (
                <button
                  key={String(item.val)}
                  type="button"
                  disabled={submitted}
                  onClick={() => setSelectedBool(item.val)}
                  className={`py-3.5 px-4 rounded-2xl text-sm font-bold border transition ${
                    active ? 'liquid-glass-active' : 'liquid-glass-btn text-[var(--ios-text)]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        )}

        {current.qType === 'CHOOSE' && current.options && (
          <div className="space-y-2.5">
            {Object.entries(current.options).map(([key, optText]) => {
              const active = selectedChoice === key;
              return (
                <button
                  key={key}
                  type="button"
                  disabled={submitted}
                  onClick={() => setSelectedChoice(key)}
                  className={`w-full text-left px-4 py-3 rounded-2xl border text-sm flex items-center gap-3 transition ${
                    active ? 'liquid-glass-active' : 'liquid-glass-btn text-[var(--ios-text)]'
                  }`}
                >
                  <span className="font-bold shrink-0">{key}.</span>
                  <span>{optText}</span>
                </button>
              );
            })}
          </div>
        )}

        {current.qType === 'FILL_IN_THE_BLANK' && (
          <input
            type="text"
            disabled={submitted}
            value={fillInput}
            onChange={(e) => setFillInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !submitted && canSubmit) handleCheck();
            }}
            placeholder="Type your answer..."
            className="w-full px-4 py-3 rounded-2xl bg-[var(--ios-bg)]/80 border border-[var(--ios-border)] text-sm focus:outline-none"
          />
        )}

        {submitted && (
          <div
            className={`p-4 rounded-2xl border text-xs sm:text-sm space-y-2 ${
              lastIsCorrect
                ? 'bg-[#34C759]/12 border-[#34C759]/40 text-[var(--ios-text)]'
                : 'bg-[#FF3B30]/12 border-[#FF3B30]/40 text-[var(--ios-text)]'
            }`}
          >
            <div className="flex items-center gap-2 font-bold">
              {lastIsCorrect ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-[#248A3D] dark:text-[#30D158]" />
                  <span>Correct</span>
                </>
              ) : (
                <>
                  <XCircle className="w-4 h-4 text-[#D70015] dark:text-[#FF453A]" />
                  <span>Incorrect — Answer: {evalNow.expectedText}</span>
                </>
              )}
            </div>
            <p className="text-[var(--ios-text)] leading-relaxed">
              {instantNote.split('**').map((part, i) =>
                i % 2 === 1 ? (
                  <strong key={i} className="font-bold">
                    {part}
                  </strong>
                ) : (
                  <span key={i}>{part}</span>
                )
              )}
            </p>
          </div>
        )}

        <div className="flex items-center justify-end gap-2.5 pt-2">
          {!submitted ? (
            <button
              type="button"
              disabled={!canSubmit}
              onClick={handleCheck}
              className="liquid-glass-active px-5 py-2.5 rounded-full text-xs sm:text-sm font-semibold disabled:opacity-40"
            >
              Check Answer
            </button>
          ) : (
            <button
              type="button"
              onClick={handleNext}
              className="liquid-glass-active px-5 py-2.5 rounded-full text-xs sm:text-sm font-semibold"
            >
              {currentIndex + 1 < questions.length ? 'Next Question' : 'View Results'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
