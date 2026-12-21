/**
 * New-card introduction policy — OURS, not ts-fsrs's (CLAUDE.md §7).
 *
 * The daily queue = due reviews (from FSRS) + a capped number of NEW cards,
 * ordered by level then frequency. The per-tier daily new-card limit is the main
 * driver of long-term review load, so we LOAD-BALANCE: when the review backlog is
 * large, we withhold new cards to stop the backlog snowballing.
 *
 * This module is pure (no I/O) so it is trivial to unit-test and reason about.
 * The caller fetches due reviews + candidate new cards from Postgres and passes
 * them in. Budget SCOPE (global vs per-deck) is likewise the caller's decision:
 * review.ts passes a deck-scoped `newDoneToday` for every entitled deck session
 * (and free override decks), the global count otherwise — this module is
 * scope-agnostic.
 */
import type { Card, QueueCard, ReviewState } from '@dodam/shared';

export interface BuildQueueInput {
  /** Cards already due, with their state. Caller pre-filters dueAt <= now. */
  due: Array<{ card: Card; reviewState: ReviewState }>;
  /**
   * Not-yet-introduced cards eligible to become new today, already ordered by
   * (level, freqRank). We slice the head of this list.
   */
  candidates: Card[];
  /** Per-tier daily new-card cap for this user. */
  dailyNewLimit: number;
  /** New cards already introduced today IN THE BUDGET'S SCOPE (per-deck for an entitled deck
   *  session, global otherwise), so re-fetching mid-day stays consistent. */
  newDoneToday: number;
  /**
   * Due-review count to evaluate the backlog brake against. Defaults to `due.length`, but a
   * DECK-scoped queue passes the learner's GLOBAL due count here so the §7 brake reflects the real
   * backlog (not just the opened deck's) and agrees with /progress.newRemainingToday.
   */
  backlogDueCount?: number;
  /**
   * Backlog ceiling: if due-review count is at/above this, introduce NO new cards
   * today. Defaults to 3× the daily new limit — a simple, predictable brake.
   */
  backlogCeiling?: number;
  /**
   * Anki-style "custom study" extras: introduce this many ADDITIONAL new cards, added AFTER the
   * daily allowance and the backlog brake are evaluated — i.e. it deliberately bypasses both
   * (explicit learner intent). Still bounded by `maxNewTotal` when set.
   */
  extraNew?: number;
  /**
   * Hard upper bound on the fresh cards this request may introduce, regardless of limit/extras —
   * the §11 free-tier clamp. A non-entitled caller passes `freeNewCardLimit − GLOBAL newDoneToday`
   * so per-deck allowances and `extraNew` can never stack the day's total past the free cap.
   * Omitted (entitled) = unbounded.
   */
  maxNewTotal?: number;
  /**
   * Anki-style daily REVIEW cap: serve at most `maxReviews − reviewsDoneToday` due cards
   * (earliest-due first), 0 pausing reviews entirely. Omitted = uncapped — the default; only a
   * deck session with an explicit per-deck cap passes it (global sessions never cap reviews, §7).
   */
  maxReviews?: number;
  /**
   * Reviews already done today in the CAP's scope (deck-scoped when a deck cap applies), so a
   * re-fetch mid-session keeps shrinking the served set. Only read when `maxReviews` is set.
   */
  reviewsDoneToday?: number;
}

export interface BuildQueueResult {
  due: QueueCard[];
  fresh: QueueCard[];
}

export interface NewAllowanceInput {
  /** Number of reviews currently due (drives the backlog brake). */
  dueCount: number;
  /** Per-tier daily new-card cap for this user. */
  dailyNewLimit: number;
  /** New cards already introduced today. */
  newDoneToday: number;
  /** Backlog ceiling; defaults to 3× the daily new limit. */
  backlogCeiling?: number;
}

/**
 * How many NEW cards the learner may still introduce today: the remaining daily
 * allowance, but zero when the due-review backlog is at/above the ceiling (the §7
 * load-balancing brake). Shared by /queue (the study set) and /progress (the dashboard)
 * so the two agree on the default path. (A per-request `/queue?newLimit=` override is a
 * testing/admin knob that /progress does not see, so the two can differ under it.)
 */
export function newAllowance(input: NewAllowanceInput): number {
  const { dueCount, dailyNewLimit, newDoneToday } = input;
  const backlogCeiling = input.backlogCeiling ?? dailyNewLimit * 3;
  if (dueCount >= backlogCeiling) return 0;
  return Math.max(0, dailyNewLimit - newDoneToday);
}

export function buildQueue(input: BuildQueueInput): BuildQueueResult {
  const { due, candidates, dailyNewLimit, newDoneToday } = input;

  const dueCards: QueueCard[] = [...due]
    .sort((a, b) => Date.parse(a.reviewState.dueAt) - Date.parse(b.reviewState.dueAt))
    .map(({ card, reviewState }) => ({ card, reviewState }));

  const base = newAllowance({
    // Deck-scoped queues pass the global due count so the brake sees the real backlog, not the deck's.
    dueCount: input.backlogDueCount ?? dueCards.length,
    dailyNewLimit,
    newDoneToday,
    backlogCeiling: input.backlogCeiling,
  });
  // Extras are additive AFTER the brake — a zeroed base allowance does not zero explicit extras.
  let allowance = base + Math.max(0, input.extraNew ?? 0);
  // §11 free-tier clamp binds LAST: nothing (limit, extras) lifts the day's total past it.
  if (input.maxNewTotal !== undefined) allowance = Math.min(allowance, Math.max(0, input.maxNewTotal));

  const fresh: QueueCard[] = candidates
    .slice(0, allowance)
    .map((card) => ({ card, reviewState: null }));

  // Per-deck review cap: trim the served due set to today's remaining allowance. Applied
  // AFTER the brake read `dueCards.length` above — the backlog is real even when today's session
  // won't serve all of it. Anki semantics: the cap NEVER withholds learning/relearning cards — a
  // card failed minutes ago must finish its steps today; only review-state cards consume the
  // budget (earliest-due first). Cap 0 (or done ≥ cap) pauses review-state cards for the session.
  let dueServed = dueCards;
  if (input.maxReviews !== undefined) {
    let reviewBudget = Math.max(0, input.maxReviews - (input.reviewsDoneToday ?? 0));
    dueServed = dueCards.filter(({ reviewState }) => {
      if (reviewState?.state !== 'review') return true; // learning/relearning always served
      if (reviewBudget <= 0) return false;
      reviewBudget -= 1;
      return true;
    });
  }

  return { due: dueServed, fresh };
}
