import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type React from 'react';
import {
  Award, CalendarDays, CheckCircle2, ChevronRight, Crosshair, Flame, History,
  Lock, Play, RotateCcw, Share2, Target, Trophy, X, XCircle
} from 'lucide-react';
import type { LangCode } from '../i18n/strings';
import type { ExerciseRecord, QuizQuestion, StructureRecord } from '../types/anatomy';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { readStored, writeStored } from '../utils/appState';
import {
  buildLeaderboard, buildPools, correctCount, dailyDayNumber, dailySeed,
  dailyShareText, earnedBadgeIds, estimatedPercentile, finishAttempt,
  generateRun, istDateKey, msUntilIstMidnight, pastDateKeys, QUIZ_BADGES,
  recordDailyAnswer, scoreAnswer, shareGrid, startAttempt, titleForPoints,
  DAILY_QUESTION_COUNT, MCQ_TIME_MS, TAP_TIME_MS,
  type DailyAnswer, type DailyAttempts, type GameQuestion, type QuizModeId,
  sanitizeDailyAttempts,
  sanitizeBadgeDates,
  sanitizeFreeBest
} from '../quiz/quizEngine';

export interface QuizTapResult {
  questionId: string;
  tappedStructureId: string;
  tappedLabel: string;
  correct: boolean;
}

export interface QuizTapArm {
  questionId: string;
  targetId: string;
}

/** Screen the quiz opens on (popup deep-links: daily home or leaderboard). */
export type QuizInitialScreen = 'home' | 'leaderboard';

interface Props {
  open: boolean;
  initialScreen?: QuizInitialScreen;
  lang: LangCode;
  muscles: StructureRecord[];
  exercises: ExerciseRecord[];
  curated: QuizQuestion[];
  tapResult: QuizTapResult | null;
  onArmTap: (arm: QuizTapArm | null) => void;
  onHintFrame: (targetStructureId: string) => void;
  onInspectTarget: (targetStructureId: string) => void;
  onClose: () => void;
}

type Screen = 'home' | 'archive' | 'leaderboard' | 'free' | 'run' | 'results';

interface RunState {
  mode: QuizModeId;
  dateKey: string | null; // set for daily/archive runs
  questions: GameQuestion[];
  index: number;
  answers: DailyAnswer[];
  score: number;
  streak: number;
  bestStreak: number;
}

interface Feedback {
  correct: boolean;
  points: number;
  pickedLabel: string;
  timedOut?: boolean;
}

