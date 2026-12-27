'use client';

import { useState } from 'react';
import { Chapter, BaseQuestion } from '@/types/quiz';
import { X, Timer, Lock, Layers } from 'lucide-react';

interface ExamModeModalProps {
  chapters: Chapter[];
  onClose: () => void;
  onStartExam: (config: {
    title: string;
    questions: BaseQuestion[];
    durationMinutes: number;
    lockAfterSubmit: boolean;
  }) => void;
}

export default function ExamModeModal({
  chapters,
  onClose,
  onStartExam,
}: ExamModeModalProps) {
  const [selected, setSelected] = useState<string[]>(chapters.map((c) => c.chapter));
  const [totalQuestions, setTotalQuestions] = useState<number>(20);
  const [durationMinutes, setDurationMinutes] = useState<number>(25);
  const [lockAfterSubmit, setLockAfterSubmit] = useState<boolean>(true);

  const toggleChapter = (chName: string) => {
    setSelected((prev) =>
      prev.includes(chName) ? prev.filter((x) => x !== chName) : [...prev, chName]
    );
  };

  const handleLaunch = () => {
    const activeChapters = chapters.filter((c) => selected.includes(c.chapter));
    if (activeChapters.length === 0) return;

    const perChapterQuota = Math.max(1, Math.floor(totalQuestions / activeChapters.length));
    const sampled: BaseQuestion[] = [];

    activeChapters.forEach((ch) => {
      const pool: BaseQuestion[] = [];
      (ch.question_sets || []).forEach((qs) =>
        qs.questions.forEach((q) => pool.push({ ...q, type: qs.type, sourceLabel: ch.chapter }))
      );
      (ch.sections || []).forEach((sec) =>
        sec.question_sets.forEach((qs) =>
          qs.questions.forEach((q) => pool.push({ ...q, type: qs.type, sourceLabel: ch.chapter }))
        )
      );
      const shuffled = [...pool].sort(() => Math.random() - 0.5);
      sampled.push(...shuffled.slice(0, perChapterQuota));
    });

    const finalQs = sampled.slice(0, totalQuestions).sort(() => Math.random() - 0.5);
    onStartExam({
      title: 'Exam Simulation',
      questions: finalQs,
      durationMinutes,
      lockAfterSubmit,
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-xl ios-surface p-5 sm:p-7 space-y-5 max-h-[90vh] overflow-y-auto ios-animate-in">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ios-accent)]">
              Exam Simulation
            </p>
            <h2 className="text-xl font-bold">Configure Mock Test</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-9 h-9 rounded-full bg-[var(--ios-bg)] flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Chapters Selection */}
        <div className="space-y-2">
          <label className="text-xs font-semibold uppercase tracking-wider text-[var(--ios-text-tertiary)] flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-[var(--ios-accent)]" />
            Chapters ({selected.length} selected)
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-44 overflow-y-auto pr-1">
            {chapters.map((ch) => {
              const checked = selected.includes(ch.chapter);
              return (
                <button
                  key={ch.chapter}
                  type="button"
                  onClick={() => toggleChapter(ch.chapter)}
                  className={`p-3 rounded-2xl border text-left text-xs font-medium transition ${
                    checked
                      ? 'border-[var(--ios-accent)] bg-[var(--ios-accent-soft)] text-[var(--ios-text)]'
                      : 'border-[var(--ios-hairline)] bg-[var(--ios-bg)]/60 text-[var(--ios-text-secondary)]'
                  }`}
                >
                  <span className="font-semibold block">{ch.chapter}</span>
                  <span className="line-clamp-1 opacity-80">{ch.title}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Question Count & Timer */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-xs font-semibold text-[var(--ios-text-secondary)] block mb-1.5">
              Questions
            </label>
            <select
              value={totalQuestions}
              onChange={(e) => setTotalQuestions(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 rounded-2xl bg-[var(--ios-bg)] border border-[var(--ios-border)] text-sm font-semibold"
            >
              <option value={10}>10 Questions</option>
              <option value={20}>20 Questions</option>
              <option value={30}>30 Questions</option>
              <option value={40}>40 Questions</option>
            </select>
          </div>

          <div>
            <label className="text-xs font-semibold text-[var(--ios-text-secondary)] flex items-center gap-1 mb-1.5">
              <Timer className="w-3.5 h-3.5 text-[var(--ios-accent)]" />
              Time Limit
            </label>
            <select
              value={durationMinutes}
              onChange={(e) => setDurationMinutes(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 rounded-2xl bg-[var(--ios-bg)] border border-[var(--ios-border)] text-sm font-semibold"
            >
              <option value={10}>10 Minutes</option>
              <option value={25}>25 Minutes</option>
              <option value={45}>45 Minutes</option>
            </select>
          </div>
        </div>

        {/* Lock After Submit */}
        <button
          type="button"
          onClick={() => setLockAfterSubmit((v) => !v)}
          className="w-full p-3.5 rounded-2xl bg-[var(--ios-bg)] border border-[var(--ios-hairline)] flex items-center justify-between text-left"
        >
          <span className="inline-flex items-center gap-2 text-xs sm:text-sm font-medium">
            <Lock className="w-4 h-4 text-[var(--ios-accent)]" />
            Lock answer after submitting (Exam realism)
          </span>
          <span
            className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
              lockAfterSubmit
                ? 'bg-[var(--ios-accent)] text-[var(--ios-accent-text)]'
                : 'bg-[var(--ios-card)] text-[var(--ios-text-tertiary)]'
            }`}
          >
            {lockAfterSubmit ? 'ON' : 'OFF'}
          </span>
        </button>

        <button
          type="button"
          disabled={selected.length === 0}
          onClick={handleLaunch}
          className="w-full py-3.5 rounded-full bg-[var(--ios-accent)] text-[var(--ios-accent-text)] font-semibold text-sm active:scale-[0.98] transition disabled:opacity-40"
        >
          Start Exam Simulation
        </button>
      </div>
    </div>
  );
}
