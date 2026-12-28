'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  QuizData,
  Chapter,
  QuestionSet,
  QuestionType,
  BaseQuestion,
  KeyTerm,
  MistakeRecord,
} from '@/types/quiz';
import { MasteryMap } from '@/types/study';
import {
  cacheChapterShards,
  loadCachedChaptersFromIDB,
  loadMastery,
  recordMasteryAttempt,
  loadBookmarks,
  toggleBookmarkId,
  loadMutedPref,
  saveMutedPref,
} from '@/lib/storage';
import {
  AutoAlarmConfig,
  loadAndAutoSetAlarm,
  requestOutOfAppNotificationPermission,
  saveAlarmConfig,
  sendRealtimeOutOfAppNotification,
} from '@/lib/studySync';
import { buildInstantNote } from '@/lib/studyNote';
import QuizEngine, { getQuestionKey } from '@/components/QuizEngine';
import FlashcardDeck from '@/components/FlashcardDeck';
import PhysicsOneMarkQuiz, {
  PhysicsQType,
  UnifiedPhysicsQuestion,
} from '@/components/PhysicsOneMarkQuiz';
import ExamModeModal from '@/components/ExamModeModal';
import ExamCountdownModule from '@/components/ExamCountdownModule';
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
  Shuffle,
  AlertCircle,
  Trash2,
  CreditCard,
  Volume2,
  VolumeX,
  GraduationCap,
  BarChart3,
  Star,
  Calendar,
  Sparkles,
  Bell,
  FlaskConical,
  Atom,
} from 'lucide-react';

interface ActiveQuiz {
  title: string;
  subtitle: string;
  type: QuestionType | 'MIXED';
  instruction: string;
  questions: BaseQuestion[];
  durationMinutes?: number;
  lockAfterSubmit?: boolean;
}

type FilterMode = 'ALL' | QuestionType;
type MainTab = 'chapters' | 'terms' | 'mistakes';
type SubjectWorkspace = 'hub' | 'chemistry' | 'physics';

interface PhysicsChapterBank {
  chapter: number;
  title: string;
  true_false?: { id: string; question: string; answer: boolean; note?: string }[];
  fill_in_the_blank?: { id: string; question: string; answer: string; note?: string }[];
  choose?: {
    id: string;
    question: string;
    options: Record<string, string>;
    answer: string;
    answer_text?: string;
    note?: string;
  }[];
}

interface PhysicsYearPaper {
  year: number;
  paper_name: string;
  section_a?: {
    true_false?: { no: string; question: string; answer: boolean }[];
    fill_in_the_blank?: { no: string; question: string; answer: string }[];
    choose?: {
      no: string;
      question: string;
      options: Record<string, string>;
      answer: string;
    }[];
  };
}

interface PhysicsBankFile {
  title: string;
  by_chapter: PhysicsChapterBank[];
  old_questions_by_year?: PhysicsYearPaper[];
}

function extractChapterQuestions(
  ch: PhysicsChapterBank,
  qType: PhysicsQType
): UnifiedPhysicsQuestion[] {
  const list: UnifiedPhysicsQuestion[] = [];
  const label = `Ch ${ch.chapter}: ${ch.title}`;

  if (qType === 'ALL' || qType === 'TRUE_FALSE') {
    (ch.true_false || []).forEach((item) => {
      list.push({
        id: item.id,
        chapterLabel: label,
        qType: 'TRUE_FALSE',
        question: item.question,
        answer: item.answer,
        note: item.note,
      });
    });
  }

  if (qType === 'ALL' || qType === 'CHOOSE') {
    (ch.choose || []).forEach((item) => {
      list.push({
        id: item.id,
        chapterLabel: label,
        qType: 'CHOOSE',
        question: item.question,
        options: item.options,
        answer: item.answer,
        answerText: item.answer_text,
        note: item.note,
      });
    });
  }

  if (qType === 'ALL' || qType === 'FILL_IN_THE_BLANK') {
    (ch.fill_in_the_blank || []).forEach((item) => {
      list.push({
        id: item.id,
        chapterLabel: label,
        qType: 'FILL_IN_THE_BLANK',
        question: item.question,
        answer: item.answer,
        note: item.note,
      });
    });
  }

  return list;
}

function extractYearPaperQuestions(
  paper: PhysicsYearPaper,
  qType: PhysicsQType
): UnifiedPhysicsQuestion[] {
  const list: UnifiedPhysicsQuestion[] = [];
  const sec = paper.section_a;
  if (!sec) return list;

  if (qType === 'ALL' || qType === 'TRUE_FALSE') {
    (sec.true_false || []).forEach((item, i) => {
      list.push({
        id: `${paper.year}_TF_${i}`,
        chapterLabel: paper.paper_name,
        qType: 'TRUE_FALSE',
        question: `${item.no} ${item.question}`,
        answer: item.answer,
      });
    });
  }

  if (qType === 'ALL' || qType === 'CHOOSE') {
    (sec.choose || []).forEach((item, i) => {
      list.push({
        id: `${paper.year}_CH_${i}`,
        chapterLabel: paper.paper_name,
        qType: 'CHOOSE',
        question: `${item.no} ${item.question}`,
        options: item.options,
        answer: item.answer,
      });
    });
  }

  if (qType === 'ALL' || qType === 'FILL_IN_THE_BLANK') {
    (sec.fill_in_the_blank || []).forEach((item, i) => {
      list.push({
        id: `${paper.year}_FIB_${i}`,
        chapterLabel: paper.paper_name,
        qType: 'FILL_IN_THE_BLANK',
        question: `${item.no} ${item.question}`,
        answer: item.answer,
      });
    });
  }

  return list;
}

const FILTER_OPTIONS: { id: FilterMode; label: string }[] = [
  { id: 'ALL', label: 'All Types' },
  { id: 'MULTIPLE_CHOICE', label: 'MCQ' },
  { id: 'FILL_IN_THE_BLANKS', label: 'Fill Blanks' },
  { id: 'TRUE_OR_FALSE', label: 'True / False' },
];

const MISTAKES_STORAGE_KEY = 'ttpt-study-mistakes-v1';

