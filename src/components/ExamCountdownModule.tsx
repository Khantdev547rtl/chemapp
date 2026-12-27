'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Bell, BellRing, Calendar, Sparkles, RefreshCw, X } from 'lucide-react';

const EXAM_START = new Date('2027-03-10T09:00:00+06:30').getTime();
const EXAM_END = new Date('2027-03-16T17:00:00+06:30').getTime();
const ALERT_STORAGE_KEY = 'ttpt_exam_alert_enabled_v1';
const MOTIVATION_CACHE_KEY = 'ttpt_coze_mm_motivation_v1';

const FALLBACK_MYANMAR_MOTIVATION = [
  '\u1019\u1010\u103a\u101c 10 \u101b\u1000\u103a\u1019\u103e 16 \u101b\u1000\u103a\u1021\u1011\u102d \u1005\u102c\u1019\u1031\u1038\u1015\u103d\u1032\u1000\u103c\u102e\u1038\u1021\u1010\u103d\u1000\u103a \u101a\u1014\u1031\u1037\u1005\u102d\u102f\u1000\u103a\u1011\u102f\u1010\u103a\u101c\u102d\u102f\u1000\u103a\u101e\u1031\u102c \u1000\u103c\u102d\u102f\u1038\u1005\u102c\u1038\u1021\u102c\u1038\u1011\u102f\u1010\u103a\u1019\u103e\u102f\u1010\u102d\u102f\u1004\u103a\u1038\u101e\u100a\u103a \u1021\u1031\u102c\u1004\u103a\u1019\u103c\u1004\u103a\u1019\u103e\u102f\u1021\u1010\u103d\u1000\u103a \u1021\u102f\u1010\u103a\u1019\u103c\u1005\u103a\u1016\u103c\u1005\u103a\u1015\u102b\u101e\u100a\u103a\u104b',
  '\u1014\u1031\u1037\u1005\u1009\u103a \u1021\u1001\u103b\u102d\u1014\u103a\u1014\u100a\u103a\u1038\u1014\u100a\u1038\u1005\u102e \u1015\u102f\u1036\u1019\u103e\u1014\u103a\u101c\u1031\u1037\u101c\u102c\u1001\u103c\u1004\u103a\u1038\u1016\u103c\u1004\u1037\u103a \u1001\u1000\u103a\u1001\u1032\u101e\u1031\u102c \u1018\u102c\u101e\u102c\u101b\u1015\u103a\u1019\u103b\u102c\u1038\u1000\u102d\u102f\u101c\u100a\u103a\u1038 \u1021\u101c\u103d\u101a\u103a\u1010\u1000\u1030 \u1021\u1031\u102c\u1004\u103a\u1019\u103c\u1004\u103a\u1014\u102d\u102f\u1004\u103a\u1015\u102b\u101e\u100a\u103a\u104b',
  '\u1005\u102d\u1010\u103a\u1000\u102d\u102f \u1010\u100a\u103a\u1004\u103c\u1032\u1019\u103a\u1005\u103d\u102c\u1011\u102c\u1038\u1015\u103c\u102e\u1038 \u1000\u102d\u102f\u101a\u1037\u103a\u1000\u102d\u102f\u101a\u103a\u1000\u102d\u102f \u101a\u102f\u1036\u1000\u103c\u100a\u103a\u1015\u102b \u2014 \u1021\u1031\u102c\u1004\u103a\u101c\u1000\u103a\u1019\u103e\u1010\u103a\u101e\u100a\u103a \u101e\u1004\u1037\u103a\u101c\u1000\u103a\u1011\u1032\u1010\u103d\u1004\u103a \u101b\u103e\u102d\u1014\u1031\u1015\u102b\u1015\u103c\u102e\u104b',
].join('\n');

