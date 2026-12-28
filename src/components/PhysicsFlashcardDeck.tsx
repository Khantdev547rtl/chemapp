'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  G12_PHYSICS_FLASHCARDS,
  PhysicsFlashcardItem,
  getFlashcardsByChapter,
} from '@/data/g12PhysicsFlashcards';

interface CardReviewRecord {
  status: 'unseen' | 'review' | 'mastered';
  lastReviewedDate: string;
}

type ReviewMap = Record<string, CardReviewRecord>;

const REVIEW_STORAGE_KEY = 'ttpt-phy-flashcard-review-v2';

function loadSavedReviews(): ReviewMap {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(REVIEW_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as ReviewMap) : {};
  } catch {
    return {};
  }
}

function saveReviews(reviews: ReviewMap): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(REVIEW_STORAGE_KEY, JSON.stringify(reviews));
  } catch {
    // ignore storage errors
  }
}

export default function PhysicsFlashcardDeck() {
  const [selectedChapter, setSelectedChapter] = useState<number | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyReview, setOnlyReview] = useState(false);
  const [shuffledOrder, setShuffledOrder] = useState<string[] | null>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [reviews, setReviews] = useState<ReviewMap>({});
  const [clientToday, setClientToday] = useState('2026-01-01');

  useEffect(() => {
    setReviews(loadSavedReviews());
    setClientToday(new Date().toISOString().slice(0, 10));
  }, []);

  const filteredCards = useMemo<PhysicsFlashcardItem[]>(() => {
    const base = getFlashcardsByChapter(selectedChapter);
    const q = searchQuery.trim().toLowerCase();

    let list = base.filter((card) => {
      if (onlyReview && reviews[card.id]?.status !== 'review') {
        return false;
      }
      if (!q) return true;
      return (
        card.term.toLowerCase().includes(q) ||
        card.definition.toLowerCase().includes(q) ||
        (card.formula ?? '').toLowerCase().includes(q) ||
        card.chapterLabel.toLowerCase().includes(q)
      );
    });

    if (shuffledOrder && shuffledOrder.length > 0) {
      const rank = new Map(shuffledOrder.map((id, idx) => [id, idx]));
      list = [...list].sort((a, b) => (rank.get(a.id) ?? 9999) - (rank.get(b.id) ?? 9999));
    }

    return list;
  }, [selectedChapter, searchQuery, onlyReview, reviews, shuffledOrder]);

  useEffect(() => {
    setCurrentIndex(0);
    setIsFlipped(false);
  }, [selectedChapter, searchQuery, onlyReview, shuffledOrder]);

  const activeCard = filteredCards[currentIndex] ?? null;
  const activeReview = activeCard ? reviews[activeCard.id] : undefined;

  const masteredCount = useMemo(
    () =>
      G12_PHYSICS_FLASHCARDS.flashcards.filter((c) => reviews[c.id]?.status === 'mastered').length,
    [reviews]
  );

  const reviewCount = useMemo(
    () =>
      G12_PHYSICS_FLASHCARDS.flashcards.filter((c) => reviews[c.id]?.status === 'review').length,
    [reviews]
  );

  const handleShuffle = () => {
    const ids = G12_PHYSICS_FLASHCARDS.flashcards.map((c) => c.id);
    for (let i = ids.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [ids[i], ids[j]] = [ids[j], ids[i]];
    }
    setShuffledOrder(ids);
  };

  const handleResetOrder = () => {
    setShuffledOrder(null);
  };

  const handleMarkStatus = (status: 'review' | 'mastered') => {
    if (!activeCard) return;
    const todayStr = new Date().toISOString().slice(0, 10);
    setClientToday(todayStr);

    setReviews((prev) => {
      const next: ReviewMap = {
        ...prev,
        [activeCard.id]: {
          status,
          lastReviewedDate: todayStr,
        },
      };
      saveReviews(next);
      return next;
    });

    setIsFlipped(false);
    setCurrentIndex((prev) => (prev + 1 < filteredCards.length ? prev + 1 : 0));
  };

  const handlePrev = () => {
    if (filteredCards.length === 0) return;
    setIsFlipped(false);
    setCurrentIndex((prev) => (prev - 1 + filteredCards.length) % filteredCards.length);
  };

  const handleNext = () => {
    if (filteredCards.length === 0) return;
    setIsFlipped(false);
    setCurrentIndex((prev) => (prev + 1) % filteredCards.length);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;

      if (e.code === 'Space') {
        e.preventDefault();
        setIsFlipped((f) => !f);
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        handleNext();
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        handlePrev();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  return (
    <section className="mx-auto w-full max-w-3xl space-y-4 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-neutral-800 bg-neutral-950 p-4 text-neutral-100">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">{G12_PHYSICS_FLASHCARDS.title}</h2>
          <p className="text-xs text-neutral-400">
            Session Date: {clientToday} • Mastered: {masteredCount}/{G12_PHYSICS_FLASHCARDS.total_flashcards} • Needs Review: {reviewCount}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleShuffle}
            className="rounded-xl border border-neutral-700 bg-neutral-900 px-3 py-1.5 text-xs font-medium hover:bg-neutral-800"
          >
            Shuffle All
          </button>
          {shuffledOrder && (
            <button
              type="button"
              onClick={handleResetOrder}
              className="rounded-xl border border-neutral-700 bg-neutral-900 px-3 py-1.5 text-xs font-medium text-neutral-300 hover:bg-neutral-800"
            >
              Chapter Order
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <select
          aria-label="Filter by chapter"
          value={String(selectedChapter)}
          onChange={(e) =>
            setSelectedChapter(e.target.value === 'all' ? 'all' : Number(e.target.value))
          }
          className="rounded-xl border border-neutral-800 bg-neutral-950 px-3 py-2 text-sm text-neutral-100"
        >
          <option value="all">All Chapters ({G12_PHYSICS_FLASHCARDS.total_flashcards})</option>
          {G12_PHYSICS_FLASHCARDS.by_chapter.map((ch) => (
            <option key={ch.chapter} value={ch.chapter}>
              Ch. {ch.chapter}: {ch.title} ({ch.definitions.length})
            </option>
          ))}
        </select>

        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search term, formula, or definition..."
          className="rounded-xl border border-neutral-800 bg-neutral-950 px-3 py-2 text-sm text-neutral-100 placeholder:text-neutral-500"
        />

        <button
          type="button"
          onClick={() => setOnlyReview((v) => !v)}
          className={`rounded-xl border px-3 py-2 text-sm font-medium transition ${
            onlyReview
              ? 'border-emerald-500 bg-emerald-950/60 text-emerald-300'
              : 'border-neutral-800 bg-neutral-950 text-neutral-300 hover:bg-neutral-900'
          }`}
        >
          {onlyReview ? 'Showing: Needs Review' : 'Filter: Needs Review'}
        </button>
      </div>

      {!activeCard ? (
        <div className="rounded-2xl border border-neutral-800 bg-neutral-950 p-8 text-center text-sm text-neutral-400">
          No flashcards match your current chapter, search, or review filter.
        </div>
      ) : (
        <>
          <div
            onClick={() => setIsFlipped((f) => !f)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter') setIsFlipped((f) => !f);
            }}
            className="min-h-[280px] cursor-pointer rounded-3xl border border-neutral-800 bg-neutral-950 p-6 text-neutral-100 shadow-lg transition hover:border-neutral-700"
          >
            <div className="mb-4 flex items-center justify-between gap-2 text-xs text-neutral-400">
              <span>
                {activeCard.chapterLabel} • {activeCard.id}
              </span>
              <span className="rounded-full border border-neutral-700 px-2.5 py-0.5 text-[11px] uppercase tracking-wider">
                {activeReview?.status ?? 'unseen'}
              </span>
            </div>

            {!isFlipped ? (
              <div className="flex min-h-[180px] flex-col items-center justify-center text-center">
                <span className="mb-2 text-xs uppercase tracking-widest text-neutral-500">
                  Term (Click or Press Space to Flip)
                </span>
                <h3 className="text-2xl font-bold leading-snug text-white">{activeCard.term}</h3>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
                  Definition &amp; Key Details — {activeCard.term}
                </div>
                {activeCard.definition && (
                  <p className="text-sm leading-relaxed text-neutral-100">{activeCard.definition}</p>
                )}
                {activeCard.formula && (
                  <div className="rounded-xl border border-neutral-800 bg-neutral-900 px-3.5 py-2 font-mono text-sm text-amber-300">
                    Formula: {activeCard.formula}
                  </div>
                )}
                {activeCard.symbols && Object.keys(activeCard.symbols).length > 0 && (
                  <div className="text-xs text-neutral-300">
                    <span className="font-semibold text-neutral-200">Symbols: </span>
                    {Object.entries(activeCard.symbols)
                      .map(([k, v]) => `${k} = ${v}`)
                      .join(' • ')}
                  </div>
                )}
                {activeCard.example && (
                  <div className="font-mono text-xs text-neutral-300">
                    Example: {activeCard.example}
                  </div>
                )}
                {activeCard.notes && activeCard.notes.length > 0 && (
                  <ul className="list-disc space-y-1 pl-5 text-xs text-neutral-300">
                    {activeCard.notes.map((note, idx) => (
                      <li key={idx}>{note}</li>
                    ))}
                  </ul>
                )}
                {activeCard.fm && activeCard.am && (
                  <div className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
                    <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-3">
                      <div className="mb-1 font-semibold text-sky-300">FM</div>
                      <ul className="list-disc space-y-1 pl-4 text-neutral-300">
                        {activeCard.fm.map((item, i) => (
                          <li key={i}>{item}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-3">
                      <div className="mb-1 font-semibold text-purple-300">AM</div>
                      <ul className="list-disc space-y-1 pl-4 text-neutral-300">
                        {activeCard.am.map((item, i) => (
                          <li key={i}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-neutral-800 bg-neutral-950 p-3 text-neutral-100">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handlePrev}
                className="rounded-xl border border-neutral-700 bg-neutral-900 px-3.5 py-2 text-xs font-medium hover:bg-neutral-800"
              >
                ← Prev
              </button>
              <span className="px-2 text-xs text-neutral-400">
                Card {currentIndex + 1} of {filteredCards.length}
              </span>
              <button
                type="button"
                onClick={handleNext}
                className="rounded-xl border border-neutral-700 bg-neutral-900 px-3.5 py-2 text-xs font-medium hover:bg-neutral-800"
              >
                Next →
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleMarkStatus('review')}
                className="rounded-xl border border-amber-700/70 bg-amber-950/50 px-3.5 py-2 text-xs font-medium text-amber-200 hover:bg-amber-900/50"
              >
                Needs Review
              </button>
              <button
                type="button"
                onClick={() => handleMarkStatus('mastered')}
                className="rounded-xl border border-emerald-700/70 bg-emerald-950/60 px-3.5 py-2 text-xs font-medium text-emerald-200 hover:bg-emerald-900/60"
              >
                Mastered
              </button>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
