'use client';

import { useState } from 'react';
import {
  X,
  Mail,
  Phone,
  Send,
  GitBranch,
  User,
  Sparkles,
  Layers,
  CheckCircle2,
} from 'lucide-react';

interface AboutAppModalProps {
  onClose: () => void;
}

const APPLICATION_FEATURES = [
  'Cross-subject Grade 12 study suite covering both Chemistry and Physics with balanced features',
  'Interactive 3D flip Flashcard Deck with 217 Physics definitions & formulas (Chapters 1–13) plus Chemistry terms',
  'Subject filtering (All, Physics, Chemistry), Physics chapter selector, instant search, shuffle, and List View',
  'Mastery & review progress tracking persisted locally with client-safe date handling',
  'Exam Simulation modal supporting All Subjects, Physics-only, or Chemistry-only chapter selection, question count, timer, and answer-locking realism',
  'Study alarm / notification helper, theme toggle, and responsive iOS Liquid Glass UI',
];

const TECH_STACK_USED = [
  'Next.js (App Router & Turbopack)',
  'React & TypeScript',
  'Tailwind CSS + Custom Liquid Glass & 3D CSS Utilities',
  'lucide-react Icons',
  'Client-side JSON datasets (questions.json, physics.json, physics2.json) & localStorage',
];

export default function AboutAppModal({ onClose }: AboutAppModalProps) {
  const [imgError, setImgError] = useState(false);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl ios-surface p-5 sm:p-7 space-y-6 max-h-[90vh] overflow-y-auto ios-animate-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ios-accent)]">
              About This Application
            </p>
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight">
              TTPT-Study — Grade 12 Chemistry &amp; Physics
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close About Modal"
            className="w-9 h-9 rounded-full bg-[var(--ios-bg)] border border-[var(--ios-hairline)] flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Creator Profile & Photo */}
        <div className="p-4 rounded-2xl bg-[var(--ios-bg)]/70 border border-[var(--ios-hairline)] flex flex-col sm:flex-row items-center sm:items-start gap-4">
          <div className="w-24 h-24 rounded-2xl overflow-hidden border border-[var(--ios-border)] bg-[var(--ios-card)] flex items-center justify-center shrink-0">
            {!imgError ? (
              <img
                src="/about-creator.jpg"
                alt="Khant Dev"
                onError={() => setImgError(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="flex flex-col items-center justify-center text-[var(--ios-text-tertiary)] gap-1">
                <User className="w-8 h-8" />
                <span className="text-[10px] font-medium">public/about-creator.jpg</span>
              </div>
            )}
          </div>

          <div className="flex-1 space-y-2 text-center sm:text-left">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[var(--ios-accent-soft)] text-xs font-semibold">
              <span>Creator: Khantdev</span>
            </div>
            <p className="text-xs sm:text-sm text-[var(--ios-text-secondary)] leading-relaxed">
              Built as a focused, distraction-free revision companion for Grade 12 students preparing
              for Physics and Chemistry — combining active recall flashcards, chapter/formula search,
              and timed mock exam practice in one unified workspace.
            </p>

            <div className="pt-1 space-y-1.5 text-xs text-[var(--ios-text)]">
              <div className="flex items-center justify-center sm:justify-start gap-2 flex-wrap">
                <Mail className="w-3.5 h-3.5 text-[var(--ios-accent)] shrink-0" />
                <span className="font-medium">Emails:</span>
                <a
                  href="mailto:khantdev1276@gmail.com"
                  className="underline decoration-[var(--ios-hairline)] hover:decoration-[var(--ios-accent)]"
                >
                  retriling123@gmail.com
                </a>
                <span>•</span>
                <a
                  href="mailto:khantdev1276@yahoo.com"
                  className="underline decoration-[var(--ios-hairline)] hover:decoration-[var(--ios-accent)]"
                >
                  khantdev1276@yahoo.com
                </a>
              </div>

              <div className="flex items-center justify-center sm:justify-start gap-4 flex-wrap">
                <a
                  href="tel:+959969210034"
                  className="inline-flex items-center gap-1.5 hover:underline"
                >
                  <Phone className="w-3.5 h-3.5 text-[var(--ios-accent)]" />
                  <span>ph - +959969210034</span>
                </a>

                <a
                  href="https://t.me/failedatkhant"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 hover:underline"
                >
                  <Send className="w-3.5 h-3.5 text-[var(--ios-accent)]" />
                  <span>tg - t.me/@failedatkhant</span>
                </a>

                <a
                  href="https://github.com/khantdev547rtl"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 hover:underline"
                >
                  <GitBranch className="w-3.5 h-3.5 text-[var(--ios-accent)]" />
                  <span>github - khantdev547rtl</span>
                </a>
              </div>
            </div>
          </div>
        </div>

        {/* All Application Features */}
        <div className="space-y-2.5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--ios-text-tertiary)] flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-[var(--ios-accent)]" />
            All Application Features
          </h3>
          <ul className="space-y-2">
            {APPLICATION_FEATURES.map((feat, idx) => (
              <li
                key={idx}
                className="flex items-start gap-2.5 text-xs sm:text-sm text-[var(--ios-text-secondary)]"
              >
                <CheckCircle2 className="w-4 h-4 text-[var(--ios-accent)] shrink-0 mt-0.5" />
                <span>{feat}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Technologies & Tools Used */}
        <div className="space-y-2.5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--ios-text-tertiary)] flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-[var(--ios-accent)]" />
            Technologies &amp; Structure Used
          </h3>
          <div className="flex flex-wrap gap-2">
            {TECH_STACK_USED.map((tech, idx) => (
              <span
                key={idx}
                className="px-3 py-1.5 rounded-full text-xs font-medium bg-[var(--ios-bg)] border border-[var(--ios-hairline)] text-[var(--ios-text)]"
              >
                {tech}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