function shuffleList<T>(list: T[]): T[] {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export default function Home() {

const [physics2Terms, setPhysics2Terms] = useState<any[]>([]);
useEffect(() => {
  fetch('/data/physics2.json')
    .then((r) => (r.ok ? r.json() : null))
    .then((data) => {
      if (!data?.by_chapter) return;
      const flattened: any[] = [];
      for (const ch of data.by_chapter) {
        for (const d of ch.definitions || []) {
          flattened.push({
            term: d.term,
            definition: d.formula ? `${d.definition || ''} — Formula: ${d.formula}` : (d.definition || ''),
            chapter: `[Physics] Ch. ${ch.chapter}: ${ch.title}`,
          });
        }
      }
      setPhysics2Terms(flattened);
    })
    .catch(() => {});
}, []);

  const [data, setData] = useState<QuizData | null>(null);
  const [physicsBank, setPhysicsBank] = useState<PhysicsBankFile | null>(null);
  const [subjectWorkspace, setSubjectWorkspace] = useState<SubjectWorkspace>('hub');
  const [physicsQType, setPhysicsQType] = useState<PhysicsQType>('ALL');
  const [physicsSourceMode, setPhysicsSourceMode] = useState<'chapters' | 'years'>('chapters');
  const [activePhysicsQuiz, setActivePhysicsQuiz] = useState<{
    title: string;
    subtitle: string;
    questions: UnifiedPhysicsQuestion[];
  } | null>(null);
  const [selectedChapter, setSelectedChapter] = useState<Chapter | null>(null);
  const [activeQuiz, setActiveQuiz] = useState<ActiveQuiz | null>(null);
  const [examModalOpen, setExamModalOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'home' | 'exam'>('home');
  const [tab, setTab] = useState<MainTab>('chapters');
  const [termsView, setTermsView] = useState<'list' | 'flashcards'>('flashcards');
  const [mistakesSubView, setMistakesSubView] = useState<'mistakes' | 'bookmarks' | 'mastery'>(
    'mistakes'
  );
  const [filterType, setFilterType] = useState<FilterMode>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [muted, setMuted] = useState<boolean>(() => loadMutedPref());
  const [bookmarks, setBookmarks] = useState<string[]>(() => loadBookmarks());
  const [mastery, setMastery] = useState<MasteryMap>(() => loadMastery());
  const [alarmConfig, setAlarmConfig] = useState<AutoAlarmConfig>(() => loadAndAutoSetAlarm('2026-01-01'));
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  const [mistakes, setMistakes] = useState<MistakeRecord[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = localStorage.getItem(MISTAKES_STORAGE_KEY);
      if (raw) return JSON.parse(raw) as MistakeRecord[];
      const legacy = localStorage.getItem('chem-g12-mistakes-v1');
      return legacy ? (JSON.parse(legacy) as MistakeRecord[]) : [];
    } catch {
      return [];
    }
  });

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
    try {
      localStorage.setItem(MISTAKES_STORAGE_KEY, JSON.stringify(mistakes));
    } catch {
      // ignore storage quota errors
    }
  }, [mistakes]);

  useEffect(() => {
    const syncAlarmAndNotify = () => {
      const now = new Date();
      const dateKey = now.toISOString().slice(0, 10);
      const currentCfg = loadAndAutoSetAlarm(dateKey);
      setAlarmConfig(currentCfg);
      if (!currentCfg.enabled || !currentCfg.outOfAppAlerts) return;

      const slotKey = `${dateKey}-${currentCfg.hour}:${currentCfg.minute}`;

      if (
        now.getHours() === currentCfg.hour &&
        now.getMinutes() === currentCfg.minute &&
        currentCfg.lastNotifiedSlot !== slotKey
      ) {
        const updated: AutoAlarmConfig = { ...currentCfg, lastNotifiedSlot: slotKey };
        saveAlarmConfig(updated);
        setAlarmConfig(updated);
        void sendRealtimeOutOfAppNotification(
          'TTPT-Study Auto Alarm',
          `Daily Grade 12 Chemistry & Physics session (${mistakes.length} mistakes pending review).`,
          slotKey
        );
      }
    };

    syncAlarmAndNotify();
    const timer = window.setInterval(syncAlarmAndNotify, 30000);
    return () => window.clearInterval(timer);
  }, [mistakes.length]);

  useEffect(() => {
    let active = true;
    loadCachedChaptersFromIDB().then((cached) => {
      if (active && cached.length > 0) {
        setData((prev) => prev ?? { title: 'Chemistry & Physics', total_pages: 0, chapters: cached });
      }
    });

    fetch('/data/physics.json')
      .then((res) => (res.ok ? res.json() : null))
      .then((pJson: PhysicsBankFile | null) => {
        if (active && pJson) setPhysicsBank(pJson);
      })
      .catch(() => {});

    fetch('/data/questions.json')
      .then((res) => res.json())
      .then((json: QuizData) => {
        if (!active) return;
        setData(json);
        cacheChapterShards(json.chapters);
      })
      .catch(() => {
        // stay on IndexedDB cached chapters if offline
      });

    return () => {
      active = false;
    };
  }, []);

  const removeResolvedMistakeById = useCallback((id: string) => {
    setMistakes((prev) => {
      const exists = prev.some((m) => m.id === id);
      if (!exists) return prev;
      setStatusBanner('Answered correctly — removed from Mistakes automatically.');
      return prev.filter((m) => m.id !== id);
    });
  }, []);

  const handleToggleMute = () => {
    setMuted((m) => {
      const next = !m;
      saveMutedPref(next);
      return next;
    });
  };

  const handleToggleBookmark = useCallback((id: string) => {
    setBookmarks(toggleBookmarkId(id));
  }, []);

  const handleRecordAttempt = useCallback((chapter: string, qType: QuestionType, ok: boolean) => {
    setMastery(recordMasteryAttempt(chapter, qType, ok));
  }, []);

  const handleRecordMistake = useCallback(
    (q: BaseQuestion, userAnswer: string, qType: QuestionType) => {
      const id = getQuestionKey(q, qType);
      setMistakes((prev) => {
        const existing = prev.find((m) => m.id === id);
        if (existing) {
          return prev.map((m) =>
            m.id === id
              ? {
                  ...m,
                  userAnswer,
                  wrongCount: m.wrongCount + 1,
                  updatedAt: new Date().toISOString(),
                }
              : m
          );
        }
        return [
          {
            id,
            chapter: q.sourceLabel || 'Chemistry',
            type: qType,
            question: { ...q, type: qType },
            userAnswer,
            wrongCount: 1,
            updatedAt: new Date().toISOString(),
          },
          ...prev,
        ];
      });
    },
    []
  );

  const handleChemistryAttempt = useCallback(
    (chapter: string, qType: QuestionType, ok: boolean) => {
      handleRecordAttempt(chapter, qType, ok);
      if (ok && activeQuiz) {
        const match = activeQuiz.questions.find(
          (q) => (q.sourceLabel || 'Chemistry') === chapter && (q.type || qType) === qType
        );
        if (match) {
          removeResolvedMistakeById(getQuestionKey(match, qType));
        }
      }
    },
    [activeQuiz, handleRecordAttempt, removeResolvedMistakeById]
  );

  const handlePhysicsAttemptResult = useCallback(
    (item: UnifiedPhysicsQuestion, userAnswerText: string, isCorrect: boolean) => {
      const mistakeId = `PHY::${item.id}`;
      const mappedType: QuestionType =
        item.qType === 'TRUE_FALSE'
          ? 'TRUE_OR_FALSE'
          : item.qType === 'CHOOSE'
          ? 'MULTIPLE_CHOICE'
          : 'FILL_IN_THE_BLANKS';

      if (isCorrect) {
        removeResolvedMistakeById(mistakeId);
        return;
      }

      const instantNote = buildInstantNote({
        subject: 'Physics',
        question: item.question,
        correctAnswer: String(item.answerText || item.answer),
        userAnswer: userAnswerText,
        isCorrect: false,
        existingNote: item.note,
      });

      setMistakes((prev) => {
        const existing = prev.find((m) => m.id === mistakeId);
        if (existing) {
          return prev.map((m) =>
            m.id === mistakeId
              ? {
                  ...m,
                  userAnswer: userAnswerText,
                  wrongCount: m.wrongCount + 1,
                  updatedAt: new Date().toISOString(),
                }
              : m
          );
        }
        const parsedNum = String(Number(String(item.id).replace(/\D+/g, '')) || 1);
        const qObj: BaseQuestion = {
          number: parsedNum,
          type: mappedType,
          sourceLabel: `Physics • ${item.chapterLabel} • ${instantNote.replaceAll('**', '')}`,
          question: item.question,
          answer: String(item.answerText || item.answer),
        };
        return [
          {
            id: mistakeId,
            chapter: `Physics • ${item.chapterLabel}`,
            type: mappedType,
            question: qObj,
            userAnswer: userAnswerText,
            wrongCount: 1,
            updatedAt: new Date().toISOString(),
          },
          ...prev,
        ];
      });
    },
    [removeResolvedMistakeById]
  );

  const handleEnableOutOfAppNoti = async () => {
    const perm = await requestOutOfAppNotificationPermission();
    const todayStr = new Date().toISOString().slice(0, 10);
    const updated: AutoAlarmConfig = {
      ...loadAndAutoSetAlarm(todayStr),
      enabled: true,
      outOfAppAlerts: perm === 'granted',
    };
    saveAlarmConfig(updated);
    setAlarmConfig(updated);

    if (perm === 'granted') {
      await sendRealtimeOutOfAppNotification(
        'TTPT-Study Auto Alarm Active',
        `Auto-scheduled at ${String(updated.hour).padStart(2, '0')}:${String(
          updated.minute
        ).padStart(2, '0')} daily for Chemistry & Physics.`
      );
      setStatusBanner('Auto alarm set & out-of-app realtime notification enabled.');
    } else {
      setStatusBanner(
        'Auto alarm saved in localStorage. Allow browser notifications for out-of-app alerts.'
      );
    }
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
        const terms: KeyTerm[] = [
          ...(ch.key_terms || []),
          ...(ch.sections?.flatMap((s) => s.key_terms || []) || []),
        ]
          .map((kt) => ({ ...kt, chapter: ch.chapter }))
          .filter((kt) => {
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

  const allFlattenedTerms = useMemo(
    () => filteredTermGroups.flatMap((g) => g.terms),
    [filteredTermGroups]
  );

  const bookmarkedQuestions = useMemo(() => {
    if (!data || bookmarks.length === 0) return [];
    const map = new Map<string, BaseQuestion>();
    data.chapters.forEach((ch) => {
      (ch.question_sets || []).forEach((qs) =>
        qs.questions.forEach((q) => {
          const item: BaseQuestion = { ...q, type: qs.type, sourceLabel: ch.chapter };
          map.set(getQuestionKey(item, qs.type), item);
        })
      );
      (ch.sections || []).forEach((sec) =>
        sec.question_sets.forEach((qs) =>
          qs.questions.forEach((q) => {
            const item: BaseQuestion = { ...q, type: qs.type, sourceLabel: ch.chapter };
            map.set(getQuestionKey(item, qs.type), item);
          })
        )
      );
    });
    return bookmarks.map((id) => map.get(id)).filter((x): x is BaseQuestion => Boolean(x));
  }, [data, bookmarks]);

  const masteryRows = useMemo(() => {
    return Object.entries(mastery)
      .map(([key, entry]) => {
        const [chapter, qType] = key.split('::');
        const acc = entry.attempts > 0 ? Math.round((entry.correct / entry.attempts) * 100) : 0;
        return { key, chapter, qType, ...entry, acc };
      })
      .sort((a, b) => a.acc - b.acc);
  }, [mastery]);

  const startRandomDrill = (count: number, sourceChapters?: Chapter[]) => {
    if (!data) return;
    const pool: BaseQuestion[] = [];
    const targetChapters =
      sourceChapters && sourceChapters.length > 0 ? sourceChapters : data.chapters;

    targetChapters.forEach((ch) => {
      const sets = getAllSetsForChapter(ch);
      sets.forEach((qs) => {
        qs.questions.forEach((q) => {
          pool.push({
            ...q,
            type: qs.type,
            sourceLabel: ch.chapter,
          });
        });
      });
    });

    const picked = shuffleList(pool).slice(0, Math.min(count, pool.length));
    if (picked.length === 0) return;

    setActiveQuiz({
      title:
        sourceChapters && sourceChapters.length === 1
          ? `${sourceChapters[0].chapter} Random Drill`
          : 'Random Chemistry Mix',
      subtitle: `${picked.length} Questions • ${
        filterType === 'ALL' ? 'Mixed Types' : formatType(filterType)
      }`,
      type: filterType === 'ALL' ? 'MIXED' : filterType,
      instruction:
        'Randomized Chemistry questions. Answering a saved mistake correctly removes it automatically.',
      questions: picked,
    });
  };

  const startPhysicsRandomDrill = (count: number) => {
    if (!physicsBank) return;
    const pool: UnifiedPhysicsQuestion[] = [];
    (physicsBank.by_chapter || []).forEach((ch) => {
      pool.push(...extractChapterQuestions(ch, physicsQType));
    });
    const picked = shuffleList(pool).slice(0, Math.min(count, pool.length));
    if (picked.length === 0) return;

    setActivePhysicsQuiz({
      title: 'Random Physics Mix',
      subtitle: `${picked.length} Questions • 1-Mark`,
      questions: picked,
    });
  };

  const startMistakeDrill = () => {
    if (mistakes.length === 0) return;
    const qs: BaseQuestion[] = shuffleList(mistakes).map((m) => ({
      ...m.question,
      type: m.type,
      sourceLabel: m.chapter,
    }));
    setActiveQuiz({
      title: 'Mistake Recovery Drill',
      subtitle: `${qs.length} Saved Mistakes • Auto-Clear on Correct`,
      type: 'MIXED',
      instruction:
        'Answer saved mistakes correctly to automatically remove them from your mistake list.',
      questions: qs,
    });
  };

  const filteredPhysicsChapters = useMemo(() => {
    if (!physicsBank?.by_chapter) return [];
    const q = searchQuery.trim().toLowerCase();
    return physicsBank.by_chapter.filter((ch) => {
      if (!q) return true;
      return (
        String(ch.chapter).includes(q) ||
        `chapter ${ch.chapter}`.includes(q) ||
        ch.title.toLowerCase().includes(q)
      );
    });
  }, [physicsBank, searchQuery]);

  const filteredPhysicsYears = useMemo(() => {
    if (!physicsBank?.old_questions_by_year) return [];
    const q = searchQuery.trim().toLowerCase();
    return physicsBank.old_questions_by_year.filter((paper) => {
      if (!q) return true;
      return String(paper.year).includes(q) || paper.paper_name.toLowerCase().includes(q);
    });
  }, [physicsBank, searchQuery]);

  if (!data) {
    return (
      <div className="min-h-screen w-full flex items-center justify-center px-4">
        <div className="ios-glass px-6 py-4 rounded-full">
          <p className="text-sm font-medium text-[var(--ios-text-secondary)]">
            Loading Study Bank...
          </p>
        </div>
      </div>
    );
  }

  if (activePhysicsQuiz) {
    return (
      <div className="min-h-screen w-full">
        <PhysicsOneMarkQuiz
          title={activePhysicsQuiz.title}
          subtitle={activePhysicsQuiz.subtitle}
          questions={activePhysicsQuiz.questions}
          onBack={() => setActivePhysicsQuiz(null)}
          onAttemptResult={handlePhysicsAttemptResult}
        />
      </div>
    );
  }

  if (activeQuiz) {
    return (
      <div className="min-h-screen w-full">
        <QuizEngine
          title={activeQuiz.title}
          subtitle={activeQuiz.subtitle}
          type={activeQuiz.type}
          instruction={activeQuiz.instruction}
          questions={activeQuiz.questions}
          onBack={() => setActiveQuiz(null)}
          onRecordMistake={handleRecordMistake}
          onRecordAttempt={handleChemistryAttempt}
          bookmarkedIds={bookmarks}
          onToggleBookmark={handleToggleBookmark}
          muted={muted}
          durationMinutes={activeQuiz.durationMinutes}
          lockAfterSubmit={activeQuiz.lockAfterSubmit}
        />
      </div>
    );
  }

  const totalChemQuestions = data.chapters.reduce(
    (sum, ch) =>
      sum +
      (ch.question_sets || []).reduce((sAcc, qs) => sAcc + qs.questions.length, 0) +
      (ch.sections || []).reduce(
        (secAcc, sec) =>
          secAcc + sec.question_sets.reduce((qAcc, qs) => qAcc + qs.questions.length, 0),
        0
      ),
    0
  );

  const totalPhyQuestions = (physicsBank?.by_chapter || []).reduce(
    (sum, ch) => sum + extractChapterQuestions(ch, 'ALL').length,
    0
  );

  const formattedAutoAlarm = `${String(alarmConfig.hour).padStart(2, '0')}:${String(
    alarmConfig.minute
  ).padStart(2, '0')}`;

  return (
    <div className="min-h-screen w-full flex flex-col">
      {examModalOpen && (
        <ExamModeModal
          chapters={data.chapters}
          onClose={() => setExamModalOpen(false)}
          onStartExam={({ title, questions, durationMinutes, lockAfterSubmit }) => {
            setExamModalOpen(false);
            setActiveTab('home');
            setTab('chapters');
            setSubjectWorkspace('chemistry');
            setActiveQuiz({
              title,
              subtitle: `${questions.length} Questions • Timed`,
              type: 'MIXED',
              instruction:
                'Exam simulation active. Use Flag to mark questions for review and watch the timer.',
              questions,
              durationMinutes,
              lockAfterSubmit,
            });
          }}
        />
      )}

      <header className="sticky top-0 z-40 w-full pt-2.5 sm:pt-3.5 px-3.5 sm:px-6 lg:px-8 pointer-events-none">
        <div className="pointer-events-auto max-w-6xl mx-auto h-14 sm:h-15 px-3.5 sm:px-5 rounded-full ios-glass flex items-center justify-between gap-3 shadow-sm">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-2.5 h-2.5 rounded-full bg-[var(--ios-accent)] shrink-0" />
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-bold tracking-tight truncate leading-none">
                TTPT-Study
              </h1>
              <span className="text-[10px] font-medium tracking-wider uppercase text-[var(--ios-text-tertiary)] hidden sm:block mt-0.5 leading-none">
                Grade 12 | 1 Mark Questions
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleEnableOutOfAppNoti()}
              title={`Auto Alarm: ${formattedAutoAlarm} daily`}
              className="liquid-glass-btn inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-semibold"
            >
              <Bell className="w-3.5 h-3.5 text-[var(--ios-accent)]" />
              <span className="hidden md:inline">Auto Alarm {formattedAutoAlarm}</span>
            </button>

            <button
              type="button"
              onClick={handleToggleMute}
              aria-label={muted ? 'Unmute sound effects' : 'Mute sound effects'}
              title={muted ? 'Sound Muted' : 'Sound On'}
              className="w-9 h-9 rounded-full ios-glass flex items-center justify-center text-[var(--ios-text-secondary)] hover:text-[var(--ios-text)] transition"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => setExamModalOpen(true)}
              className="liquid-glass-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs sm:text-sm font-semibold"
            >
              <GraduationCap className="w-4 h-4" />
              <span className="hidden sm:inline">Exam Mode</span>
            </button>

            <button
              type="button"
              onClick={() => setIsDark((d) => !d)}
              aria-label="Toggle color scheme"
              className="w-9 h-9 rounded-full ios-glass flex items-center justify-center text-[var(--ios-text-secondary)] hover:text-[var(--ios-text)] transition"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-32 space-y-4">
        {statusBanner && (
          <div className="ios-surface px-4 py-2.5 flex items-center justify-between gap-3 text-xs font-medium ios-animate-in">
            <span>{statusBanner}</span>
            <button
              type="button"
              onClick={() => setStatusBanner(null)}
              className="text-[var(--ios-text-tertiary)] hover:text-[var(--ios-text)]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {activeTab === 'exam' ? (
          <div className="space-y-4 ios-animate-in">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => setActiveTab('home')}
                className="liquid-glass-btn inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs sm:text-sm font-semibold"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back to Home</span>
              </button>
            </div>
            <ExamCountdownModule />
          </div>
        ) : (
          <>
            {tab === 'chapters' && subjectWorkspace === 'hub' && (
              <div className="space-y-5 ios-animate-in">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div>
                    <h2 className="text-xl sm:text-2xl font-bold tracking-tight">
                      Choose Subject
                    </h2>
                    <p className="text-xs sm:text-sm text-[var(--ios-text-secondary)]">
                      Select a subject border to enter its dedicated workspace. Auto Alarm set for{' '}
                      <strong>{formattedAutoAlarm}</strong> daily.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <button
                    type="button"
                    onClick={() => {
                      setSubjectWorkspace('chemistry');
                      setSelectedChapter(null);
                    }}
                    className="w-full text-left rounded-3xl border-2 border-[var(--ios-accent)]/70 bg-[var(--ios-surface)] hover:border-[var(--ios-accent)] p-6 sm:p-7 transition flex flex-col justify-between gap-5 shadow-sm"
                  >
                    <div className="space-y-3">
                      <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold bg-[var(--ios-accent-soft)] text-[var(--ios-accent)]">
                        <FlaskConical className="w-4 h-4" />
                        <span>CHEMISTRY</span>
                      </div>
                      <h3 className="text-xl sm:text-2xl font-bold">Grade 12 Chemistry</h3>
                      <p className="text-xs sm:text-sm text-[var(--ios-text-secondary)] leading-relaxed">
                        Chapters, MCQ, Fill in the Blanks, True/False, Instant Bold Reason Notes,
                        Flashcards &amp; Mistake Auto-Clear.
                      </p>
                    </div>

                    <div className="flex items-center justify-between pt-3 border-t border-[var(--ios-hairline)] text-xs font-semibold">
                      <span>
                        {data.chapters.length} Chapters • {totalChemQuestions} Questions
                      </span>
                      <span className="inline-flex items-center gap-1 text-[var(--ios-accent)]">
                        Enter Chemistry <ChevronRight className="w-4 h-4" />
                      </span>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setSubjectWorkspace('physics');
                      setSelectedChapter(null);
                    }}
                    className="w-full text-left rounded-3xl border-2 border-[var(--ios-accent)]/70 bg-[var(--ios-surface)] hover:border-[var(--ios-accent)] p-6 sm:p-7 transition flex flex-col justify-between gap-5 shadow-sm"
                  >
                    <div className="space-y-3">
                      <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold bg-[var(--ios-accent-soft)] text-[var(--ios-accent)]">
                        <Atom className="w-4 h-4" />
                        <span>PHYSICS</span>
                      </div>
                      <h3 className="text-xl sm:text-2xl font-bold">Grade 12 Physics</h3>
                      <p className="text-xs sm:text-sm text-[var(--ios-text-secondary)] leading-relaxed">
                        Chapters (Ch 1–13), Past Papers (2024–2026), True/False, Choose, Fill in
                        the Blank, Instant Bold Reason Notes &amp; Mistake Auto-Clear.
                      </p>
                    </div>

                    <div className="flex items-center justify-between pt-3 border-t border-[var(--ios-hairline)] text-xs font-semibold">
                      <span>
                        {(physicsBank?.by_chapter || []).length} Chapters • {totalPhyQuestions}{' '}
                        Questions
                      </span>
                      <span className="inline-flex items-center gap-1 text-[var(--ios-accent)]">
                        Enter Physics <ChevronRight className="w-4 h-4" />
                      </span>
                    </div>
                  </button>
                </div>
              </div>
            )}

            {tab === 'chapters' && subjectWorkspace === 'chemistry' && !selectedChapter && (
              <div className="space-y-5 ios-animate-in">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setSubjectWorkspace('hub')}
                    className="liquid-glass-btn inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs sm:text-sm font-semibold"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>Chemistry &amp; Physics Home</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => startRandomDrill(15)}
                    className="liquid-glass-active inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs sm:text-sm font-semibold"
                  >
                    <Shuffle className="w-4 h-4" />
                    <span>Chemistry Drill (15)</span>
                  </button>
                </div>

                <div className="flex flex-col sm:flex-row gap-3">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-[var(--ios-text-tertiary)] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search Chemistry chapters or topics..."
                      className="w-full pl-10 pr-10 py-2.5 rounded-full ios-surface text-xs sm:text-sm focus:outline-none"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        aria-label="Clear search"
                        className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--ios-text-tertiary)] hover:text-[var(--ios-text)] absolute right-2 top-1/2 -translate-y-1/2"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                    {FILTER_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setFilterType(opt.id)}
                        className={`px-3.5 py-2 rounded-full text-xs font-semibold whitespace-nowrap transition ${
                          filterType === opt.id
                            ? 'liquid-glass-active'
                            : 'liquid-glass-btn text-[var(--ios-text-secondary)]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="border-2 border-[var(--ios-accent)]/40 rounded-3xl p-4 sm:p-5 space-y-4">
                  <div className="flex items-center gap-2">
                    <FlaskConical className="w-5 h-5 text-[var(--ios-accent)]" />
                    <h2 className="text-lg sm:text-xl font-bold">Chemistry Chapters</h2>
                  </div>

                  {filteredChapters.length === 0 ? (
                    <div className="ios-surface p-6 text-center text-sm text-[var(--ios-text-secondary)]">
                      No Chemistry chapters match your current filter or search.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-4">
                      {filteredChapters.map((ch) => {
                        const sets = getAllSetsForChapter(ch);
                        const totalQuestions = sets.reduce(
                          (acc, qs) => acc + qs.questions.length,
                          0
                        );
                        return (
                          <button
                            key={ch.chapter}
                            type="button"
                            onClick={() => setSelectedChapter(ch)}
                            className="w-full ios-surface ios-surface-interactive p-5 text-left flex items-center justify-between gap-4"
                          >
                            <div className="min-w-0 space-y-1">
                              <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--ios-accent-soft)] text-[var(--ios-accent)]">
                                {ch.chapter}
                              </span>
                              <h3 className="text-base font-semibold truncate">{ch.title}</h3>
                              <p className="text-xs text-[var(--ios-text-secondary)]">
                                {sets.length} Question Sets • {totalQuestions} Questions
                              </p>
                            </div>
                            <ChevronRight className="w-4 h-4 text-[var(--ios-text-tertiary)] shrink-0" />
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}

            {tab === 'chapters' && subjectWorkspace === 'physics' && (
              <div className="space-y-5 ios-animate-in">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setSubjectWorkspace('hub')}
                    className="liquid-glass-btn inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs sm:text-sm font-semibold"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>Chemistry &amp; Physics Home</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => startPhysicsRandomDrill(15)}
                    className="liquid-glass-active inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs sm:text-sm font-semibold"
                  >
                    <Shuffle className="w-4 h-4" />
                    <span>Physics Drill (15)</span>
                  </button>
                </div>

                <div className="flex flex-col sm:flex-row gap-3">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-[var(--ios-text-tertiary)] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search Physics chapters or past papers..."
                      className="w-full pl-10 pr-10 py-2.5 rounded-full ios-surface text-xs sm:text-sm focus:outline-none"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        aria-label="Clear search"
                        className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--ios-text-tertiary)] hover:text-[var(--ios-text)] absolute right-2 top-1/2 -translate-y-1/2"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setPhysicsSourceMode('chapters')}
                      className={`px-3.5 py-2 rounded-full text-xs font-semibold transition ${
                        physicsSourceMode === 'chapters' ? 'liquid-glass-active' : 'liquid-glass-btn'
                      }`}
                    >
                      By Chapter (Ch 1–13)
                    </button>
                    <button
                      type="button"
                      onClick={() => setPhysicsSourceMode('years')}
                      className={`px-3.5 py-2 rounded-full text-xs font-semibold transition ${
                        physicsSourceMode === 'years' ? 'liquid-glass-active' : 'liquid-glass-btn'
                      }`}
                    >
                      Past Papers (2024–2026)
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                  {(
                    [
                      { id: 'ALL', label: 'All Types' },
                      { id: 'TRUE_FALSE', label: 'True / False' },
                      { id: 'CHOOSE', label: 'Choose' },
                      { id: 'FILL_IN_THE_BLANK', label: 'Fill in the Blank' },
                    ] as { id: PhysicsQType; label: string }[]
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setPhysicsQType(opt.id)}
                      className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition ${
                        physicsQType === opt.id
                          ? 'liquid-glass-active'
                          : 'liquid-glass-btn text-[var(--ios-text-secondary)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <div className="border-2 border-[var(--ios-accent)]/40 rounded-3xl p-4 sm:p-5 space-y-4">
                  <div className="flex items-center gap-2">
                    <Atom className="w-5 h-5 text-[var(--ios-accent)]" />
                    <h2 className="text-lg sm:text-xl font-bold flex items-center gap-1.5">
                      <span>Physics</span>
                      <Sparkles className="w-4 h-4 text-[var(--ios-accent)]" />
                    </h2>
                  </div>

                  {!physicsBank ? (
                    <div className="ios-surface p-6 text-center text-sm text-[var(--ios-text-secondary)]">
                      Could not find public/data/physics.json. Please place your Physics JSON file
                      at public/data/physics.json.
                    </div>
                  ) : physicsSourceMode === 'chapters' ? (
                    filteredPhysicsChapters.length === 0 ? (
                      <div className="ios-surface p-6 text-center text-sm text-[var(--ios-text-secondary)]">
                        No Physics chapters match your search.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-4">
                        {filteredPhysicsChapters.map((ch) => {
                          const qs = extractChapterQuestions(ch, physicsQType);
                          return (
                            <button
                              key={ch.chapter}
                              type="button"
                              onClick={() =>
                                setActivePhysicsQuiz({
                                  title: `Chapter ${ch.chapter}: ${ch.title}`,
                                  subtitle: `${qs.length} Questions • Physics`,
                                  questions: qs,
                                })
                              }
                              className="w-full ios-surface ios-surface-interactive p-5 text-left flex items-center justify-between gap-4"
                            >
                              <div className="min-w-0 space-y-1">
                                <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--ios-accent-soft)] text-[var(--ios-accent)]">
                                  Chapter {ch.chapter}
                                </span>
                                <h3 className="text-base font-semibold truncate">{ch.title}</h3>
                                <p className="text-xs text-[var(--ios-text-secondary)]">
                                  {qs.length} questions • TF: {(ch.true_false || []).length} •
                                  Choose: {(ch.choose || []).length} • FIB:{' '}
                                  {(ch.fill_in_the_blank || []).length}
                                </p>
                              </div>
                              <ChevronRight className="w-4 h-4 text-[var(--ios-text-tertiary)] shrink-0" />
                            </button>
                          );
                        })}
                      </div>
                    )
                  ) : filteredPhysicsYears.length === 0 ? (
                    <div className="ios-surface p-6 text-center text-sm text-[var(--ios-text-secondary)]">
                      No Physics past papers match your search.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-4">
                      {filteredPhysicsYears.map((paper, idx) => {
                        const qs = extractYearPaperQuestions(paper, physicsQType);
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() =>
                              setActivePhysicsQuiz({
                                title: paper.paper_name,
                                subtitle: `${qs.length} Questions • ${paper.year}`,
                                questions: qs,
                              })
                            }
                            className="w-full ios-surface ios-surface-interactive p-5 text-left flex items-center justify-between gap-4"
                          >
                            <div className="min-w-0 space-y-1">
                              <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--ios-accent-soft)] text-[var(--ios-accent)]">
                                Year {paper.year}
                              </span>
                              <h3 className="text-base font-semibold">{paper.paper_name}</h3>
                              <p className="text-xs text-[var(--ios-text-secondary)]">
                                {qs.length} questions
                              </p>
                            </div>
                            <ChevronRight className="w-4 h-4 text-[var(--ios-text-tertiary)] shrink-0" />
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}

            {tab === 'chapters' && subjectWorkspace === 'chemistry' && selectedChapter && (
              <div className="space-y-4 ios-animate-in">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setSelectedChapter(null)}
                    className="liquid-glass-btn inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs sm:text-sm font-semibold"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>Chemistry Chapters</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => startRandomDrill(10, [selectedChapter])}
                    className="liquid-glass-active inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs sm:text-sm font-semibold"
                  >
                    <Shuffle className="w-4 h-4" />
                    <span>Chapter Drill (10)</span>
                  </button>
                </div>

                <div className="ios-surface p-5 sm:p-6 space-y-2">
                  <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--ios-accent-soft)] text-[var(--ios-accent)]">
                    Chemistry • {selectedChapter.chapter}
                  </span>
                  <h2 className="text-xl sm:text-2xl font-bold">{selectedChapter.title}</h2>
                  {selectedChapter.introduction && (
                    <p className="text-xs sm:text-sm text-[var(--ios-text-secondary)] leading-relaxed">
                      {selectedChapter.introduction}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-4">
                  {getAllSetsForChapter(selectedChapter).map((qs, idx) => {
                    const setMeta = qs as QuestionSet & { id?: string; title?: string };
                    const setLabel = setMeta.title || formatType(qs.type);
                    return (
                      <button
                        key={setMeta.id || `${qs.type}-${idx}`}
                        type="button"
                        onClick={() =>
                          setActiveQuiz({
                            title: setLabel,
                            subtitle: `${selectedChapter.chapter} • ${qs.questions.length} Questions`,
                            type: qs.type,
                            instruction: qs.instruction,
                            questions: qs.questions.map((q) => ({
                              ...q,
                              type: qs.type,
                              sourceLabel: selectedChapter.chapter,
                            })),
                          })
                        }
                        className="w-full ios-surface ios-surface-interactive p-5 text-left flex items-center justify-between gap-4"
                      >
                        <div className="min-w-0 space-y-1">
                          <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--ios-accent-soft)] text-[var(--ios-accent)]">
                            {formatType(qs.type)}
                          </span>
                          <h3 className="text-base font-semibold truncate">{setLabel}</h3>
                          <p className="text-xs text-[var(--ios-text-secondary)]">
                            {qs.questions.length} Questions
                          </p>
                        </div>
                        <ChevronRight className="w-4 h-4 text-[var(--ios-text-tertiary)] shrink-0" />
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {tab === 'terms' && termsView === 'flashcards' && (
              <div className="space-y-4 ios-animate-in">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-lg sm:text-xl font-bold">Key Terms Flashcards</h2>
                  <button
                    type="button"
                    onClick={() => setTermsView('list')}
                    className="liquid-glass-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold"
                  >
                    <ListChecks className="w-4 h-4" />
                    <span>List View</span>
                  </button>
                </div>
                <FlashcardDeck terms={allFlattenedTerms} />
              </div>
            )}

            {tab === 'terms' && termsView === 'list' && (
              <div className="space-y-4 ios-animate-in">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-lg sm:text-xl font-bold">Key Terms Glossary</h2>
                  <button
                    type="button"
                    onClick={() => setTermsView('flashcards')}
                    className="liquid-glass-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold"
                  >
                    <CreditCard className="w-4 h-4" />
                    <span>Flashcards</span>
                  </button>
                </div>
                <div className="space-y-4">
                  {filteredTermGroups.map(({ chapter, terms }) => (
                    <div key={chapter.chapter} className="ios-surface p-5 space-y-3">
                      <h3 className="text-sm font-bold text-[var(--ios-accent)]">
                        {chapter.chapter}: {chapter.title}
                      </h3>
                      <div className="divide-y divide-[var(--ios-hairline)]">
                        {([...(terms || []), ...physics2Terms]).map((kt, i) => (
                          <div key={i} className="py-2.5 space-y-1">
                            <p className="text-sm font-semibold">{kt.term}</p>
                            <p className="text-xs sm:text-sm text-[var(--ios-text-secondary)]">
                              {kt.definition}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {tab === 'mistakes' && (
              <div className="space-y-4 ios-animate-in">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setMistakesSubView('mistakes')}
                      className={`px-3.5 py-2 rounded-full text-xs font-semibold ${
                        mistakesSubView === 'mistakes' ? 'liquid-glass-active' : 'liquid-glass-btn'
                      }`}
                    >
                      Mistakes ({mistakes.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setMistakesSubView('bookmarks')}
                      className={`px-3.5 py-2 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 ${
                        mistakesSubView === 'bookmarks'
                          ? 'liquid-glass-active'
                          : 'liquid-glass-btn'
                      }`}
                    >
                      <Star className="w-3.5 h-3.5" />
                      <span>Bookmarks ({bookmarks.length})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setMistakesSubView('mastery')}
                      className={`px-3.5 py-2 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 ${
                        mistakesSubView === 'mastery'
                          ? 'liquid-glass-active'
                          : 'liquid-glass-btn'
                      }`}
                    >
                      <BarChart3 className="w-3.5 h-3.5" />
                      <span>Mastery</span>
                    </button>
                  </div>

                  {mistakesSubView === 'mistakes' && mistakes.length > 0 && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={startMistakeDrill}
                        className="liquid-glass-active px-4 py-2 rounded-full text-xs font-semibold"
                      >
                        Practice Mistakes
                      </button>
                      <button
                        type="button"
                        onClick={() => setMistakes([])}
                        className="liquid-glass-btn px-3.5 py-2 rounded-full text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Clear</span>
                      </button>
                    </div>
                  )}
                </div>

                {mistakesSubView === 'mistakes' && (
                  <div className="space-y-3">
                    {mistakes.length === 0 ? (
                      <div className="ios-surface p-6 text-center text-sm text-[var(--ios-text-secondary)]">
                        No active mistakes. Any missed question is saved in localStorage and
                        automatically deleted once answered correctly.
                      </div>
                    ) : (
                      mistakes.map((m) => (
                        <div key={m.id} className="ios-surface p-4 sm:p-5 space-y-2">
                          <div className="flex items-center justify-between text-xs text-[var(--ios-text-tertiary)]">
                            <span>
                              {m.chapter} • {formatType(m.type)}
                            </span>
                            <span>Missed {m.wrongCount}x</span>
                          </div>
                          <p className="text-sm font-semibold">{m.question.question}</p>
                          <p className="text-xs text-[#D70015] dark:text-[#FF453A]">
                            Your answer: <strong>{m.userAnswer}</strong>
                          </p>
                          <p className="text-xs font-semibold text-[#248A3D] dark:text-[#30D158]">
                            Correct answer: <strong>{String(m.question.answer)}</strong>
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {mistakesSubView === 'bookmarks' && (
                  <div className="space-y-3">
                    {bookmarkedQuestions.length === 0 ? (
                      <div className="ios-surface p-6 text-center text-sm text-[var(--ios-text-secondary)]">
                        No bookmarked questions yet. Tap the star icon during a quiz to save items.
                      </div>
                    ) : (
                      bookmarkedQuestions.map((bq, i) => (
                        <div key={i} className="ios-surface p-4 sm:p-5 space-y-1.5">
                          <p className="text-xs text-[var(--ios-text-tertiary)]">
                            {bq.sourceLabel || 'Chemistry'} • {formatType(bq.type || 'MCQ')}
                          </p>
                          <p className="text-sm font-semibold">{bq.question}</p>
                          <p className="text-xs font-semibold text-[var(--ios-accent)]">
                            Answer: <strong>{String(bq.answer)}</strong>
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {mistakesSubView === 'mastery' && (
                  <div className="ios-surface p-5 space-y-3">
                    {masteryRows.length === 0 ? (
                      <p className="text-sm text-[var(--ios-text-secondary)] text-center">
                        Complete quiz questions to track your chapter accuracy.
                      </p>
                    ) : (
                      masteryRows.map((row) => (
                        <div
                          key={row.key}
                          className="flex items-center justify-between gap-3 py-2 border-b border-[var(--ios-hairline)] last:border-none"
                        >
                          <div>
                            <p className="text-sm font-semibold">{row.chapter}</p>
                            <p className="text-xs text-[var(--ios-text-secondary)]">
                              {formatType(row.qType)} • {row.correct}/{row.attempts} correct
                            </p>
                          </div>
                          <span className="text-sm font-bold text-[var(--ios-accent)]">
                            {row.acc}%
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </main>

      <div className="fixed bottom-4 inset-x-0 z-40 px-4 pointer-events-none">
        <nav
          aria-label="Primary navigation"
          className="pointer-events-auto max-w-md mx-auto rounded-full ios-glass p-1.5 shadow-lg"
        >
          <div className="flex items-center justify-between gap-1">
            <button
              type="button"
              onClick={() => {
                setActiveTab('home');
                setTab('chapters');
                setSubjectWorkspace('hub');
                setSelectedChapter(null);
              }}
              className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-full text-xs sm:text-sm font-semibold whitespace-nowrap transition ${
                activeTab === 'home' && tab === 'chapters'
                  ? 'bg-[var(--ios-accent)] text-[var(--ios-accent-text)] shadow-xs'
                  : 'text-[var(--ios-text-secondary)] hover:text-[var(--ios-text)]'
              }`}
            >
              <Layers className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              <span>Home</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('home');
                setTab('terms');
                setSelectedChapter(null);
              }}
              className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-full text-xs sm:text-sm font-semibold whitespace-nowrap transition ${
                activeTab === 'home' && tab === 'terms'
                  ? 'bg-[var(--ios-accent)] text-[var(--ios-accent-text)] shadow-xs'
                  : 'text-[var(--ios-text-secondary)] hover:text-[var(--ios-text)]'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              <span>Cards</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('home');
                setTab('mistakes');
                setSelectedChapter(null);
              }}
              className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-full text-xs sm:text-sm font-semibold whitespace-nowrap transition ${
                activeTab === 'home' && tab === 'mistakes'
                  ? 'bg-[var(--ios-accent)] text-[var(--ios-accent-text)] shadow-xs'
                  : 'text-[var(--ios-text-secondary)] hover:text-[var(--ios-text)]'
              }`}
            >
              <AlertCircle className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              <span>Review{mistakes.length > 0 ? ` (${mistakes.length})` : ''}</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('exam')}
              className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-full text-xs sm:text-sm font-semibold whitespace-nowrap transition ${
                activeTab === 'exam'
                  ? 'bg-[var(--ios-accent)] text-[var(--ios-accent-text)] shadow-xs'
                  : 'text-[var(--ios-text-secondary)] hover:text-[var(--ios-text)]'
              }`}
            >
              <Calendar className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              <span>Exam</span>
            </button>
          </div>
        </nav>
      </div>
    </div>
  );
}
