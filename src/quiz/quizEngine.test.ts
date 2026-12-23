import { describe, expect, it } from 'vitest';
import musclesJson from '../data/muscles.json';
import exercisesJson from '../data/exercises.json';
import quizJson from '../data/quiz.json';
import type { ExerciseRecord, QuizQuestion, StructureRecord } from '../types/anatomy';
import {
  buildLeaderboard,
  buildPools,
  dailyDayNumber,
  dailySeed,
  dailyShareText,
  earnedBadgeIds,
  estimatedPercentile,
  shareGrid,
  titleForPoints,
  finishAttempt,
  generateRun,
  gradeFor,
  istDateKey,
  MODE_QUESTION_COUNT,
  pastDateKeys,
  recordDailyAnswer,
  scoreAnswer,
  startAttempt,
  type DailyAttempts,
  type QuizModeId
} from './quizEngine';

const muscles = musclesJson as StructureRecord[];
const exercises = exercisesJson as ExerciseRecord[];
const curated = quizJson as QuizQuestion[];
const pools = buildPools(muscles, exercises, curated);
const muscleById = new Map(muscles.map((m) => [m.id, m]));
const exerciseById = new Map(exercises.map((e) => [e.id, e]));
const ALL_MODES: QuizModeId[] = [
  'quick', 'tap', 'chest', 'back', 'legs', 'arms', 'shoulders', 'core', 'trainer', 'medical', 'daily'
];

describe('question pools', () => {
  it('builds large pools from real data', () => {
    expect(pools.functionMcq.length).toBe(muscles.length);
    expect(pools.trainerMcq.length).toBeGreaterThan(60);
    expect(pools.medicalMcq.length).toBeGreaterThan(200);
    expect(pools.tap.length).toBeGreaterThan(25);
    for (const g of ['chest', 'back', 'legs', 'arms', 'shoulders', 'core']) {
      expect(pools.byGroup[g].length).toBeGreaterThanOrEqual(8);
    }
  });

  it('every MCQ has 4 unique options and a valid correct index', () => {
    const all = [
      ...pools.functionMcq, ...pools.trainerMcq, ...pools.medicalMcq, ...pools.curatedMcq
    ];
    for (const q of all) {
      expect(q.options, q.id).toHaveLength(4);
      expect(new Set(q.options).size, q.id).toBe(4);
      expect(q.correctIndex, q.id).toBeGreaterThanOrEqual(0);
      expect(q.correctIndex, q.id).toBeLessThan(4);
    }
  });

  it('function/action correct answer is the subject muscle', () => {
    for (const q of pools.functionMcq) {
      expect(q.options![q.correctIndex!]).toBe(muscleById.get(q.meta.subjectId!)!.name);
    }
  });

  it('trainer exercise->muscle: correct is primary, distractors not involved', () => {
    for (const q of pools.trainerMcq.filter((x) => x.meta.qType === 'exercise-muscle')) {
      const ex = exerciseById.get(q.meta.subjectId!)!;
      expect(ex.primaryMuscleIds).toContain(q.meta.correctId);
      const involvedNames = new Set(
        [...ex.primaryMuscleIds, ...ex.secondaryMuscleIds].map((id) => muscleById.get(id)!.name)
      );
      q.options!.forEach((opt, i) => {
        if (i !== q.correctIndex) expect(involvedNames.has(opt), `${q.id}: ${opt}`).toBe(false);
      });
    }
  });

  it('trainer muscle->exercise: correct trains it, distractors do not', () => {
    for (const q of pools.trainerMcq.filter((x) => x.meta.qType === 'muscle-exercise')) {
      const correctEx = exerciseById.get(q.meta.correctId!)!;
      expect(correctEx.primaryMuscleIds).toContain(q.meta.subjectId);
      for (const opt of q.options!) {
        if (opt === correctEx.name) continue;
        const other = exercises.find((e) => e.name === opt)!;
        expect(other.primaryMuscleIds).not.toContain(q.meta.subjectId);
        expect(other.secondaryMuscleIds).not.toContain(q.meta.subjectId);
      }
    }
  });

  it('medical origin/insertion/nerve answers are verbatim from data', () => {
    for (const q of pools.medicalMcq) {
      const m = muscleById.get(q.meta.subjectId!)!;
      const answer = q.options![q.correctIndex!];
      if (q.meta.qType === 'origin') expect(answer).toBe(m.medical.origin[0]);
      if (q.meta.qType === 'insertion') expect(answer).toBe(m.medical.insertion[0]);
      if (q.meta.qType === 'nerve') expect(answer).toBe(m.medical.nerveSupply);
      if (q.meta.qType === 'action') expect(answer).toBe(m.name);
    }
  });

  it('tap targets are visible superficial muscles', () => {
    for (const q of pools.tap) {
      const m = muscleById.get(q.targetId!)!;
      expect(m.layer).toBe('muscles-superficial');
      expect(m.coverageLevel).not.toBe('group-overview');
    }
  });
});

