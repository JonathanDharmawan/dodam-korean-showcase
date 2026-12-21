import { describe, expect, it } from 'vitest';
import type { Card, ReviewState } from '@dodam/shared';
import { buildQueue, newAllowance } from './queue';

function card(id: string, level: Card['level'], freqRank: number): Card {
  return {
    id,
    level,
    curriculum: 'ksi',
    headword: id,
    supNo: 0,
    hanja: null,
    reading: 'x',
    pos: null,
    gloss: 'x',
    audioRef: null,
    cardType: 'recognition',
    freqRank,
    ownerId: null,
    prompt: null,
    exampleHangul: null,
    exampleReading: null,
    exampleGloss: null,
  };
}

function dueEntry(id: string, dueAt: string): { card: Card; reviewState: ReviewState } {
  return {
    card: card(id, '1', 0),
    reviewState: {
      userId: 'u1',
      cardId: id,
      stability: 1,
      difficulty: 5,
      dueAt,
      state: 'review',
      learningSteps: 0,
      reps: 1,
      lapses: 0,
      lastReviewAt: null,
    },
  };
}

describe('newAllowance', () => {
  it('returns the remaining daily allowance under the backlog ceiling', () => {
    expect(newAllowance({ dueCount: 5, dailyNewLimit: 10, newDoneToday: 8 })).toBe(2);
  });

  it('never goes negative when the day is over-done', () => {
    expect(newAllowance({ dueCount: 0, dailyNewLimit: 10, newDoneToday: 15 })).toBe(0);
  });

  it('withholds entirely at/above the default 3× ceiling', () => {
    expect(newAllowance({ dueCount: 30, dailyNewLimit: 10, newDoneToday: 0 })).toBe(0);
    expect(newAllowance({ dueCount: 29, dailyNewLimit: 10, newDoneToday: 0 })).toBe(10);
  });

  it('honours an explicit ceiling override', () => {
    expect(newAllowance({ dueCount: 5, dailyNewLimit: 10, newDoneToday: 0, backlogCeiling: 5 })).toBe(0);
  });
});

