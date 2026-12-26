'use client';

import { useState } from 'react';
import { KeyTerm } from '@/types/quiz';
import { RotateCw, Shuffle, ChevronLeft, ChevronRight, Check } from 'lucide-react';

interface FlashcardDeckProps {
  terms: KeyTerm[];
}

export default function FlashcardDeck({ terms }: FlashcardDeckProps) {
  const [deck, setDeck] = useState<KeyTerm[]>(terms);
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [mastered, setMastered] = useState<string[]>([]);

  if (deck.length === 0) {
    return (
      <div className="ios-surface p-8 text-center">
        <p className="text-sm text-[var(--ios-text-secondary)]">
          No flashcards match your current filter.
        </p>
      </div>
    );
  }

  const current = deck[index] || deck[0];
  const isMastered = mastered.includes(current.term);

  const handleShuffle = () => {
    const copy = [...deck];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    setDeck(copy);
    setIndex(0);
    setFlipped(false);
  };

  const toggleMastered = () => {
    setMastered((prev) =>
      prev.includes(current.term)
        ? prev.filter((t) => t !== current.term)
        : [...prev, current.term]
    );
  };

  const goTo = (nextIdx: number) => {
    const bounded = (nextIdx + deck.length) % deck.length;
    setIndex(bounded);
    setFlipped(false);
  };

  return (
    <div className="space-y-4 ios-animate-in">
      {/* Controls Bar */}
      <div className="flex items-center justify-between gap-2 flex-wrap px-1">
        <div className="text-xs font-medium text-[var(--ios-text-secondary)]">
          Card <span className="font-semibold text-[var(--ios-text)]">{index + 1}</span> of{' '}
          {deck.length} • <span className="text-[var(--ios-accent)]">{mastered.length} mastered</span>
        </div>
        <div className="flex items-center gap-2">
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

      {/* 3D Flip Card */}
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
          className={`relative w-full min-h-[240px] sm:min-h-[270px] transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] preserve-3d ${
            flipped ? 'rotate-y-180' : ''
          }`}
        >
          {/* Front */}
          <div className="backface-hidden ios-surface p-6 sm:p-9 flex flex-col justify-between min-h-[240px] sm:min-h-[270px]">
            <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[var(--ios-text-tertiary)]">
              <span>{current.chapter || 'Key Term'}</span>
              <span>Tap to flip</span>
            </div>
            <div className="my-auto py-4 text-center">
              <h3 className="text-xl sm:text-3xl font-bold tracking-tight">
                {current.term}
              </h3>
            </div>
            <div className="flex items-center justify-end text-xs text-[var(--ios-accent)] font-medium gap-1">
              <RotateCw className="w-3.5 h-3.5" />
              <span>Definition</span>
            </div>
          </div>

          {/* Back */}
          <div className="backface-hidden rotate-y-180 absolute inset-0 ios-surface p-6 sm:p-9 flex flex-col justify-between border-[var(--ios-accent)]/40">
            <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[var(--ios-accent)]">
              <span>Definition</span>
              <span>Tap for term</span>
            </div>
            <div className="my-auto py-4">
              <p className="text-sm sm:text-lg font-medium leading-relaxed text-[var(--ios-text)]">
                {current.definition}
              </p>
            </div>
            <div className="text-xs text-[var(--ios-text-tertiary)]">
              {current.term}
            </div>
          </div>
        </div>
      </div>

      {/* Prev / Next */}
      <div className="flex items-center justify-between gap-3 pt-1">
        <button
          type="button"
          onClick={() => goTo(index - 1)}
          className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-5 py-3 rounded-full ios-surface ios-surface-interactive text-sm font-semibold"
        >
          <ChevronLeft className="w-4 h-4" />
          Previous
        </button>
        <button
          type="button"
          onClick={() => goTo(index + 1)}
          className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-5 py-3 rounded-full bg-[var(--ios-accent)] text-[var(--ios-accent-text)] text-sm font-semibold active:scale-95 transition"
        >
          Next
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
