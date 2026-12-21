import { describe, expect, it } from 'vitest';
import type { ReviewState } from '@dodam/shared';
import { gradeCard, toFsrs6Parameters } from './scheduler';

const ids = { userId: 'u1', cardId: 'c1' };
const NOW = new Date('2026-06-24T08:00:00.000Z');

describe('gradeCard', () => {
  it('initialises a brand-new card on its first grade', () => {
    const { reviewState, elapsedDays } = gradeCard(null, ids, 'good', NOW);

    expect(reviewState.userId).toBe('u1');
    expect(reviewState.cardId).toBe('c1');
    expect(reviewState.reps).toBe(1);
    expect(reviewState.lapses).toBe(0);
    expect(reviewState.stability).toBeGreaterThan(0);
    expect(reviewState.difficulty).toBeGreaterThan(0);
    // First grade moves a New card out of 'new'.
    expect(reviewState.state).not.toBe('new');
    // Due is in the future relative to the review time.
    expect(new Date(reviewState.dueAt).getTime()).toBeGreaterThan(NOW.getTime());
    expect(elapsedDays).toBe(0);
  });

  it('"again" on a fresh card produces a sooner due date than "easy"', () => {
    const again = gradeCard(null, ids, 'again', NOW).reviewState;
    const easy = gradeCard(null, ids, 'easy', NOW).reviewState;
    expect(new Date(again.dueAt).getTime()).toBeLessThan(new Date(easy.dueAt).getTime());
  });

  it('advances an existing review-state card and counts a lapse on "again"', () => {
    // A card firmly in the Review state, reviewed 10 days ago and due now.
    const reviewed = new Date('2026-06-14T08:00:00.000Z');
    const prior: ReviewState = {
      userId: 'u1',
      cardId: 'c1',
      stability: 10,
      difficulty: 5,
      dueAt: NOW.toISOString(),
      state: 'review',
      learningSteps: 0,
      reps: 3,
      lapses: 0,
      lastReviewAt: reviewed.toISOString(),
    };

    const { reviewState, elapsedDays } = gradeCard(prior, ids, 'again', NOW);

    expect(reviewState.reps).toBe(prior.reps + 1); // a review counts
    expect(reviewState.lapses).toBe(1); // forgetting a reviewed card is a lapse
    expect(reviewState.state).toBe('relearning');
    expect(elapsedDays).toBeCloseTo(10, 0); // ~10 days since last review
  });

  it('maps ts-fsrs state into our string union', () => {
    const { reviewState } = gradeCard(null, ids, 'good', NOW);
    expect(['new', 'learning', 'review', 'relearning']).toContain(reviewState.state);
  });

  it('round-trips learning_steps so a Learning card graduates instead of resetting', () => {
    // First grade: a New card + Good enters Learning at step 1 (~10 min away).
    const first = gradeCard(null, ids, 'good', NOW).reviewState;
    expect(first.state).toBe('learning');
    expect(first.learningSteps).toBe(1);

    // Round-trip: reconstruct from the stored ReviewState and grade Good again at due.
    const second = gradeCard(first, ids, 'good', new Date(first.dueAt)).reviewState;

    // With learning_steps persisted it graduates to Review (days away). Without the
    // round-trip it would be rewound to step 0 and trapped in Learning (~10 min).
    expect(second.state).toBe('review');
    expect(second.learningSteps).toBe(0);
    const intervalMs = new Date(second.dueAt).getTime() - new Date(first.dueAt).getTime();
    expect(intervalMs).toBeGreaterThan(60 * 60 * 1000); // hours/days, not the 10-min step
  });

  describe('per-user parameters (auto-recalibration)', () => {
    // A valid FSRS-6 vector, tweaked away from the defaults so trained-vs-default is observable.
    const CUSTOM_W = toFsrs6Parameters([
      0.2, 1.1, 3.2, 15.7, 7.2, 0.5, 1.5, 0.001, 1.5, 0.1, 1.0, 1.9, 0.1, 0.3, 2.3, 0.2, 3.0, 0.5, 0.6, 0.1, 0.2,
    ]);

    it('grades successfully with a trained w and yields a sane state', () => {
      const { reviewState, elapsedDays } = gradeCard(null, ids, 'good', NOW, CUSTOM_W);
      expect(reviewState.reps).toBe(1);
      expect(reviewState.stability).toBeGreaterThan(0);
      expect(reviewState.state).not.toBe('new');
      expect(elapsedDays).toBe(0);
    });

    it('accepts an older 19-element (FSRS-5) vector via migration', () => {
      const w19 = Array.from({ length: 19 }, (_, i) => CUSTOM_W[i] ?? 0.5);
      const { reviewState } = gradeCard(null, ids, 'good', NOW, w19);
      expect(reviewState.stability).toBeGreaterThan(0);
    });

    it('falls back to the default parameters on an invalid stored vector (never a failed grade)', () => {
      const bad = [1, 2, 3]; // wrong length
      const withBad = gradeCard(null, ids, 'good', NOW, bad).reviewState;
      const withDefault = gradeCard(null, ids, 'good', NOW).reviewState;
      expect(withBad.stability).toBe(withDefault.stability);
      expect(withBad.difficulty).toBe(withDefault.difficulty);
    });

    it('a different w changes the initial memory state (the personal vector is actually used)', () => {
      const trained = gradeCard(null, ids, 'good', NOW, CUSTOM_W).reviewState;
      const defaults = gradeCard(null, ids, 'good', NOW).reviewState;
      expect(trained.stability).not.toBe(defaults.stability);
    });
  });
});

describe('toFsrs6Parameters', () => {
  it('passes a 21-element vector through (validated)', () => {
    const w = Array.from({ length: 21 }, () => 0.4);
    const out = toFsrs6Parameters(w);
    expect(out).toHaveLength(21);
    expect(out.every(Number.isFinite)).toBe(true);
  });

  it('lifts a 19-element FSRS-5 vector to 21 (fsrs-rs optimizer output)', () => {
    const out = toFsrs6Parameters(Array.from({ length: 19 }, () => 0.5));
    expect(out).toHaveLength(21);
    expect(out.every(Number.isFinite)).toBe(true);
  });

  it('throws on an invalid length', () => {
    expect(() => toFsrs6Parameters([1, 2, 3])).toThrow();
  });
});