describe('buildQueue', () => {
  it('caps new cards at the remaining daily allowance', () => {
    const candidates = [card('a', '1', 0), card('b', '1', 1), card('c', '1', 2)];
    const { fresh } = buildQueue({
      due: [],
      candidates,
      dailyNewLimit: 10,
      newDoneToday: 8,
    });
    expect(fresh.map((q) => q.card.id)).toEqual(['a', 'b']); // 10 - 8 = 2
    expect(fresh.every((q) => q.reviewState === null)).toBe(true);
  });

  it('withholds all new cards when the backlog hits the ceiling', () => {
    const due = Array.from({ length: 30 }, (_, i) =>
      dueEntry(`r${i}`, `2026-06-24T0${i % 9}:00:00.000Z`),
    );
    const { fresh } = buildQueue({
      due,
      candidates: [card('a', '1', 0)],
      dailyNewLimit: 10, // ceiling defaults to 30 → backlog 30 >= 30 → withhold
      newDoneToday: 0,
    });
    expect(fresh).toHaveLength(0);
  });

  it('evaluates the backlog brake against backlogDueCount (deck mode) not the passed due list', () => {
    // Deck queue: 0 due cards in this deck but 80 due globally, dailyNewLimit 10 (ceiling 30). The
    // brake must see the GLOBAL backlog and withhold, matching /progress — not leak fresh cards.
    const { fresh } = buildQueue({
      due: [],
      candidates: [card('a', '1', 0), card('b', '1', 1)],
      dailyNewLimit: 10,
      newDoneToday: 0,
      backlogDueCount: 80,
    });
    expect(fresh).toHaveLength(0);
  });

  it('extraNew introduces past an exhausted daily cap (Anki custom study)', () => {
    const candidates = [card('a', '1', 0), card('b', '1', 1), card('c', '1', 2)];
    // Cap fully consumed: base allowance 0…
    expect(buildQueue({ due: [], candidates, dailyNewLimit: 5, newDoneToday: 5 }).fresh).toHaveLength(0);
    // …but explicit extras are additive AFTER the cap.
    const { fresh } = buildQueue({ due: [], candidates, dailyNewLimit: 5, newDoneToday: 5, extraNew: 2 });
    expect(fresh.map((q) => q.card.id)).toEqual(['a', 'b']);
  });

  it('extraNew bypasses the backlog brake (explicit learner intent)', () => {
    const due = Array.from({ length: 30 }, (_, i) => dueEntry(`r${i}`, `2026-06-24T0${i % 9}:00:00.000Z`));
    const input = { due, candidates: [card('a', '1', 0), card('b', '1', 1)], dailyNewLimit: 10, newDoneToday: 0 };
    expect(buildQueue(input).fresh).toHaveLength(0); // brake holds (30 >= 3×10)
    expect(buildQueue({ ...input, extraNew: 2 }).fresh).toHaveLength(2); // extras added after the brake
  });

  it('maxNewTotal clamps everything — limit and extras never lift the §11 free cap', () => {
    const candidates = [card('a', '1', 0), card('b', '1', 1), card('c', '1', 2)];
    // freeCap 5, 4 already done globally → at most 1 more, whatever the limit/extras say.
    const { fresh } = buildQueue({
      due: [],
      candidates,
      dailyNewLimit: 10,
      newDoneToday: 0, // deck-scoped done-count can be 0 while the GLOBAL count is 4
      extraNew: 50,
      maxNewTotal: 1,
    });
    expect(fresh).toHaveLength(1);
    // Fully consumed cap → zero, never negative.
    expect(buildQueue({ due: [], candidates, dailyNewLimit: 10, newDoneToday: 0, extraNew: 50, maxNewTotal: -3 }).fresh).toHaveLength(0);
  });

  it('orders due cards by due time', () => {
    const due = [
      dueEntry('late', '2026-06-24T10:00:00.000Z'),
      dueEntry('early', '2026-06-24T06:00:00.000Z'),
    ];
    const { due: ordered } = buildQueue({
      due,
      candidates: [],
      dailyNewLimit: 10,
      newDoneToday: 0,
    });
    expect(ordered.map((q) => q.card.id)).toEqual(['early', 'late']);
  });

  describe('maxReviews (per-deck daily review cap)', () => {
    const due = [
      dueEntry('late', '2026-06-24T10:00:00.000Z'),
      dueEntry('early', '2026-06-24T06:00:00.000Z'),
      dueEntry('mid', '2026-06-24T08:00:00.000Z'),
    ];

    it('no cap → the full due set (unchanged behaviour)', () => {
      const { due: served } = buildQueue({ due, candidates: [], dailyNewLimit: 10, newDoneToday: 0 });
      expect(served).toHaveLength(3);
    });

    it('cap 0 pauses reviews entirely', () => {
      const { due: served } = buildQueue({ due, candidates: [], dailyNewLimit: 10, newDoneToday: 0, maxReviews: 0 });
      expect(served).toHaveLength(0);
    });

    it('cap below the due count trims to the earliest-due cards', () => {
      const { due: served } = buildQueue({ due, candidates: [], dailyNewLimit: 10, newDoneToday: 0, maxReviews: 2 });
      expect(served.map((q) => q.card.id)).toEqual(['early', 'mid']);
    });

    it('reviews already done today shrink the remaining allowance; done ≥ cap ⇒ empty', () => {
      const some = buildQueue({ due, candidates: [], dailyNewLimit: 10, newDoneToday: 0, maxReviews: 2, reviewsDoneToday: 1 });
      expect(some.due.map((q) => q.card.id)).toEqual(['early']);
      const none = buildQueue({ due, candidates: [], dailyNewLimit: 10, newDoneToday: 0, maxReviews: 2, reviewsDoneToday: 2 });
      expect(none.due).toHaveLength(0);
      // Over-done never goes negative.
      const over = buildQueue({ due, candidates: [], dailyNewLimit: 10, newDoneToday: 0, maxReviews: 2, reviewsDoneToday: 5 });
      expect(over.due).toHaveLength(0);
    });

    it('never caps learning/relearning cards — served free, without spending the review budget (Anki)', () => {
      const learn = (() => {
        const e = dueEntry('learn', '2026-06-24T07:00:00.000Z');
        return { ...e, reviewState: { ...e.reviewState, state: 'learning' as const } };
      })();
      // Cap 0 pauses REVIEW cards, but a learning card (failed minutes ago) must still finish its steps today.
      const capped = buildQueue({ due: [learn, ...due], candidates: [], dailyNewLimit: 10, newDoneToday: 0, maxReviews: 0 });
      expect(capped.due.map((q) => q.card.id)).toEqual(['learn']);
      // Cap 1: the learning card is served WITHOUT consuming the budget, so one review card is served too.
      const withBudget = buildQueue({ due: [learn, ...due], candidates: [], dailyNewLimit: 10, newDoneToday: 0, maxReviews: 1 });
      expect(withBudget.due.map((q) => q.card.id)).toEqual(['early', 'learn']);
    });

    it('does not cap fresh cards, and the backlog brake still sees the FULL due set', () => {
      // 30 due, ceiling 30 (3×10) → brake withholds new cards even though the cap serves only 1.
      const backlog = Array.from({ length: 30 }, (_, i) => dueEntry(`r${i}`, `2026-06-24T0${i % 9}:00:00.000Z`));
      const braked = buildQueue({
        due: backlog,
        candidates: [card('a', '1', 0)],
        dailyNewLimit: 10,
        newDoneToday: 0,
        maxReviews: 1,
      });
      expect(braked.due).toHaveLength(1);
      expect(braked.fresh).toHaveLength(0); // brake evaluated the real backlog (30), not the served 1
      // Below the ceiling, fresh cards flow regardless of the review cap.
      const open = buildQueue({
        due: due,
        candidates: [card('a', '1', 0), card('b', '1', 1)],
        dailyNewLimit: 10,
        newDoneToday: 0,
        maxReviews: 0,
      });
      expect(open.due).toHaveLength(0);
      expect(open.fresh).toHaveLength(2);
    });
  });
});
