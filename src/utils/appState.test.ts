import { describe, expect, it } from 'vitest';
import {
  isSafeId,
  safeHttpsUrl,
  sanitizeQuality,
  sanitizeSavedItems,
  sanitizeThemePref
} from './appState';
import { sanitizeDailyAttempts, sanitizeFreeBest } from '../quiz/quizEngine';

describe('storage sanitizers (corrupt localStorage must never crash)', () => {
  it('saved items: non-array, nulls and bad ids are dropped', () => {
    expect(sanitizeSavedItems('nope')).toEqual([]);
    expect(sanitizeSavedItems({})).toEqual([]);
    expect(
      sanitizeSavedItems([
        null,
        42,
        { kind: 'structure', id: 'biceps-brachii' },
        { kind: 'evil', id: 'x' },
        { kind: 'joint', id: '<script>alert(1)</script>' },
        { kind: 'structure', id: 'biceps-brachii' }
      ])
    ).toEqual([{ kind: 'structure', id: 'biceps-brachii' }]);
  });

  it('theme/quality enums fall back safely', () => {
    expect(sanitizeThemePref('dark')).toBe('dark');
    expect(sanitizeThemePref('"><svg onload=x>')).toBe('auto');
    expect(sanitizeQuality('high')).toBe('high');
    expect(sanitizeQuality(12345)).toBe('auto');
  });

  it('safe ids reject injection shapes and huge strings', () => {
    expect(isSafeId('pectoralis-major')).toBe(true);
    expect(isSafeId('a'.repeat(5000))).toBe(false);
    expect(isSafeId('x" onerror="alert(1)')).toBe(false);
    expect(isSafeId(null)).toBe(false);
  });

  it('only https URLs render as hrefs', () => {
    expect(safeHttpsUrl('https://pubmed.ncbi.nlm.nih.gov/123/')).toContain('https://');
    expect(safeHttpsUrl('javascript:alert(1)')).toBeNull();
    expect(safeHttpsUrl('data:text/html,<script>1</script>')).toBeNull();
    expect(safeHttpsUrl('http://example.com')).toBeNull();
    expect(safeHttpsUrl(undefined)).toBeNull();
    expect(safeHttpsUrl('https://user:pass@evil.example/')).toBeNull();
  });

  it('quiz attempts: corrupt shapes dropped, numbers clamped', () => {
    expect(sanitizeDailyAttempts('garbage')).toEqual({});
    expect(sanitizeDailyAttempts([1, 2])).toEqual({});
    const out = sanitizeDailyAttempts({
      '2026-12-24': {
        status: 'done',
        score: 999999999,
        bestStreak: 99,
        heartsLeft: -5,
        answers: [
          { questionId: 'q1', correct: true, points: 99999, pickedLabel: '<img onerror=x>' },
          'junk',
          null
        ],
        startedAt: 'x'
      },
      'not-a-date': { status: 'done', score: 10, answers: [] },
      '2026-12-23': { status: 'hacked', score: 10, answers: [] }
    }, '2026-12-24');
    expect(Object.keys(out)).toEqual(['2026-12-24']);
    expect(out['2026-12-24'].score).toBeLessThanOrEqual(5000);
    expect(out['2026-12-24'].answers).toHaveLength(1);
    expect(out['2026-12-24'].answers[0].points).toBeLessThanOrEqual(500);
    expect(out['2026-12-24'].heartsLeft).toBe(0);
  });

  it('free-best clamps and drops bad keys', () => {
    expect(sanitizeFreeBest({ quick: 1e12, '<b>': 5, neg: -3 })).toEqual({
      quick: 100000,
      neg: 0
    });
  });
});

describe('adversarial storage (forged quiz history)', () => {
  it('rejects future, pre-epoch and impossible dates; caps entry count', () => {
    const forged = Object.fromEntries([
      ['2099-12-31', { status: 'done', score: 5000, answers: [] }],
      ['2020-01-01', { status: 'done', score: 5000, answers: [] }],
      ['2026-99-99', { status: 'done', score: 5000, answers: [] }],
      ['2026-02-30', { status: 'done', score: 5000, answers: [] }],
      ...Array.from({ length: 3000 }, (_, i) => [
        `2026-${String(1 + (i % 11)).padStart(2, '0')}-${String(1 + (i % 28)).padStart(2, '0')}`,
        { status: 'done', score: 5000, answers: [] }
      ])
    ]);
    const out = sanitizeDailyAttempts(forged, '2026-12-24');
    expect(Object.keys(out).length).toBeLessThanOrEqual(400);
    expect(out['2099-12-31']).toBeUndefined();
    expect(out['2020-01-01']).toBeUndefined();
    expect(out['2026-99-99']).toBeUndefined();
  });
});