const EXAM_DAYS = [
  { label: 'Day 1', date: 'Mar 10, 2027' },
  { label: 'Day 2', date: 'Mar 11, 2027' },
  { label: 'Day 3', date: 'Mar 12, 2027' },
  { label: 'Day 4', date: 'Mar 13, 2027' },
  { label: 'Day 5', date: 'Mar 14, 2027' },
  { label: 'Day 6', date: 'Mar 15, 2027' },
  { label: 'Day 7', date: 'Mar 16, 2027' },
];

function getCountdownParts(nowMs: number) {
  const diffToStart = EXAM_START - nowMs;
  const daysLeft = Math.max(0, Math.ceil(diffToStart / (1000 * 60 * 60 * 24)));

  let statusLabel = 'Upcoming Final Exam';
  if (nowMs >= EXAM_START && nowMs <= EXAM_END) {
    statusLabel = 'Exam Week In Progress';
  } else if (nowMs > EXAM_END) {
    statusLabel = 'Exam Period Completed';
  }

  const clamped = Math.max(0, diffToStart);
  const days = Math.floor(clamped / (1000 * 60 * 60 * 24));
  const hours = Math.floor((clamped / (1000 * 60 * 60)) % 24);
  const minutes = Math.floor((clamped / (1000 * 60)) % 60);
  const seconds = Math.floor((clamped / 1000) % 60);

  return { daysLeft, days, hours, minutes, seconds, statusLabel };
}

interface ExamCountdownModuleProps {
  variant?: 'page' | 'modal';
  onClose?: () => void;
}

