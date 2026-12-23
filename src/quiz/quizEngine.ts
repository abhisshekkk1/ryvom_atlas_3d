import type { ExerciseRecord, QuizQuestion, RegionId, StructureRecord } from '../types/anatomy';
import { clampNumber, isRecord } from '../utils/appState';
import { DAILY_EPOCH, dailyDayNumber, istDateKey } from '../utils/dailyDate';

export { DAILY_EPOCH, dailyDayNumber, istDateKey };

/**
 * Pure quiz engine: question generation from the atlas's own data,
 * deterministic seeded runs (Daily Challenge), scoring and the
 * one-attempt-per-day locking rules. No DOM here so it is unit-testable.
 * Every generated question's correct answer is taken verbatim from
 * muscles.json / exercises.json / quiz.json — nothing is invented.
 */

export type QuizModeId =
  | 'quick'
  | 'tap'
  | 'chest'
  | 'back'
  | 'legs'
  | 'arms'
  | 'shoulders'
  | 'core'
  | 'trainer'
  | 'medical'
  | 'daily';

export const GROUP_MODES: QuizModeId[] = ['chest', 'back', 'legs', 'arms', 'shoulders', 'core'];

export const GROUP_REGIONS: Record<string, RegionId[]> = {
  chest: ['chest'],
  back: ['back', 'spine-thorax'],
  legs: ['thigh', 'lower-leg', 'hips-glutes'],
  arms: ['arms', 'forearms'],
  shoulders: ['shoulders'],
  core: ['core']
};

export const MODE_QUESTION_COUNT: Record<QuizModeId, number> = {
  quick: 5,
  tap: 8,
  chest: 8,
  back: 8,
  legs: 8,
  arms: 8,
  shoulders: 8,
  core: 8,
  trainer: 8,
  medical: 8,
  daily: 5
};

export interface GameQuestion {
  id: string;
  kind: 'mcq' | 'tap-3d';
  /** Short category label shown as a chip, e.g. "Trainer · Exercise". */
  category: string;
  prompt: string;
  options?: string[];
  correctIndex?: number;
  targetId?: string;
  targetName?: string;
  /** True when the target sits mainly on the back of the body. */
  backSide?: boolean;
  explanation: string;
  difficulty: 1 | 2 | 3;
  /** Verification metadata: subject (muscle/exercise) + correct entity id. */
  meta: { subjectId?: string; correctId?: string; qType: string };
}

export interface QuizPools {
  functionMcq: GameQuestion[];
  trainerMcq: GameQuestion[];
  medicalMcq: GameQuestion[];
  curatedMcq: GameQuestion[];
  tap: GameQuestion[];
  byGroup: Record<string, GameQuestion[]>;
}

/* ---------------- seeded RNG ---------------- */

