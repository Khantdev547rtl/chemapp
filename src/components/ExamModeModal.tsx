'use client';

import { useEffect, useMemo, useState } from 'react';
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

interface RawPhysicsDef {
  id: string;
  term: string;
  definition?: string;
  formula?: string;
}

interface RawPhysicsChapter {
  chapter: number;
  title: string;
  definitions?: RawPhysicsDef[];
  question_sets?: { type?: string; questions?: BaseQuestion[] }[];
  sections?: { question_sets?: { type?: string; questions?: BaseQuestion[] }[] }[];
}

interface RawPhysicsPayload {
  chapters?: RawPhysicsChapter[];
  by_chapter?: RawPhysicsChapter[];
}

function buildPhysicsChaptersFromData(data: RawPhysicsPayload | null): Chapter[] {
  if (!data) return [];
  const rawList = Array.isArray(data.chapters)
    ? data.chapters
    : Array.isArray(data.by_chapter)
      ? data.by_chapter
      : [];

  return rawList.map((ch) => {
    const label = `[Physics] Chapter ${ch.chapter}`;
    const qSets: any[] = Array.isArray(ch.question_sets) ? [...ch.question_sets] : [];

    if (qSets.length === 0 && Array.isArray(ch.definitions) && ch.definitions.length > 0) {
      const pool = ch.definitions.filter((d) => d.term && d.definition);
      const generatedMcq = pool.slice(0, 12).map((item, idx) => {
        const distractors = pool
          .filter((_, i) => i !== idx)
          .sort(() => Math.random() - 0.5)
          .slice(0, 3)
          .map((d) => d.definition || d.term);
        const options = [item.definition || '', ...distractors].sort(() => Math.random() - 0.5);
        return {
          id: `phy-mcq-${item.id || idx}`,
          question: item.formula
            ? `${item.term} — Identify the matching definition / formula (${item.formula}):`
            : `Which statement correctly defines "${item.term}"?`,
          options,
          answer: item.definition || '',
          explanation: item.formula
            ? `Formula: ${item.formula} — ${item.definition || ''}`
            : item.definition || '',
        };
      });

      if (generatedMcq.length > 0) {
        qSets.push({
          type: 'mcq',
          questions: generatedMcq,
        });
      }
    }

    return {
      chapter: label,
      title: ch.title || `Chapter ${ch.chapter}`,
      question_sets: qSets,
      sections: ch.sections || [],
      key_terms: (ch.definitions || []).map((d) => ({
        term: d.term,
        definition: d.formula ? `${d.definition || ''} [Formula: ${d.formula}]` : d.definition || '',
        chapter: label,
      })),
    } as unknown as Chapter;
  });
}

export default function ExamModeModal({
  chapters,
  onClose,
  onStartExam,
}: ExamModeModalProps) {
  const [physicsChapters, setPhysicsChapters] = useState<Chapter[]>([]);
  const [subjectScope, setSubjectScope] = useState<'all' | 'physics' | 'chemistry'>('all');

  useEffect(() => {
    let cancelled = false;
    Promise.allSettled([
      fetch('/data/physics.json').then((r) => (r.ok ? r.json() : null)),
      fetch('/data/physics2.json').then((r) => (r.ok ? r.json() : null)),
    ]).then((results) => {
      if (cancelled) return;
      const p1 = results[0].status === 'fulfilled' ? results[0].value : null;
      const p2 = results[1].status === 'fulfilled' ? results[1].value : null;
      const built = buildPhysicsChaptersFromData(p1 || p2);
      setPhysicsChapters(built);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const combinedChapters = useMemo<Chapter[]>(() => {
    const taggedChem = (chapters || []).map((c) => ({
      ...c,
      chapter: c.chapter.startsWith('[') ? c.chapter : `[Chemistry] ${c.chapter}`,
    }));
    return [...physicsChapters, ...taggedChem];
  }, [chapters, physicsChapters]);

  const visibleChapters = useMemo<Chapter[]>(() => {
    if (subjectScope === 'physics') {
      return combinedChapters.filter((c) => c.chapter.toLowerCase().includes('physics'));
    }
    if (subjectScope === 'chemistry') {
      return combinedChapters.filter((c) => !c.chapter.toLowerCase().includes('physics'));
    }
    return combinedChapters;
  }, [combinedChapters, subjectScope]);

  const [selected, setSelected] = useState<string[]>([]);
  const [totalQuestions, setTotalQuestions] = useState<number>(20);
  const [durationMinutes, setDurationMinutes] = useState<number>(25);
  const [lockAfterSubmit, setLockAfterSubmit] = useState<boolean>(true);

  useEffect(() => {
    setSelected(visibleChapters.map((c) => c.chapter));
  }, [visibleChapters]);

  const toggleChapter = (chName: string) => {
    setSelected((prev) =>
      prev.includes(chName) ? prev.filter((x) => x !== chName) : [...prev, chName]
    );
  };

  const handleLaunch = () => {
    const activeChapters = visibleChapters.filter((c) => selected.includes(c.chapter));
    if (activeChapters.length === 0) return;

    const perChapterQuota = Math.max(1, Math.ceil(totalQuestions / activeChapters.length));
    const sampled: BaseQuestion[] = [];

    activeChapters.forEach((ch) => {
      const pool: BaseQuestion[] = [];
      (ch.question_sets || []).forEach((qs: any) =>
        (qs.questions || []).forEach((q: any) =>
          pool.push({ ...q, type: qs.type, sourceLabel: ch.chapter })
        )
      );
      (ch.sections || []).forEach((sec: any) =>
        (sec.question_sets || []).forEach((qs: any) =>
          (qs.questions || []).forEach((q: any) =>
            pool.push({ ...q, type: qs.type, sourceLabel: ch.chapter })
          )
        )
      );
      const shuffled = [...pool].sort(() => Math.random() - 0.5);
      sampled.push(...shuffled.slice(0, perChapterQuota));
    });

    const finalQs = sampled.sort(() => Math.random() - 0.5).slice(0, totalQuestions);
    if (finalQs.length === 0) return;

    const titleMap = {
      all: 'All Subjects Exam Simulation (Physics & Chemistry)',
      physics: 'Physics Exam Simulation',
      chemistry: 'Chemistry Exam Simulation',
    };

    onStartExam({
      title: titleMap[subjectScope],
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

        {/* Subject Scope Selector */}
        <div className="flex items-center gap-2 flex-wrap">
          {(['all', 'physics', 'chemistry'] as const).map((scope) => (
            <button
              key={scope}
              type="button"
              onClick={() => setSubjectScope(scope)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold capitalize transition ${
                subjectScope === scope
                  ? 'bg-[var(--ios-accent)] text-[var(--ios-accent-text)]'
                  : 'bg-[var(--ios-bg)] text-[var(--ios-text-secondary)] border border-[var(--ios-hairline)]'
              }`}
            >
              {scope === 'all' ? 'All Subjects' : scope}
            </button>
          ))}
        </div>

        {/* Chapters Selection */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold uppercase tracking-wider text-[var(--ios-text-tertiary)] flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-[var(--ios-accent)]" />
              Chapters ({selected.length} of {visibleChapters.length} selected)
            </label>
            <button
              type="button"
              onClick={() =>
                setSelected(
                  selected.length === visibleChapters.length
                    ? []
                    : visibleChapters.map((c) => c.chapter)
                )
              }
              className="text-xs font-semibold text-[var(--ios-accent)]"
            >
              {selected.length === visibleChapters.length ? 'Clear All' : 'Select All'}
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-44 overflow-y-auto pr-1">
            {visibleChapters.map((ch) => {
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