export default function ExamCountdownModule({
  variant = 'page',
  onClose,
}: ExamCountdownModuleProps) {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [alertEnabled, setAlertEnabled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return localStorage.getItem(ALERT_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [alertBanner, setAlertBanner] = useState<string | null>(null);
  const [motivation, setMotivation] = useState<string>(() => {
    if (typeof window === 'undefined') return FALLBACK_MYANMAR_MOTIVATION;
    try {
      return localStorage.getItem(MOTIVATION_CACHE_KEY) || FALLBACK_MYANMAR_MOTIVATION;
    } catch {
      return FALLBACK_MYANMAR_MOTIVATION;
    }
  });
  const [loadingAi, setLoadingAi] = useState<boolean>(false);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const countdown = useMemo(() => getCountdownParts(nowMs), [nowMs]);

  const fetchMyanmarMotivation = useCallback(async (daysRemaining: number) => {
    setLoadingAi(true);
    try {
      const res = await fetch('/api/explain', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'motivation',
          daysLeft: daysRemaining,
          examWindow: 'March 10, 2027 to March 16, 2027',
        }),
      });
      const data = await res.json();
      if (res.ok && data.explanation) {
        setMotivation(data.explanation);
        try {
          localStorage.setItem(MOTIVATION_CACHE_KEY, data.explanation);
        } catch {
          // ignore storage errors
        }
      }
    } catch {
      // keep current or fallback motivation
    } finally {
      setLoadingAi(false);
    }
  }, []);

  useEffect(() => {
    const initialDays = getCountdownParts(Date.now()).daysLeft;
    const timer = window.setTimeout(() => {
      void fetchMyanmarMotivation(initialDays);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [fetchMyanmarMotivation]);

  const handleToggleAlert = async () => {
    const nextState = !alertEnabled;
    setAlertEnabled(nextState);
    try {
      localStorage.setItem(ALERT_STORAGE_KEY, nextState ? '1' : '0');
    } catch {
      // ignore storage errors
    }

    if (nextState) {
      if (typeof window !== 'undefined' && 'Notification' in window) {
        if (Notification.permission === 'default') {
          await Notification.requestPermission();
        }
        if (Notification.permission === 'granted') {
          new Notification('TTPT-Study Exam Alert', {
            body: `Final Exam: Mar 10 - Mar 16, 2027 (${countdown.daysLeft} days left)`,
          });
        }
      }
      setAlertBanner(
        `Exam alarm active for all users - Mar 10 to Mar 16, 2027 (${countdown.daysLeft} days remaining).`
      );
    } else {
      setAlertBanner('Exam alarm paused.');
    }
  };

  return (
    <div
      className={
        variant === 'modal'
          ? 'ios-surface w-full max-w-xl mx-auto p-5 sm:p-6 space-y-5 max-h-[88vh] overflow-y-auto ios-animate-in'
          : 'ios-surface w-full p-5 sm:p-8 space-y-6 ios-animate-in'
      }
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--ios-accent)]">
            <Calendar className="w-3.5 h-3.5" />
            {countdown.statusLabel}
          </span>
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight mt-1">
            March 10, 2027 - March 16, 2027
          </h2>
          <p className="text-xs sm:text-sm text-[var(--ios-text-secondary)] mt-0.5">
            {countdown.daysLeft} days left until exam start (7-day exam window)
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleToggleAlert}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold active:scale-95 transition border ${
              alertEnabled
                ? 'bg-[var(--ios-accent)] text-[var(--ios-accent-text)] border-transparent'
                : 'bg-[var(--ios-card)] text-[var(--ios-text)] border-[var(--ios-border)]'
            }`}
          >
            {alertEnabled ? (
              <BellRing className="w-3.5 h-3.5" />
            ) : (
              <Bell className="w-3.5 h-3.5" />
            )}
            <span>{alertEnabled ? 'Alarm On' : 'Set Alarm'}</span>
          </button>

          {variant === 'modal' && onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close exam countdown popup"
              className="w-9 h-9 rounded-full bg-[var(--ios-bg)] border border-[var(--ios-hairline)] flex items-center justify-center active:scale-95 transition"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {alertBanner && (
        <div className="px-3.5 py-2.5 ios-squircle border border-[var(--ios-accent)]/30 bg-[var(--ios-accent-soft)] text-xs font-medium text-[var(--ios-accent)]">
          {alertBanner}
        </div>
      )}

      <div className="grid grid-cols-4 gap-2.5 sm:gap-3 text-center">
        {[
          { label: 'Days', value: countdown.days },
          { label: 'Hours', value: countdown.hours },
          { label: 'Minutes', value: countdown.minutes },
          { label: 'Seconds', value: countdown.seconds },
        ].map((unit) => (
          <div
            key={unit.label}
            className="p-3 sm:p-4 ios-squircle bg-[var(--ios-bg)]/80 border border-[var(--ios-hairline)]"
          >
            <div className="text-xl sm:text-3xl font-bold tracking-tight tabular-nums">
              {String(unit.value).padStart(2, '0')}
            </div>
            <div className="text-[11px] font-medium text-[var(--ios-text-tertiary)] mt-1">
              {unit.label}
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {EXAM_DAYS.map((d) => (
          <div
            key={d.date}
            className="px-3 py-2 rounded-xl bg-[var(--ios-bg)]/50 border border-[var(--ios-hairline)] flex items-center justify-between text-xs"
          >
            <span className="font-semibold text-[var(--ios-accent)]">{d.label}</span>
            <span className="text-[var(--ios-text-secondary)]">{d.date}</span>
          </div>
        ))}
      </div>

      <div className="p-4 ios-squircle border border-[var(--ios-hairline)] bg-[var(--ios-bg)]/70 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[var(--ios-accent)]">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Coze Motivation</span>
          </div>
          <button
            type="button"
            onClick={() => void fetchMyanmarMotivation(countdown.daysLeft)}
            disabled={loadingAi}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-[var(--ios-border)] bg-[var(--ios-card)] text-[11px] font-semibold active:scale-95 transition disabled:opacity-60"
          >
            <RefreshCw className={`w-3 h-3 ${loadingAi ? 'animate-spin' : ''}`} />
            <span>{loadingAi ? 'Loading...' : 'New Note'}</span>
          </button>
        </div>

        <p className="text-sm leading-relaxed whitespace-pre-line text-[var(--ios-text)]">
          {motivation}
        </p>
      </div>
    </div>
  );
}