const L = {
  en: {
    title: 'Daily Body Quiz', daily: 'Daily', past: 'Past days', board: 'Leaderboard', free: 'Free play',
    todays: "Today's quiz", questions5: '5 questions · 1 attempt · same for everyone today',
    play: 'Play', resume: 'Resume', done: 'Done for today', nextIn: 'Next quiz in',
    oneAttempt: 'One attempt only — no retries. Stored on this device.',
    streakDays: 'day streak', pts: 'pts', share: 'Share result', copied: 'Copied! Paste it anywhere.',
    copyFail: 'Copy failed — select the text manually.',
    betterThan: (p: number) => `You scored better than ~${p}% of players`,
    estimateNote: 'Estimated from quiz difficulty — not live player data (no accounts yet).',
    yourTitle: 'Your title', nextTitle: (n: string, p: number) => `${p} pts to ${n}`,
    topTitle: 'Highest title reached', badges: 'Achievements', locked: 'Locked',
    archiveNote: 'Missed a day? Play it once here — finished days stay locked with their score.',
    boardNote: 'Your points on this device. Share your daily result to compare with friends.',
    today: 'Today', week: 'Last 7 days', month: 'This month', allTime: 'All time',
    daysPlayed: 'Days played', bestDay: 'Best day', history: 'Daily history',
    rules: 'Points: 100 per correct answer + up to 50 speed bonus. Streaks multiply: +20% per streak step (max double).',
    freeNote: 'Practice anytime — free play does not change your daily points or title.',
    quick: 'Quick 5', tapMode: '3D Tap Challenge', trainer: 'Trainer', medical: 'Medical',
    chest: 'Chest', back: 'Back', legs: 'Legs', arms: 'Arms', shoulders: 'Shoulders', core: 'Core',
    loading: 'Loading quiz…', correct: 'Correct!', notQuite: 'Not quite', timeUp: "Time's up!",
    next: 'Next →', seeResult: 'See result', backHome: 'Back to quiz home', playAgain: 'Play again',
    tapHint: 'Rotate the 3D body and tap the muscle directly.',
    backSide: 'Hint: this one is on the back — rotate the body around.',
    prepare: 'Prepare layer & centre camera', inspect: 'Open full detail',
    review: 'Your answers', youPicked: 'You picked', answer: 'Answer',
    resultDaily: (n: number) => `Daily Body Quiz #${n}`,
    resultFree: 'Free play result', best: 'Best',
    close: 'Close quiz', question: 'Question'
  },
  hi: {
    title: 'डेली बॉडी क्विज़', daily: 'आज का', past: 'पुराने दिन', board: 'लीडरबोर्ड', free: 'फ़्री प्ले',
    todays: 'आज का क्विज़', questions5: '5 सवाल · सिर्फ़ 1 मौका · आज सबके लिए एक जैसा',
    play: 'खेलें', resume: 'जारी रखें', done: 'आज का हो गया', nextIn: 'अगला क्विज़',
    oneAttempt: 'सिर्फ़ एक मौका — दोबारा नहीं। इसी डिवाइस पर सेव होता है।',
    streakDays: 'दिन की स्ट्रीक', pts: 'अंक', share: 'रिज़ल्ट शेयर करें', copied: 'कॉपी हो गया! कहीं भी पेस्ट करें।',
    copyFail: 'कॉपी नहीं हुआ — टेक्स्ट खुद चुनकर कॉपी करें।',
    betterThan: (p: number) => `आप ~${p}% खिलाड़ियों से आगे रहे`,
    estimateNote: 'क्विज़ की कठिनाई से अनुमान — असली खिलाड़ियों का डेटा नहीं (अभी अकाउंट नहीं है)।',
    yourTitle: 'आपका टाइटल', nextTitle: (n: string, p: number) => `${n} तक ${p} अंक और`,
    topTitle: 'सबसे ऊँचा टाइटल मिल गया', badges: 'उपलब्धियाँ', locked: 'बंद',
    archiveNote: 'कोई दिन छूट गया? यहाँ एक बार खेलें — खेले हुए दिन स्कोर के साथ बंद रहते हैं।',
    boardNote: 'इसी डिवाइस पर आपके अंक। दोस्तों से तुलना के लिए डेली रिज़ल्ट शेयर करें।',
    today: 'आज', week: 'पिछले 7 दिन', month: 'इस महीने', allTime: 'कुल',
    daysPlayed: 'खेले दिन', bestDay: 'सबसे अच्छा दिन', history: 'रोज़ का रिकॉर्ड',
    rules: 'अंक: हर सही जवाब 100 + रफ़्तार बोनस 50 तक। स्ट्रीक से गुणा: हर स्ट्रीक पर +20% (अधिकतम दोगुना)।',
    freeNote: 'कभी भी अभ्यास करें — फ़्री प्ले से डेली अंक या टाइटल नहीं बदलता।',
    quick: 'क्विक 5', tapMode: '3D टैप चैलेंज', trainer: 'ट्रेनर', medical: 'मेडिकल',
    chest: 'छाती', back: 'पीठ', legs: 'टाँगें', arms: 'बाँहें', shoulders: 'कंधे', core: 'कोर',
    loading: 'क्विज़ लोड हो रहा है…', correct: 'सही!', notQuite: 'थोड़ा चूक गए', timeUp: 'समय खत्म!',
    next: 'अगला →', seeResult: 'रिज़ल्ट देखें', backHome: 'क्विज़ होम पर वापस', playAgain: 'फिर खेलें',
    tapHint: '3D शरीर घुमाएँ और मांसपेशी पर सीधे टैप करें।',
    backSide: 'संकेत: यह पीछे की तरफ़ है — शरीर घुमाएँ।',
    prepare: 'लेयर तैयार करें व कैमरा केंद्रित करें', inspect: 'पूरी जानकारी खोलें',
    review: 'आपके जवाब', youPicked: 'आपने चुना', answer: 'सही जवाब',
    resultDaily: (n: number) => `डेली बॉडी क्विज़ #${n}`,
    resultFree: 'फ़्री प्ले रिज़ल्ट', best: 'सर्वश्रेष्ठ',
    close: 'क्विज़ बंद करें', question: 'सवाल'
  }
} as const;