describe('run generation', () => {
  it('every mode returns the right count with no repeats, across seeds', () => {
    for (const mode of ALL_MODES) {
      for (let s = 0; s < 12; s += 1) {
        const run = generateRun(mode, pools, `seed-${mode}-${s}`);
        expect(run.length, mode).toBe(MODE_QUESTION_COUNT[mode]);
        expect(new Set(run.map((q) => q.id)).size, mode).toBe(run.length);
        for (const q of run) {
          if (q.kind === 'mcq') {
            expect(q.options).toHaveLength(4);
            expect(new Set(q.options).size).toBe(4);
          }
        }
      }
    }
  });

  it('difficulty ramps easy -> hard', () => {
    for (const mode of ALL_MODES) {
      const run = generateRun(mode, pools, `ramp-${mode}`);
      const diffs = run.map((q) => q.difficulty);
      expect(diffs).toEqual([...diffs].sort((a, b) => a - b));
    }
  });

  it('daily is deterministic for a date and differs across dates', () => {
    const a = generateRun('daily', pools, dailySeed('2026-12-24'));
    const b = generateRun('daily', pools, dailySeed('2026-12-24'));
    expect(a.map((q) => [q.id, q.correctIndex])).toEqual(b.map((q) => [q.id, q.correctIndex]));
    const c = generateRun('daily', pools, dailySeed('2026-12-25'));
    expect(c.map((q) => q.id)).not.toEqual(a.map((q) => q.id));
    expect(a).toHaveLength(5);
    expect(a.filter((q) => q.kind === 'tap-3d')).toHaveLength(1);
  });
});

describe('IST dates', () => {
  it('uses Asia/Kolkata day boundary', () => {
    // 2026-12-23 20:00 UTC = 2026-12-24 01:30 IST
    expect(istDateKey(new Date('2026-12-23T20:00:00Z'))).toBe('2026-12-24');
    // 2026-12-23 18:29 UTC = 2026-12-23 23:59 IST
    expect(istDateKey(new Date('2026-12-23T18:29:00Z'))).toBe('2026-12-23');
  });

  it('past keys are consecutive and newest first', () => {
    expect(pastDateKeys('2026-12-24', 3)).toEqual(['2026-12-23', '2026-12-22', '2026-12-21']);
    expect(pastDateKeys('2027-01-01', 2)).toEqual(['2026-12-31', '2026-12-30']);
  });
});

describe('daily one-attempt locking', () => {
  it('start -> answer -> finish locks; restart returns the locked attempt', () => {
    let attempts: DailyAttempts = {};
    const started = startAttempt(attempts, '2026-12-24', 't0');
    attempts = started.attempts;
    expect(started.resumed).toBe(false);

    // Refresh mid-run: same attempt resumes, answers preserved.
    attempts = recordDailyAnswer(attempts, '2026-12-24',
      { questionId: 'q1', correct: true, points: 150, pickedLabel: 'A' }, 3, 1);
    const resumed = startAttempt(attempts, '2026-12-24', 't1');
    expect(resumed.resumed).toBe(true);
    expect(resumed.attempt.answers).toHaveLength(1);
    expect(resumed.attempt.score).toBe(150);

    // Duplicate answer for same question is ignored.
    attempts = recordDailyAnswer(attempts, '2026-12-24',
      { questionId: 'q1', correct: true, points: 150, pickedLabel: 'A' }, 3, 1);
    expect(attempts['2026-12-24'].answers).toHaveLength(1);
    expect(attempts['2026-12-24'].score).toBe(150);

    attempts = finishAttempt(attempts, '2026-12-24', 't2');
    expect(attempts['2026-12-24'].status).toBe('done');

    // No retries: starting again returns locked attempt, answers rejected.
    const again = startAttempt(attempts, '2026-12-24', 't3');
    expect(again.attempt.status).toBe('done');
    expect(again.resumed).toBe(false);
    const after = recordDailyAnswer(attempts, '2026-12-24',
      { questionId: 'q2', correct: true, points: 100, pickedLabel: 'B' }, 3, 2);
    expect(after['2026-12-24'].answers).toHaveLength(1);

    // A different (past) day is independent and playable once.
    const past = startAttempt(attempts, '2026-12-20', 't4');
    expect(past.attempt.status).toBe('in-progress');
    expect(past.attempt.answers).toHaveLength(0);
  });
});