export function hashSeed(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle<T>(items: T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/* ---------------- IST dates (user's day) ---------------- */

/** Date keys for the `count` days before `fromKey` (exclusive), newest first. */
export function pastDateKeys(fromKey: string, count: number): string[] {
  const [y, m, d] = fromKey.split('-').map(Number);
  const base = Date.UTC(y, m - 1, d);
  const keys: string[] = [];
  for (let i = 1; i <= count; i += 1) {
    keys.push(new Date(base - i * 86400000).toISOString().slice(0, 10));
  }
  return keys;
}

/** Milliseconds until the next IST midnight. */
export function msUntilIstMidnight(now: Date = new Date()): number {
  const istNow = new Date(now.toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
  const midnight = new Date(istNow);
  midnight.setHours(24, 0, 0, 0);
  return Math.max(0, midnight.getTime() - istNow.getTime());
}

export function dailySeed(dateKey: string): string {
  return `ryvom-daily-${dateKey}`;
}

/* ---------------- question generation ---------------- */

const FAMOUS = new Set([
  'pectoralis-major', 'latissimus-dorsi', 'trapezius', 'deltoid', 'biceps-brachii',
  'triceps-brachii', 'rectus-abdominis', 'external-oblique', 'gluteus-maximus',
  'gluteus-medius', 'rectus-femoris', 'vastus-lateralis', 'vastus-medialis',
  'biceps-femoris', 'semitendinosus', 'gastrocnemius', 'soleus', 'tibialis-anterior',
  'brachioradialis', 'serratus-anterior', 'sternocleidomastoid', 'erector-spinae',
  'adductor-magnus', 'sartorius', 'tensor-fasciae-latae', 'iliopsoas'
]);

const BACK_SIDE = new Set([
  'latissimus-dorsi', 'trapezius', 'rhomboid-major', 'rhomboid-minor', 'erector-spinae',
  'multifidus', 'quadratus-lumborum', 'gluteus-maximus', 'gluteus-medius',
  'biceps-femoris', 'semitendinosus', 'semimembranosus', 'gastrocnemius', 'soleus',
  'triceps-brachii', 'infraspinatus', 'teres-minor', 'teres-major', 'splenius-capitis',
  'levator-scapulae', 'fibularis-longus', 'fibularis-brevis'
]);

function scrubName(text: string, muscle: StructureRecord): string {
  let out = text;
  const names = [muscle.name, muscle.latinName ?? '', ...(muscle.aliases ?? [])]
    .filter((n) => n && n.length > 3)
    .sort((a, b) => b.length - a.length);
  for (const name of names) {
    out = out.replace(new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), 'this muscle');
  }
  return out;
}

function trim(text: string, max = 260): string {
  const t = text.replace(/\s+/g, ' ').trim();
  return t.length <= max ? t : `${t.slice(0, max - 1).trimEnd()}…`;
}

function nerveNames(text: string): Set<string> {
  const found = text.toLowerCase().match(/[a-z]+(?: [a-z]+){0,3} nerve/g) ?? [];
  return new Set(found.map((s) => s.trim()));
}

interface BuiltOption {
  options: string[];
  correctIndex: number;
}

/** Build 4 unique options; distractors are supplied pre-filtered as wrong. */
function buildOptions(
  correct: string,
  distractorPool: string[],
  rng: () => number
): BuiltOption | null {
  const unique = [...new Set(distractorPool.filter((d) => d && d !== correct))];
  if (unique.length < 3) return null;
  const picked = shuffle(unique, rng).slice(0, 3);
  const options = shuffle([correct, ...picked], rng);
  return { options, correctIndex: options.indexOf(correct) };
}

export function buildPools(
  muscles: StructureRecord[],
  exercises: ExerciseRecord[],
  curated: QuizQuestion[],
  seedText = 'ryvom-pools-v1'
): QuizPools {
  const rng = mulberry32(hashSeed(seedText));
  const byId = new Map(muscles.map((m) => [m.id, m]));
  const functionMcq: GameQuestion[] = [];
  const medicalMcq: GameQuestion[] = [];
  const trainerMcq: GameQuestion[] = [];
  const tap: GameQuestion[] = [];
  const byGroup: Record<string, GameQuestion[]> = {};
  for (const g of GROUP_MODES) byGroup[g] = [];

  const groupOf = (m: StructureRecord): string | undefined =>
    GROUP_MODES.find((g) => GROUP_REGIONS[g].includes(m.region));

  for (const m of muscles) {
    const sameRegion = muscles.filter((x) => x.id !== m.id && x.region === m.region).map((x) => x.name);
    const others = muscles.filter((x) => x.id !== m.id && x.region !== m.region).map((x) => x.name);
    // Prefer same-region distractors (harder, fairer), top up from elsewhere.
    const namePool = [...shuffle(sameRegion, rng), ...shuffle(others, rng)];
    const diff: 1 | 2 | 3 = m.coverageLevel === 'group-overview' ? 3 : m.layer === 'muscles-superficial' ? 1 : 2;

    const fn = buildOptions(m.name, namePool, rng);
    if (fn) {
      const q: GameQuestion = {
        id: `fn-${m.id}`,
        kind: 'mcq',
        category: 'Muscle function',
        prompt: `Which muscle does this? “${trim(scrubName(m.general.whatItDoes, m), 220)}”`,
        ...fn,
        targetId: m.id,
        targetName: m.name,
        explanation: `${m.name}: ${trim(m.general.summary, 220)}`,
        difficulty: diff,
        meta: { subjectId: m.id, correctId: m.id, qType: 'function' }
      };
      functionMcq.push(q);
      const g = groupOf(m);
      if (g) byGroup[g].push(q);
    }

    // Medical: origin / insertion / nerve / action, all verbatim from data.
    const medExplain = trim(
      `${m.name} — Origin: ${m.medical.origin[0] ?? ''} Insertion: ${m.medical.insertion[0] ?? ''} Nerve: ${m.medical.nerveSupply}`,
      300
    );
    const origin = m.medical.origin[0];
    if (origin) {
      const built = buildOptions(
        origin,
        muscles.filter((x) => x.id !== m.id).map((x) => x.medical.origin[0] ?? ''),
        rng
      );
      if (built) {
        const q: GameQuestion = {
          id: `med-origin-${m.id}`, kind: 'mcq', category: 'Medical · Origin',
          prompt: `Where does ${m.name} originate?`, ...built,
          targetId: m.id, targetName: m.name, explanation: medExplain,
          difficulty: 2, meta: { subjectId: m.id, correctId: m.id, qType: 'origin' }
        };
        medicalMcq.push(q);
        const g = groupOf(m);
        if (g) byGroup[g].push(q);
      }
    }
    const insertion = m.medical.insertion[0];
    if (insertion) {
      const built = buildOptions(
        insertion,
        muscles.filter((x) => x.id !== m.id).map((x) => x.medical.insertion[0] ?? ''),
        rng
      );
      if (built) {
        medicalMcq.push({
          id: `med-insertion-${m.id}`, kind: 'mcq', category: 'Medical · Insertion',
          prompt: `Where does ${m.name} insert?`, ...built,
          targetId: m.id, targetName: m.name, explanation: medExplain,
          difficulty: 2, meta: { subjectId: m.id, correctId: m.id, qType: 'insertion' }
        });
      }
    }
    const myNerves = nerveNames(m.medical.nerveSupply);
    if (myNerves.size > 0) {
      const safe = muscles
        .filter((x) => x.id !== m.id)
        .filter((x) => [...nerveNames(x.medical.nerveSupply)].every((n) => !myNerves.has(n)))
        .map((x) => x.medical.nerveSupply);
      const built = buildOptions(m.medical.nerveSupply, safe, rng);
      if (built) {
        medicalMcq.push({
          id: `med-nerve-${m.id}`, kind: 'mcq', category: 'Medical · Nerve supply',
          prompt: `What is the nerve supply of ${m.name}?`, ...built,
          targetId: m.id, targetName: m.name, explanation: medExplain,
          difficulty: 3, meta: { subjectId: m.id, correctId: m.id, qType: 'nerve' }
        });
      }
    }
    const action = m.medical.actions[0];
    if (action) {
      const built = buildOptions(m.name, namePool, rng);
      if (built) {
        medicalMcq.push({
          id: `med-action-${m.id}`, kind: 'mcq', category: 'Medical · Action',
          prompt: `Which muscle performs this action? “${trim(scrubName(action, m), 220)}”`, ...built,
          targetId: m.id, targetName: m.name, explanation: medExplain,
          difficulty: diff === 1 ? 2 : 3, meta: { subjectId: m.id, correctId: m.id, qType: 'action' }
        });
      }
    }

    // 3D tap: only clearly visible superficial muscles.
    if (
      m.layer === 'muscles-superficial' &&
      m.coverageLevel !== 'group-overview' &&
      m.region !== 'head-neck' &&
      m.region !== 'hand-foot'
    ) {
      const q: GameQuestion = {
        id: `tap-${m.id}`, kind: 'tap-3d', category: '3D Tap',
        prompt: `Tap the ${m.name} on the 3D body.`,
        targetId: m.id, targetName: m.name, backSide: BACK_SIDE.has(m.id),
        explanation: `${m.name}: ${trim(m.general.whatItDoes, 220)}`,
        difficulty: FAMOUS.has(m.id) ? 1 : 2,
        meta: { subjectId: m.id, correctId: m.id, qType: 'tap' }
      };
      tap.push(q);
      const g = groupOf(m);
      if (g) byGroup[g].push(q);
    }
  }

  // Trainer: exercise <-> primary muscle, both directions.
  for (const ex of exercises) {
    const primary = ex.primaryMuscleIds.map((id) => byId.get(id)).filter(Boolean) as StructureRecord[];
    const involved = new Set([...ex.primaryMuscleIds, ...ex.secondaryMuscleIds]);
    if (primary.length === 0) continue;
    const correctMuscle = primary[0];
    const built = buildOptions(
      correctMuscle.name,
      muscles.filter((m) => !involved.has(m.id)).map((m) => m.name),
      rng
    );
    if (built) {
      const q: GameQuestion = {
        id: `trn-ex-muscle-${ex.id}`, kind: 'mcq', category: 'Trainer · Exercise target',
        prompt: `Which muscle is a PRIMARY target of the ${ex.name}?`, ...built,
        targetId: correctMuscle.id, targetName: correctMuscle.name,
        explanation: trim(`${ex.name}: ${ex.generalSummary}`, 260),
        difficulty: ex.difficulty === 'Beginner' ? 1 : 2,
        meta: { subjectId: ex.id, correctId: correctMuscle.id, qType: 'exercise-muscle' }
      };
      trainerMcq.push(q);
      const g = groupOf(correctMuscle);
      if (g) byGroup[g].push(q);
    }
    for (const pm of primary.slice(0, 2)) {
      const builtEx = buildOptions(
        ex.name,
        exercises
          .filter(
            (e) =>
              e.id !== ex.id &&
              !e.primaryMuscleIds.includes(pm.id) &&
              !e.secondaryMuscleIds.includes(pm.id)
          )
          .map((e) => e.name),
        rng
      );
      if (builtEx) {
        trainerMcq.push({
          id: `trn-muscle-ex-${pm.id}-${ex.id}`, kind: 'mcq', category: 'Trainer · Best exercise',
          prompt: `Which exercise primarily trains the ${pm.name}?`, ...builtEx,
          targetId: pm.id, targetName: pm.name,
          explanation: trim(`${ex.name}: ${ex.generalSummary}`, 260),
          difficulty: ex.difficulty === 'Beginner' ? 1 : 2,
          meta: { subjectId: pm.id, correctId: ex.id, qType: 'muscle-exercise' }
        });
      }
    }
  }

  const curatedMcq: GameQuestion[] = curated
    .filter((q) => q.kind === 'mcq' && q.options && q.correctIndex !== undefined)
    .map((q) => ({
      id: `curated-${q.id}`, kind: 'mcq' as const,
      category: q.mode === 'trainer' ? 'Trainer · Science' : q.mode === 'medical' ? 'Medical · Clinical' : 'Science',
      prompt: q.prompt, options: q.options, correctIndex: q.correctIndex,
      targetId: q.targetStructureId,
      targetName: q.targetStructureId ? byId.get(q.targetStructureId)?.name : undefined,
      explanation: q.explanation, difficulty: 3 as const,
      meta: { subjectId: q.targetStructureId, qType: `curated-${q.mode}` }
    }));
  for (const q of curated) {
    if (q.kind === 'tap-3d' && q.targetStructureId && byId.has(q.targetStructureId)) {
      const m = byId.get(q.targetStructureId)!;
      if (!tap.some((t) => t.targetId === m.id)) {
        tap.push({
          id: `curated-${q.id}`, kind: 'tap-3d', category: '3D Tap',
          prompt: q.prompt, targetId: m.id, targetName: m.name,
          backSide: BACK_SIDE.has(m.id), explanation: q.explanation,
          difficulty: 2, meta: { subjectId: m.id, correctId: m.id, qType: 'tap-curated' }
        });
      }
    }
  }
  // Curated trainer/medical questions join their mode pools too.
  for (const q of curatedMcq) {
    if (q.category.startsWith('Trainer')) trainerMcq.push(q);
    if (q.category.startsWith('Medical')) medicalMcq.push(q);
  }

  return { functionMcq, trainerMcq, medicalMcq, curatedMcq, tap, byGroup };
}

/* ---------------- run generation ---------------- */

function pickVaried(pool: GameQuestion[], count: number, rng: () => number, used: Set<string>): GameQuestion[] {
  const shuffled = shuffle(pool.filter((q) => !used.has(q.id)), rng);
  const picked: GameQuestion[] = [];
  const usedTargets = new Set<string>();
  for (const q of shuffled) {
    if (picked.length >= count) break;
    const key = q.targetId ?? q.id;
    if (usedTargets.has(key)) continue;
    usedTargets.add(key);
    picked.push(q);
  }
  for (const q of shuffled) {
    if (picked.length >= count) break;
    if (!picked.includes(q)) picked.push(q);
  }
  for (const q of picked) used.add(q.id);
  return picked;
}

/** Easy -> hard ramp, shuffled within each difficulty tier. */
function ramp(questions: GameQuestion[], rng: () => number): GameQuestion[] {
  return [1, 2, 3].flatMap((d) => shuffle(questions.filter((q) => q.difficulty === d), rng));
}

/**
 * Generate one run. Same seedText => identical questions, options order
 * and sequence (Daily Challenge fairness). Options are re-shuffled per run
 * seed so repeat plays of other modes feel fresh.
 */
export function generateRun(mode: QuizModeId, pools: QuizPools, seedText: string): GameQuestion[] {
  const rng = mulberry32(hashSeed(seedText));
  const used = new Set<string>();
  let picked: GameQuestion[] = [];

  if (mode === 'quick') {
    picked = [
      ...pickVaried(pools.functionMcq, 2, rng, used),
      ...pickVaried(pools.trainerMcq, 1, rng, used),
      ...pickVaried(pools.curatedMcq, 1, rng, used),
      // Daily tap uses a famous, clearly visible muscle (fair for first-timers).
      ...pickVaried(pools.tap.filter((q) => q.difficulty === 1), 1, rng, used)
    ];
  } else if (mode === 'tap') {
    picked = pickVaried(pools.tap, MODE_QUESTION_COUNT.tap, rng, used);
  } else if (mode === 'trainer') {
    picked = pickVaried(pools.trainerMcq, MODE_QUESTION_COUNT.trainer, rng, used);
  } else if (mode === 'medical') {
    picked = pickVaried(pools.medicalMcq, MODE_QUESTION_COUNT.medical, rng, used);
  } else if (mode === 'daily') {
    // Wordle-style: 5 questions, one of each flavour, same for everyone.
    picked = [
      ...pickVaried(pools.functionMcq, 1, rng, used),
      ...pickVaried(pools.trainerMcq, 1, rng, used),
      ...pickVaried(pools.medicalMcq, 1, rng, used),
      ...pickVaried(pools.curatedMcq, 1, rng, used),
      // Daily tap uses a famous, clearly visible muscle (fair for first-timers).
      ...pickVaried(pools.tap.filter((q) => q.difficulty === 1), 1, rng, used)
    ];
  } else {
    picked = pickVaried(pools.byGroup[mode] ?? [], MODE_QUESTION_COUNT[mode], rng, used);
    if (picked.length < MODE_QUESTION_COUNT[mode]) {
      picked = [...picked, ...pickVaried(pools.functionMcq, MODE_QUESTION_COUNT[mode] - picked.length, rng, used)];
    }
  }

  const ordered = ramp(picked, rng).slice(0, MODE_QUESTION_COUNT[mode]);
  // Re-shuffle MCQ options under the run seed (deterministic for daily).
  return ordered.map((q) => {
    if (q.kind !== 'mcq' || !q.options || q.correctIndex === undefined) return q;
    const correct = q.options[q.correctIndex];
    const options = shuffle(q.options, rng);
    return { ...q, options, correctIndex: options.indexOf(correct) };
  });
}

/* ---------------- scoring & grades ---------------- */

export const MAX_HEARTS = 3;
export const MCQ_TIME_MS = 25000;
export const TAP_TIME_MS = 35000;

export function scoreAnswer(correct: boolean, timeLeftFrac: number, streakBefore: number): number {
  if (!correct) return 0;
  const speedBonus = Math.round(50 * Math.min(1, Math.max(0, timeLeftFrac)));
  const multiplier = 1 + 0.2 * Math.min(streakBefore, 5);
  return Math.round((100 + speedBonus) * multiplier);
}

export type GradeKey = 'beast' | 'pro' | 'rising' | 'learner' | 'warmup';

export function gradeFor(accuracy: number): GradeKey {
  if (accuracy >= 0.9) return 'beast';
  if (accuracy >= 0.75) return 'pro';
  if (accuracy >= 0.55) return 'rising';
  if (accuracy >= 0.35) return 'learner';
  return 'warmup';
}

/* ---------------- daily one-attempt locking ---------------- */

export interface DailyAnswer {
  questionId: string;
  correct: boolean;
  points: number;
  pickedLabel: string;
  /** Milliseconds taken; drives the 🟩/🟨 share grid. */
  timeMs?: number;
  kind?: 'mcq' | 'tap-3d';
}

export interface DailyAttempt {
  dateKey: string;
  status: 'in-progress' | 'done';
  answers: DailyAnswer[];
  score: number;
  bestStreak: number;
  heartsLeft: number;
  startedAt: string;
  completedAt?: string;
}

export type DailyAttempts = Record<string, DailyAttempt>;

export function attemptState(
  attempts: DailyAttempts,
  dateKey: string
): 'not-started' | 'in-progress' | 'done' {
  const a = attempts[dateKey];
  if (!a) return 'not-started';
  return a.status;
}

/** Start (or resume) the single attempt for a date. Done attempts never restart. */
export function startAttempt(
  attempts: DailyAttempts,
  dateKey: string,
  nowIso: string
): { attempts: DailyAttempts; attempt: DailyAttempt; resumed: boolean } {
  const existing = attempts[dateKey];
  if (existing) return { attempts, attempt: existing, resumed: existing.status === 'in-progress' };
  const attempt: DailyAttempt = {
    dateKey, status: 'in-progress', answers: [], score: 0,
    bestStreak: 0, heartsLeft: MAX_HEARTS, startedAt: nowIso
  };
  return { attempts: { ...attempts, [dateKey]: attempt }, attempt, resumed: false };
}

/** Record one answer; ignores duplicates and answers after lock. */
export function recordDailyAnswer(
  attempts: DailyAttempts,
  dateKey: string,
  answer: DailyAnswer,
  heartsLeft: number,
  bestStreak: number
): DailyAttempts {
  const a = attempts[dateKey];
  if (!a || a.status !== 'in-progress') return attempts;
  if (a.answers.some((x) => x.questionId === answer.questionId)) return attempts;
  return {
    ...attempts,
    [dateKey]: {
      ...a,
      answers: [...a.answers, answer],
      score: a.score + answer.points,
      heartsLeft,
      bestStreak: Math.max(a.bestStreak, bestStreak)
    }
  };
}

export function finishAttempt(
  attempts: DailyAttempts,
  dateKey: string,
  nowIso: string
): DailyAttempts {
  const a = attempts[dateKey];
  if (!a || a.status === 'done') return attempts;
  return { ...attempts, [dateKey]: { ...a, status: 'done', completedAt: nowIso } };
}

/* ---------------- Daily Body Quiz: day number, share, percentile ---------------- */

export const DAILY_QUESTION_COUNT = 5;
/** Correct + faster than this = 🟩 in the share grid; correct slower = 🟨. */
export const FAST_ANSWER_MS = 8000;

export function correctCount(attempt: DailyAttempt): number {
  return attempt.answers.filter((a) => a.correct).length;
}

/** Wordle-style emoji grid: 🟩 fast correct, 🟨 slow correct, 🟥 wrong. */
export function shareGrid(answers: DailyAnswer[]): string {
  return answers
    .map((a) => (!a.correct ? '🟥' : (a.timeMs ?? FAST_ANSWER_MS) < FAST_ANSWER_MS ? '🟩' : '🟨'))
    .join('');
}

export function dailyShareText(attempt: DailyAttempt, dayStreak: number): string {
  const n = dailyDayNumber(attempt.dateKey);
  const streak = dayStreak > 1 ? ` · 🔥 ${dayStreak}-day streak` : '';
  return [
    `Ryvom Daily Body Quiz #${n} — ${correctCount(attempt)}/${DAILY_QUESTION_COUNT}, ${attempt.score} pts${streak}`,
    shareGrid(attempt.answers),
    'Play today: https://www.ryvom.in'
  ].join('\n');
}

/**
 * Estimated percentile — there is NO backend and NO live player data.
 * Model: a typical first-time player answers each of the 5 mixed
 * questions correctly with probability ~0.45 (MCQ guessing floor 0.25,
 * tap questions harder), giving a binomial-ish spread of scores.
 * PERCENTILE_BY_CORRECT[c] = estimated % of such players scoring below c
 * correct, nudged ±3 by speed points. UI must label this as an estimate.
 */
const PERCENTILE_BY_CORRECT = [3, 16, 40, 66, 86, 97];

export function estimatedPercentile(correct: number, points: number): number {
  const c = Math.max(0, Math.min(DAILY_QUESTION_COUNT, Math.round(correct)));
  // Max realistic daily points ~5 x (150 x 1.8) = 1350; speed nudge ±3.
  const speedNudge = Math.round(Math.max(-3, Math.min(3, (points / 1350 - 0.4) * 7.5)));
  return Math.max(1, Math.min(99, PERCENTILE_BY_CORRECT[c] + (c === 0 ? 0 : speedNudge)));
}

/* ---------------- titles & badges (no "1st place" language) ---------------- */

export interface QuizTitle {
  id: string;
  minPoints: number;
  en: string;
  hi: string;
  emoji: string;
}

export const QUIZ_TITLES: QuizTitle[] = [
  { id: 'rookie', minPoints: 0, en: 'Warm-Up Rookie', hi: 'वार्म-अप रंगरूट', emoji: '🌱' },
  { id: 'mapper', minPoints: 500, en: 'Muscle Mapper', hi: 'मांसपेशी नक्शाकार', emoji: '🗺️' },
  { id: 'form', minPoints: 1500, en: 'Form Checker', hi: 'फ़ॉर्म परीक्षक', emoji: '🏋️' },
  { id: 'explorer', minPoints: 3000, en: 'Anatomy Explorer', hi: 'शरीर खोजी', emoji: '🧭' },
  { id: 'scholar', minPoints: 6000, en: 'Iron Scholar', hi: 'लोहे का विद्वान', emoji: '📚' },
  { id: 'whisperer', minPoints: 10000, en: 'Body Whisperer', hi: 'शरीर के जानकार', emoji: '🦉' },
  { id: 'master', minPoints: 20000, en: 'Atlas Master', hi: 'एटलस मास्टर', emoji: '👑' }
];

export function titleForPoints(totalPoints: number): { current: QuizTitle; next: QuizTitle | null; pointsToNext: number } {
  let current = QUIZ_TITLES[0];
  for (const t of QUIZ_TITLES) if (totalPoints >= t.minPoints) current = t;
  const next = QUIZ_TITLES[QUIZ_TITLES.indexOf(current) + 1] ?? null;
  return { current, next, pointsToNext: next ? next.minPoints - totalPoints : 0 };
}

export interface QuizBadge {
  id: string;
  en: string;
  hi: string;
  emoji: string;
  enHow: string;
  hiHow: string;
}

export const QUIZ_BADGES: QuizBadge[] = [
  { id: 'first-daily', en: 'First Rep', hi: 'पहला रेप', emoji: '🎯', enHow: 'Finish your first Daily Body Quiz', hiHow: 'पहला डेली बॉडी क्विज़ पूरा करें' },
  { id: 'perfect', en: 'Perfect Five', hi: 'परफेक्ट पाँच', emoji: '💎', enHow: 'Score 5/5 in a daily quiz', hiHow: 'डेली क्विज़ में 5/5 लाएँ' },
  { id: 'streak-7', en: 'Week Warrior', hi: 'हफ़्ते का योद्धा', emoji: '🔥', enHow: 'Play the daily quiz 7 days in a row', hiHow: 'लगातार 7 दिन डेली क्विज़ खेलें' },
  { id: 'speed', en: 'Speed Demon', hi: 'रफ़्तार का बादशाह', emoji: '⚡', enHow: '3 fast correct answers in one daily', hiHow: 'एक डेली में 3 तेज़ सही जवाब' },
  { id: 'tap-master', en: 'Sharpshooter', hi: 'निशानेबाज़', emoji: '👆', enHow: 'Nail the 3D tap question in a daily', hiHow: 'डेली में 3D टैप सवाल सही करें' },
  { id: 'archive', en: 'Time Traveller', hi: 'समय यात्री', emoji: '🕰️', enHow: 'Finish a past day from the archive', hiHow: 'पुराने दिन का क्विज़ पूरा करें' },
  { id: 'comeback', en: 'Comeback Kid', hi: 'वापसी का हीरो', emoji: '💪', enHow: 'Wrong first, then 3 correct in a row', hiHow: 'पहला गलत, फिर लगातार 3 सही' }
];

/** Which badges the attempt history earns (dates come from attempts). */
export function earnedBadgeIds(attempts: DailyAttempts, todayKey: string): Set<string> {
  const done = Object.values(attempts).filter((a) => a.status === 'done');
  const earned = new Set<string>();
  if (done.length > 0) earned.add('first-daily');
  for (const a of done) {
    if (correctCount(a) === DAILY_QUESTION_COUNT) earned.add('perfect');
    const fast = a.answers.filter((x) => x.correct && (x.timeMs ?? Infinity) < FAST_ANSWER_MS).length;
    if (fast >= 3) earned.add('speed');
    if (a.answers.some((x) => x.kind === 'tap-3d' && x.correct)) earned.add('tap-master');
    if (a.dateKey < todayKey) earned.add('archive');
    const seq = a.answers.map((x) => x.correct);
    if (seq.length >= 4 && !seq[0] && seq.slice(1, 4).every(Boolean)) earned.add('comeback');
  }
  if (dayStreak(attempts, todayKey) >= 7) earned.add('streak-7');
  return earned;
}

/* ---------------- leaderboard (your points, on this device) ---------------- */

/** Consecutive finished days ending today (or yesterday if today unplayed). */
export function dayStreak(attempts: DailyAttempts, todayKey: string): number {
  const done = (k: string) => attempts[k]?.status === 'done';
  let cursor = todayKey;
  if (!done(cursor)) {
    cursor = pastDateKeys(todayKey, 1)[0];
    if (!done(cursor)) return 0;
  }
  let streak = 0;
  while (done(cursor)) {
    streak += 1;
    cursor = pastDateKeys(cursor, 1)[0];
  }
  return streak;
}

export interface Leaderboard {
  todayPoints: number;
  weekPoints: number;
  monthPoints: number;
  allTimePoints: number;
  daysPlayed: number;
  streak: number;
  bestDay: { dateKey: string; score: number; correct: number } | null;
  history: Array<{ dateKey: string; dayNumber: number; score: number; correct: number }>;
}

export function buildLeaderboard(attempts: DailyAttempts, todayKey: string): Leaderboard {
  const done = Object.values(attempts)
    .filter((a) => a.status === 'done')
    .sort((a, b) => b.dateKey.localeCompare(a.dateKey));
  const weekKeys = new Set([todayKey, ...pastDateKeys(todayKey, 6)]);
  const monthPrefix = todayKey.slice(0, 7);
  const sum = (list: DailyAttempt[]) => list.reduce((s, a) => s + a.score, 0);
  const best = done.reduce<DailyAttempt | null>(
    (acc, a) => (!acc || a.score > acc.score ? a : acc),
    null
  );
  return {
    todayPoints: attempts[todayKey]?.status === 'done' ? attempts[todayKey].score : 0,
    weekPoints: sum(done.filter((a) => weekKeys.has(a.dateKey))),
    monthPoints: sum(done.filter((a) => a.dateKey.startsWith(monthPrefix))),
    allTimePoints: sum(done),
    daysPlayed: done.length,
    streak: dayStreak(attempts, todayKey),
    bestDay: best ? { dateKey: best.dateKey, score: best.score, correct: correctCount(best) } : null,
    history: done.slice(0, 30).map((a) => ({
      dateKey: a.dateKey,
      dayNumber: dailyDayNumber(a.dateKey),
      score: a.score,
      correct: correctCount(a)
    }))
  };
}

/* ---------------- defensive storage parsing ----------------
   Quiz state lives in localStorage, which the device owner can edit.
   Inflating your own points is harmless, but corrupt shapes must never
   crash the quiz or render injected markup: validate + clamp everything. */

const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;
/** Realistic daily ceiling is ~1,350 pts; clamp well above it. */
export const MAX_DAILY_SCORE = 5000;

function sanitizeAnswer(v: unknown): DailyAnswer | null {
  if (!isRecord(v) || typeof v.questionId !== 'string') return null;
  return {
    questionId: v.questionId.slice(0, 128),
    correct: v.correct === true,
    points: Math.round(clampNumber(v.points, 0, 500)),
    pickedLabel: typeof v.pickedLabel === 'string' ? v.pickedLabel.slice(0, 200) : '',
    timeMs: v.timeMs === undefined ? undefined : clampNumber(v.timeMs, 0, 600000),
    kind: v.kind === 'tap-3d' ? 'tap-3d' : v.kind === 'mcq' ? 'mcq' : undefined
  };
}

function isRealDateKey(key: string): boolean {
  if (!DATE_KEY.test(key)) return false;
  const [y, m, d] = key.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function sanitizeDailyAttempts(v: unknown, todayKey: string = istDateKey()): DailyAttempts {
  if (!isRecord(v)) return {};
  const out: DailyAttempts = {};
  // Cap entry count (newest first) and reject forged dates: before the
  // daily epoch or in the future can never be a real attempt, and
  // thousands of forged rows must not slow the leaderboard render.
  const entries = Object.entries(v)
    .filter(([key]) => isRealDateKey(key) && key >= DAILY_EPOCH && key <= todayKey)
    .sort((a, b) => b[0].localeCompare(a[0]))
    .slice(0, 400);
  for (const [key, raw] of entries) {
    if (!isRecord(raw)) continue;
    if (raw.status !== 'done' && raw.status !== 'in-progress') continue;
    const answers = Array.isArray(raw.answers)
      ? raw.answers.map(sanitizeAnswer).filter((a): a is DailyAnswer => a !== null).slice(0, DAILY_QUESTION_COUNT)
      : [];
    out[key] = {
      dateKey: key,
      status: raw.status,
      answers,
      score: Math.round(clampNumber(raw.score, 0, MAX_DAILY_SCORE)),
      bestStreak: Math.round(clampNumber(raw.bestStreak, 0, DAILY_QUESTION_COUNT)),
      heartsLeft: Math.round(clampNumber(raw.heartsLeft, 0, MAX_HEARTS)),
      startedAt: typeof raw.startedAt === 'string' ? raw.startedAt.slice(0, 40) : '',
      completedAt: typeof raw.completedAt === 'string' ? raw.completedAt.slice(0, 40) : undefined
    };
  }
  return out;
}

export function sanitizeBadgeDates(v: unknown): Record<string, string> {
  if (!isRecord(v)) return {};
  const known = new Set(QUIZ_BADGES.map((b) => b.id));
  const out: Record<string, string> = {};
  for (const [k, val] of Object.entries(v)) {
    if (known.has(k) && typeof val === 'string' && DATE_KEY.test(val)) out[k] = val;
  }
  return out;
}

export function sanitizeFreeBest(v: unknown): Record<string, number> {
  if (!isRecord(v)) return {};
  const out: Record<string, number> = {};
  for (const [k, val] of Object.entries(v)) {
    if (/^[a-z0-9-]{1,64}$/.test(k)) out[k] = Math.round(clampNumber(val, 0, 100000));
  }
  return out;
}