function fmtCountdown(ms: number): string {
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `${h}h ${String(m).padStart(2, '0')}m ${String(sec).padStart(2, '0')}s`;
}

function fmtDate(dateKey: string, lang: LangCode): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Intl.DateTimeFormat(lang === 'hi' ? 'hi-IN' : 'en-IN', {
    day: 'numeric', month: 'short', weekday: 'short', timeZone: 'UTC'
  }).format(new Date(Date.UTC(y, m - 1, d)));
}

export function QuizModal({
  open, initialScreen = 'home', lang, muscles, exercises, curated, tapResult,
  onArmTap, onHintFrame, onInspectTarget, onClose
}: Props) {
  const t = L[lang];
  const trapRef = useFocusTrap<HTMLElement>(open);
  const [screen, setScreen] = useState<Screen>('home');
  const [attempts, setAttempts] = useState<DailyAttempts>(() =>
    sanitizeDailyAttempts(readStored<unknown>('quiz-daily-v1', {})));
  const [badgeDates, setBadgeDates] = useState<Record<string, string>>(() =>
    sanitizeBadgeDates(readStored<unknown>('quiz-badges-v1', {})));
  const [freeBest, setFreeBest] = useState<Record<string, number>>(() =>
    sanitizeFreeBest(readStored<unknown>('quiz-free-best-v1', {})));
  const [run, setRun] = useState<RunState | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [timeFrac, setTimeFrac] = useState(1);
  const [shareMsg, setShareMsg] = useState('');
  const [nowTick, setNowTick] = useState(() => Date.now());
  const questionStartRef = useRef(0);
  const runRef = useRef<RunState | null>(null);
  runRef.current = run;
  const feedbackRef = useRef<Feedback | null>(null);
  feedbackRef.current = feedback;

  const wasOpenRef = useRef(false);
  useEffect(() => {
    if (open && !wasOpenRef.current) setScreen(initialScreen);
    wasOpenRef.current = open;
  }, [open, initialScreen]);

  const todayKey = istDateKey();
  const pools = useMemo(
    () => (muscles.length && exercises.length && curated.length
      ? buildPools(muscles, exercises, curated)
      : null),
    [muscles, exercises, curated]
  );
  const board = useMemo(() => buildLeaderboard(attempts, todayKey), [attempts, todayKey]);
  const title = titleForPoints(board.allTimePoints);
  const earned = useMemo(() => earnedBadgeIds(attempts, todayKey), [attempts, todayKey]);
  const todayAttempt = attempts[todayKey];

  const persistAttempts = useCallback((next: DailyAttempts) => {
    setAttempts(next);
    writeStored('quiz-daily-v1', next);
    // Stamp newly earned badges with today's date.
    const nowEarned = earnedBadgeIds(next, istDateKey());
    setBadgeDates((prev) => {
      const merged = { ...prev };
      let changed = false;
      for (const id of nowEarned) {
        if (!merged[id]) { merged[id] = istDateKey(); changed = true; }
      }
      if (changed) writeStored('quiz-badges-v1', merged);
      return changed ? merged : prev;
    });
  }, []);

  const current = run && screen === 'run' ? run.questions[run.index] : undefined;

  /* Arm/disarm the 3D tap interceptor in App. */
  useEffect(() => {
    if (open && current?.kind === 'tap-3d' && !feedback && current.targetId) {
      onArmTap({ questionId: current.id, targetId: current.targetId });
    } else {
      onArmTap(null);
    }
  }, [open, current, feedback, onArmTap]);

  /* Countdown tick while today's quiz is locked. */
  useEffect(() => {
    if (!open) return;
    const id = window.setInterval(() => setNowTick(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [open]);

  const recordAnswer = useCallback((correct: boolean, pickedLabel: string, timedOut = false) => {
    const r = runRef.current;
    if (!r || feedbackRef.current) return;
    const q = r.questions[r.index];
    if (!q) return;
    const timeMs = Date.now() - questionStartRef.current;
    const total = q.kind === 'tap-3d' ? TAP_TIME_MS : MCQ_TIME_MS;
    const points = scoreAnswer(correct, Math.max(0, 1 - timeMs / total), r.streak);
    const answer: DailyAnswer = { questionId: q.id, correct, points, pickedLabel, timeMs, kind: q.kind };
    const streak = correct ? r.streak + 1 : 0;
    const nextRun: RunState = {
      ...r,
      answers: [...r.answers, answer],
      score: r.score + points,
      streak,
      bestStreak: Math.max(r.bestStreak, streak)
    };
    setRun(nextRun);
    setFeedback({ correct, points, pickedLabel, timedOut });
    if (r.dateKey) {
      setAttempts((prev) => {
        const next = recordDailyAnswer(prev, r.dateKey!, answer, 3, nextRun.bestStreak);
        writeStored('quiz-daily-v1', next);
        return next;
      });
    }
  }, []);

  /* Per-question timer. */
  useEffect(() => {
    if (!open || screen !== 'run' || !current || feedback) return;
    questionStartRef.current = Date.now();
    setTimeFrac(1);
    const total = current.kind === 'tap-3d' ? TAP_TIME_MS : MCQ_TIME_MS;
    const id = window.setInterval(() => {
      const left = 1 - (Date.now() - questionStartRef.current) / total;
      setTimeFrac(Math.max(0, left));
      if (left <= 0) {
        window.clearInterval(id);
        recordAnswer(false, '—', true);
      }
    }, 100);
    return () => window.clearInterval(id);
  }, [open, screen, run?.index, run?.mode, run?.dateKey, Boolean(feedback)]);

  /* 3D tap result from App. */
  useEffect(() => {
    if (!tapResult || !current || current.kind !== 'tap-3d') return;
    if (tapResult.questionId !== current.id || feedback) return;
    recordAnswer(tapResult.correct, tapResult.tappedLabel);
  }, [tapResult, current, feedback, recordAnswer]);

  const startDaily = useCallback((dateKey: string) => {
    if (!pools) return;
    const { attempts: next, attempt } = startAttempt(attempts, dateKey, new Date().toISOString());
    if (attempt.status === 'done') return;
    persistAttempts(next);
    const questions = generateRun('daily', pools, dailySeed(dateKey));
    if (attempt.answers.length >= questions.length) {
      // Refreshed after last answer: lock and show result.
      persistAttempts(finishAttempt(next, dateKey, new Date().toISOString()));
      setRun({
        mode: 'daily', dateKey, questions, index: questions.length - 1,
        answers: attempt.answers, score: attempt.score, streak: 0, bestStreak: attempt.bestStreak
      });
      setFeedback(null);
      setScreen('results');
      return;
    }
    let streak = 0;
    for (const a of attempt.answers) streak = a.correct ? streak + 1 : 0;
    setRun({
      mode: 'daily', dateKey, questions, index: attempt.answers.length,
      answers: attempt.answers, score: attempt.score, streak, bestStreak: attempt.bestStreak
    });
    setFeedback(null);
    setSelected(null);
    setShareMsg('');
    setScreen('run');
  }, [pools, attempts, persistAttempts]);

  const startFree = useCallback((mode: QuizModeId) => {
    if (!pools) return;
    const seed = `free-${mode}-${Date.now()}-${Math.random()}`;
    setRun({
      mode, dateKey: null, questions: generateRun(mode, pools, seed),
      index: 0, answers: [], score: 0, streak: 0, bestStreak: 0
    });
    setFeedback(null);
    setSelected(null);
    setShareMsg('');
    setScreen('run');
  }, [pools]);

  const nextQuestion = useCallback(() => {
    const r = runRef.current;
    if (!r) return;
    setFeedback(null);
    setSelected(null);
    if (r.index + 1 >= r.questions.length) {
      if (r.dateKey) {
        persistAttempts(finishAttempt(attempts, r.dateKey, new Date().toISOString()));
      } else {
        setFreeBest((prev) => {
          const merged = { ...prev, [r.mode]: Math.max(prev[r.mode] ?? 0, r.score) };
          writeStored('quiz-free-best-v1', merged);
          return merged;
        });
      }
      setScreen('results');
    } else {
      setRun({ ...r, index: r.index + 1 });
    }
  }, [attempts, persistAttempts]);

  const goHome = useCallback(() => {
    setScreen('home');
    setRun(null);
    setFeedback(null);
    setSelected(null);
    setShareMsg('');
  }, []);

  const handleClose = useCallback(() => {
    onArmTap(null);
    goHome();
    onClose();
  }, [onArmTap, goHome, onClose]);

  const shareDaily = useCallback(async (dateKey: string) => {
    const attempt = attempts[dateKey];
    if (!attempt) return;
    const text = dailyShareText(attempt, board.streak);
    try {
      await navigator.clipboard.writeText(text);
      setShareMsg(t.copied);
    } catch {
      setShareMsg(`${t.copyFail}\n${text}`);
    }
  }, [attempts, board.streak, t]);

  if (!open) return null;

  const tabs: Array<{ id: Screen; label: string; icon: React.ReactNode }> = [
    { id: 'home', label: t.daily, icon: <CalendarDays size={14} /> },
    { id: 'archive', label: t.past, icon: <History size={14} /> },
    { id: 'leaderboard', label: t.board, icon: <Trophy size={14} /> },
    { id: 'free', label: t.free, icon: <Play size={14} /> }
  ];

  const titleBlock = (
    <div className="quiz-title-block">
      <span className="quiz-title-emoji" aria-hidden>{title.current.emoji}</span>
      <div>
        <div className="quiz-title-name">{lang === 'hi' ? title.current.hi : title.current.en}</div>
        <div className="quiz-title-sub">
          {board.allTimePoints} {t.pts}
          {title.next
            ? ` · ${t.nextTitle(lang === 'hi' ? title.next.hi : title.next.en, title.pointsToNext)}`
            : ` · ${t.topTitle}`}
        </div>
      </div>
      {board.streak > 0 && (
        <span className="quiz-streak-pill"><Flame size={14} /> {board.streak} {t.streakDays}</span>
      )}
    </div>
  );

  const badgesBlock = (
    <div>
      <h3 className="quiz-section-title">{t.badges}</h3>
      <div className="quiz-badges">
        {QUIZ_BADGES.map((b) => {
          const has = earned.has(b.id);
          return (
            <div key={b.id} className={`quiz-badge ${has ? 'is-earned' : 'is-locked'}`}>
              <span className="quiz-badge-emoji" aria-hidden>{has ? b.emoji : '🔒'}</span>
              <div>
                <div className="quiz-badge-name">{lang === 'hi' ? b.hi : b.en}</div>
                <div className="quiz-badge-how">
                  {has && badgeDates[b.id] ? fmtDate(badgeDates[b.id], lang) : lang === 'hi' ? b.hiHow : b.enHow}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );

  /* ---------- 3D tap HUD (non-blocking, canvas stays tappable) ---------- */
  if (screen === 'run' && current?.kind === 'tap-3d' && run) {
    return (
      <section className="quiz-tap-hud panel-glass" role="dialog" ref={trapRef} tabIndex={-1} aria-label={t.title}>
        <div className="quiz-hud-top">
          <div className="quiz-hud-badges">
            <span className="status-pill is-ai"><Crosshair size={12} /> 3D Tap</span>
            <span className="status-pill is-neutral">
              {t.question} {run.index + 1}/{run.questions.length} · {run.score} {t.pts}
            </span>
            {run.streak >= 2 && <span className="quiz-streak-pill"><Flame size={13} /> {run.streak}</span>}
          </div>
          <button type="button" className="icon-btn" onClick={handleClose} aria-label={t.close}>
            <X size={18} />
          </button>
        </div>
        <div className="quiz-progress" aria-hidden>
          {run.questions.map((q, i) => (
            <span key={q.id} className={`quiz-progress-dot ${
              i < run.answers.length ? (run.answers[i].correct ? 'is-good' : 'is-bad') : i === run.index ? 'is-now' : ''
            }`} />
          ))}
        </div>
        {!feedback && <div className="quiz-timer"><span style={{ width: `${timeFrac * 100}%` }} /></div>}
        <p className="quiz-hud-prompt">{current.prompt}</p>
        {!feedback ? (
          <div className="quiz-hud-wait">
            <span className="note-text"><Target size={14} /> {t.tapHint}</span>
            {current.backSide && <span className="note-text">{t.backSide}</span>}
            {current.targetId && (
              <button type="button" className="preset-chip" onClick={() => onHintFrame(current.targetId!)}>
                {t.prepare}
              </button>
            )}
          </div>
        ) : (
          <div className={`quiz-feedback ${feedback.correct ? 'is-good' : 'is-bad'}`}>
            <div className="quiz-feedback-head">
              {feedback.correct ? <CheckCircle2 size={18} /> : <XCircle size={18} />}
              <strong>
                {feedback.timedOut ? t.timeUp : feedback.correct ? `${t.correct} +${feedback.points} ${t.pts}` : t.notQuite}
                {!feedback.correct && current.targetName ? ` — ${current.targetName}` : ''}
              </strong>
            </div>
            <p>{current.explanation}</p>
            <div className="quiz-hud-actions">
              {current.targetId && (
                <button type="button" className="preset-chip" onClick={() => onInspectTarget(current.targetId!)}>
                  {t.inspect}
                </button>
              )}
              <button type="button" className="cam-btn is-active" onClick={nextQuestion}>
                {run.index + 1 >= run.questions.length ? t.seeResult : t.next}
              </button>
            </div>
          </div>
        )}
      </section>
    );
  }

  /* ---------- modal screens ---------- */
  let body: React.ReactNode = null;

  if (!pools) {
    body = <p className="lead-copy">{t.loading}</p>;
  } else if (screen === 'run' && current && run) {
    body = (
      <div className="quiz-card">
        <div className="quiz-hud-badges">
          <span className="status-pill is-ai">{current.category}</span>
          <span className="status-pill is-neutral">
            {t.question} {run.index + 1}/{run.questions.length} · {run.score} {t.pts}
          </span>
          {run.streak >= 2 && <span className="quiz-streak-pill"><Flame size={13} /> {run.streak}</span>}
        </div>
        <div className="quiz-progress" aria-hidden>
          {run.questions.map((q, i) => (
            <span key={q.id} className={`quiz-progress-dot ${
              i < run.answers.length ? (run.answers[i].correct ? 'is-good' : 'is-bad') : i === run.index ? 'is-now' : ''
            }`} />
          ))}
        </div>
        {!feedback && <div className="quiz-timer"><span style={{ width: `${timeFrac * 100}%` }} /></div>}
        <h3 className="quiz-question-text">{current.prompt}</h3>
        <div className="quiz-options">
          {(current.options ?? []).map((opt, idx) => {
            const answered = feedback !== null;
            let cls = 'quiz-option';
            if (answered) {
              if (idx === current.correctIndex) cls += ' is-correct';
              else if (idx === selected) cls += ' is-wrong';
            }
            return (
              <button
                key={idx} type="button" className={cls} disabled={answered}
                onClick={() => { setSelected(idx); recordAnswer(idx === current.correctIndex, opt); }}
              >
                <span className="quiz-opt-letter">{String.fromCharCode(65 + idx)}</span>
                <span>{opt}</span>
              </button>
            );
          })}
        </div>
        {feedback && (
          <div className={`quiz-feedback ${feedback.correct ? 'is-good' : 'is-bad'}`}>
            <div className="quiz-feedback-head">
              {feedback.correct ? <CheckCircle2 size={18} /> : <XCircle size={18} />}
              <strong>
                {feedback.timedOut ? t.timeUp : feedback.correct ? `${t.correct} +${feedback.points} ${t.pts}` : t.notQuite}
              </strong>
            </div>
            <p>{current.explanation}</p>
            <button type="button" className="cam-btn is-active" onClick={nextQuestion}>
              {run.index + 1 >= run.questions.length ? t.seeResult : t.next}
            </button>
          </div>
        )}
      </div>
    );
  } else if (screen === 'results' && run) {
    const isDaily = Boolean(run.dateKey);
    const attempt = run.dateKey ? attempts[run.dateKey] : undefined;
    const correct = run.answers.filter((a) => a.correct).length;
    const pct = isDaily ? estimatedPercentile(correct, run.score) : null;
    body = (
      <div className="quiz-summary">
        <Award size={36} className="quiz-trophy" />
        <h3>
          {isDaily ? t.resultDaily(dailyDayNumber(run.dateKey!)) : t.resultFree}
          {' — '}{correct}/{run.questions.length} · {run.score} {t.pts}
        </h3>
        {isDaily && attempt && <div className="quiz-share-grid" aria-hidden>{shareGrid(attempt.answers)}</div>}
        {pct !== null && (
          <div className="quiz-percentile">
            <strong>{t.betterThan(pct)}</strong>
            <span>{t.estimateNote}</span>
          </div>
        )}
        {titleBlock}
        <div className="quiz-review">
          <h3 className="quiz-section-title">{t.review}</h3>
          {run.questions.map((q, i) => {
            const a = run.answers[i];
            if (!a) return null;
            const correctLabel = q.kind === 'tap-3d'
              ? q.targetName ?? ''
              : q.options?.[q.correctIndex ?? 0] ?? '';
            return (
              <div key={q.id} className={`quiz-review-row ${a.correct ? 'is-good' : 'is-bad'}`}>
                <span aria-hidden>{a.correct ? '🟩' : '🟥'}</span>
                <div>
                  <div className="quiz-review-q">{q.prompt}</div>
                  <div className="quiz-review-a">
                    {a.correct ? `${t.answer}: ${correctLabel}` : `${t.youPicked}: ${a.pickedLabel} · ${t.answer}: ${correctLabel}`}
                    {a.points > 0 ? ` · +${a.points}` : ''}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        {shareMsg && <p className="quiz-share-msg">{shareMsg}</p>}
        <div className="quiz-hud-actions">
          {isDaily && (
            <button type="button" className="action-chip is-active" onClick={() => void shareDaily(run.dateKey!)}>
              <Share2 size={15} /><span>{t.share}</span>
            </button>
          )}
          {!isDaily && (
            <button type="button" className="action-chip is-active" onClick={() => startFree(run.mode)}>
              <RotateCcw size={15} /><span>{t.playAgain}</span>
            </button>
          )}
          <button type="button" className="preset-chip" onClick={goHome}>{t.backHome}</button>
        </div>
        {isDaily && (
          <p className="note-text">
            <Lock size={13} /> {t.done} · {t.nextIn} {fmtCountdown(msUntilIstMidnight(new Date(nowTick)))}
          </p>
        )}
      </div>
    );
  } else if (screen === 'archive') {
    const days = pastDateKeys(todayKey, 30);
    body = (
      <div className="quiz-card">
        <p className="lead-copy">{t.archiveNote}</p>
        <div className="quiz-archive">
          {days.map((dateKey) => {
            const a = attempts[dateKey];
            const done = a?.status === 'done';
            const inProgress = a?.status === 'in-progress';
            return (
              <div key={dateKey} className="quiz-archive-row">
                <div>
                  <div className="quiz-archive-day">#{dailyDayNumber(dateKey)} · {fmtDate(dateKey, lang)}</div>
                  <div className="quiz-archive-sub">
                    {done
                      ? `${shareGrid(a.answers)} ${correctCount(a)}/${DAILY_QUESTION_COUNT} · ${a.score} ${t.pts}`
                      : inProgress ? `${a.answers.length}/${DAILY_QUESTION_COUNT}` : t.questions5}
                  </div>
                </div>
                {done ? (
                  <span className="quiz-locked"><Lock size={14} /> {a.score} {t.pts}</span>
                ) : (
                  <button type="button" className="preset-chip" onClick={() => startDaily(dateKey)}>
                    {inProgress ? t.resume : t.play} <ChevronRight size={14} />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  } else if (screen === 'leaderboard') {
    body = (
      <div className="quiz-card">
        {titleBlock}
        <p className="lead-copy">{t.boardNote}</p>
        <div className="quiz-board-grid">
          <div className="quiz-board-cell"><span>{t.today}</span><strong>{board.todayPoints}</strong></div>
          <div className="quiz-board-cell"><span>{t.week}</span><strong>{board.weekPoints}</strong></div>
          <div className="quiz-board-cell"><span>{t.month}</span><strong>{board.monthPoints}</strong></div>
          <div className="quiz-board-cell"><span>{t.allTime}</span><strong>{board.allTimePoints}</strong></div>
          <div className="quiz-board-cell"><span>{t.daysPlayed}</span><strong>{board.daysPlayed}</strong></div>
          <div className="quiz-board-cell">
            <span>{t.bestDay}</span>
            <strong>{board.bestDay ? `#${dailyDayNumber(board.bestDay.dateKey)} · ${board.bestDay.score}` : '—'}</strong>
          </div>
        </div>
        <p className="note-text">{t.rules}</p>
        {board.history.length > 0 && (
          <div>
            <h3 className="quiz-section-title">{t.history}</h3>
            <div className="quiz-archive">
              {board.history.map((h) => (
                <div key={h.dateKey} className="quiz-archive-row">
                  <div>
                    <div className="quiz-archive-day">#{h.dayNumber} · {fmtDate(h.dateKey, lang)}</div>
                    <div className="quiz-archive-sub">{h.correct}/{DAILY_QUESTION_COUNT}</div>
                  </div>
                  <strong>{h.score} {t.pts}</strong>
                </div>
              ))}
            </div>
          </div>
        )}
        {badgesBlock}
      </div>
    );
  } else if (screen === 'free') {
    const modes: Array<{ id: QuizModeId; label: string }> = [
      { id: 'quick', label: t.quick }, { id: 'tap', label: t.tapMode },
      { id: 'chest', label: t.chest }, { id: 'back', label: t.back },
      { id: 'legs', label: t.legs }, { id: 'arms', label: t.arms },
      { id: 'shoulders', label: t.shoulders }, { id: 'core', label: t.core },
      { id: 'trainer', label: t.trainer }, { id: 'medical', label: t.medical }
    ];
    body = (
      <div className="quiz-card">
        <p className="lead-copy">{t.freeNote}</p>
        <div className="quiz-mode-grid">
          {modes.map((m) => (
            <button key={m.id} type="button" className="quiz-mode-card" onClick={() => startFree(m.id)}>
              <span>{m.label}</span>
              {freeBest[m.id] !== undefined && <small>{t.best}: {freeBest[m.id]} {t.pts}</small>}
            </button>
          ))}
        </div>
      </div>
    );
  } else {
    /* home = daily hero */
    const done = todayAttempt?.status === 'done';
    const inProgress = todayAttempt?.status === 'in-progress';
    body = (
      <div className="quiz-card">
        <div className="quiz-daily-hero">
          <div className="quiz-daily-day">
            {t.todays} · #{dailyDayNumber(todayKey)} · {fmtDate(todayKey, lang)}
          </div>
          <div className="quiz-daily-sub">{t.questions5}</div>
          {done ? (
            <>
              <div className="quiz-share-grid" aria-hidden>{shareGrid(todayAttempt.answers)}</div>
              <div className="quiz-daily-score">
                {correctCount(todayAttempt)}/{DAILY_QUESTION_COUNT} · {todayAttempt.score} {t.pts}
              </div>
              <div className="quiz-percentile">
                <strong>{t.betterThan(estimatedPercentile(correctCount(todayAttempt), todayAttempt.score))}</strong>
                <span>{t.estimateNote}</span>
              </div>
              {shareMsg && <p className="quiz-share-msg">{shareMsg}</p>}
              <div className="quiz-hud-actions">
                <button type="button" className="action-chip is-active" onClick={() => void shareDaily(todayKey)}>
                  <Share2 size={15} /><span>{t.share}</span>
                </button>
              </div>
              <p className="note-text">
                <Lock size={13} /> {t.done} · {t.nextIn} {fmtCountdown(msUntilIstMidnight(new Date(nowTick)))}
              </p>
            </>
          ) : (
            <>
              <button type="button" className="quiz-play-btn" onClick={() => startDaily(todayKey)}>
                <Play size={18} /> {inProgress ? `${t.resume} (${todayAttempt.answers.length}/${DAILY_QUESTION_COUNT})` : t.play}
              </button>
              <p className="note-text">{t.oneAttempt}</p>
            </>
          )}
        </div>
        {titleBlock}
        <p className="note-text">{t.rules}</p>
        {badgesBlock}
      </div>
    );
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="quiz-title">
      <div className="modal-card panel-glass quiz-modal-card" ref={trapRef as React.Ref<HTMLDivElement>} tabIndex={-1}>
        <div className="modal-header">
          <div>
            <span className="eyebrow">RYVOM · DAILY BODY QUIZ</span>
            <h2 id="quiz-title">{t.title}</h2>
          </div>
          <button type="button" className="icon-btn" onClick={handleClose} aria-label={t.close}>
            <X size={20} />
          </button>
        </div>
        {screen !== 'run' && screen !== 'results' && (
          <div className="filter-pills" role="tablist" aria-label={t.title}>
            {tabs.map((tab) => (
              <button
                key={tab.id} type="button" role="tab" aria-selected={screen === tab.id}
                className={`preset-chip ${screen === tab.id ? 'is-selected' : ''}`}
                onClick={() => setScreen(tab.id)}
              >
                {tab.icon} {tab.label}
              </button>
            ))}
          </div>
        )}
        <div className="modal-body">{body}</div>
      </div>
    </div>
  );
}