describe('scoring', () => {
  it('speed bonus and streak multiplier apply; wrong = 0', () => {
    expect(scoreAnswer(false, 1, 5)).toBe(0);
    expect(scoreAnswer(true, 0, 0)).toBe(100);
    expect(scoreAnswer(true, 1, 0)).toBe(150);
    expect(scoreAnswer(true, 1, 5)).toBe(300);
    expect(scoreAnswer(true, 1, 99)).toBe(300); // multiplier caps
  });

  it('grades by accuracy', () => {
    expect(gradeFor(1)).toBe('beast');
    expect(gradeFor(0.8)).toBe('pro');
    expect(gradeFor(0.6)).toBe('rising');
    expect(gradeFor(0.4)).toBe('learner');
    expect(gradeFor(0.1)).toBe('warmup');
  });
});

describe('daily body quiz: day number, share, percentile', () => {
  const mkAttempt = (dateKey: string, correctFlags: boolean[], score = 500) => ({
    dateKey, status: 'done' as const, score, bestStreak: 2, heartsLeft: 3,
    startedAt: 't', completedAt: 't2',
    answers: correctFlags.map((correct, i) => ({
      questionId: `q${i}`, correct, points: correct ? 120 : 0,
      pickedLabel: 'A', timeMs: correct ? (i % 2 ? 12000 : 3000) : 9000,
      kind: 'mcq' as const
    }))
  });

  it('day number counts from epoch', () => {
    expect(dailyDayNumber('2026-11-24')).toBe(1);
    expect(dailyDayNumber('2026-12-23')).toBe(30);
    expect(dailyDayNumber('2026-12-24')).toBe(31);
  });

  it('share grid + text are Wordle-style', () => {
    const a = mkAttempt('2026-12-23', [true, true, false, true, true], 820);
    expect(shareGrid(a.answers)).toBe('🟩🟨🟥🟨🟩');
    const text = dailyShareText(a, 4);
    expect(text).toContain('Ryvom Daily Body Quiz #30 — 4/5, 820 pts');
    expect(text).toContain('🔥 4-day streak');
    expect(text).toContain('https://www.ryvom.in');
  });

  it('percentile estimate is monotonic in correct count and points', () => {
    let prev = -1;
    for (let c = 0; c <= 5; c += 1) {
      const p = estimatedPercentile(c, c * 150);
      expect(p).toBeGreaterThan(prev);
      expect(p).toBeGreaterThanOrEqual(1);
      expect(p).toBeLessThanOrEqual(99);
      prev = p;
    }
    expect(estimatedPercentile(4, 900)).toBeGreaterThanOrEqual(estimatedPercentile(4, 400));
    expect(estimatedPercentile(5, 1200)).toBeGreaterThan(90);
    expect(estimatedPercentile(0, 0)).toBeLessThan(10);
  });

  it('titles progress by all-time points, no rank language', () => {
    expect(titleForPoints(0).current.en).toBe('Warm-Up Rookie');
    expect(titleForPoints(499).next?.en).toBe('Muscle Mapper');
    expect(titleForPoints(500).current.en).toBe('Muscle Mapper');
    expect(titleForPoints(10000).current.en).toBe('Body Whisperer');
    const top = titleForPoints(99999);
    expect(top.current.en).toBe('Atlas Master');
    expect(top.next).toBeNull();
    expect(titleForPoints(400).pointsToNext).toBe(100);
  });

  it('leaderboard totals, streak, best day and badges derive from attempts', () => {
    const attempts: DailyAttempts = {
      '2026-12-23': mkAttempt('2026-12-23', [true, true, true, true, true], 900),
      '2026-12-22': mkAttempt('2026-12-22', [true, false, true, false, true], 400),
      '2026-12-21': mkAttempt('2026-12-21', [false, true, true, true, false], 450),
      '2026-11-30': mkAttempt('2026-11-30', [true, true, false, false, false], 250)
    };
    const lb = buildLeaderboard(attempts, '2026-12-23');
    expect(lb.todayPoints).toBe(900);
    expect(lb.weekPoints).toBe(1750);
    expect(lb.monthPoints).toBe(1750);
    expect(lb.allTimePoints).toBe(2000);
    expect(lb.daysPlayed).toBe(4);
    expect(lb.streak).toBe(3);
    expect(lb.bestDay?.dateKey).toBe('2026-12-23');
    expect(lb.history[0].dayNumber).toBe(30);
    const badges = earnedBadgeIds(attempts, '2026-12-23');
    expect(badges.has('first-daily')).toBe(true);
    expect(badges.has('perfect')).toBe(true);
    expect(badges.has('archive')).toBe(true);
    expect(badges.has('comeback')).toBe(true);
    expect(badges.has('streak-7')).toBe(false);
  });

  it('daily run is exactly 5 with one 3D tap', () => {
    const run = generateRun('daily', pools, dailySeed('2026-12-23'));
    expect(run).toHaveLength(5);
    expect(run.filter((q) => q.kind === 'tap-3d')).toHaveLength(1);
    expect(run.find((q) => q.kind === 'tap-3d')?.difficulty).toBe(1);
    expect(new Set(run.map((q) => q.id)).size).toBe(5);
  });
});
