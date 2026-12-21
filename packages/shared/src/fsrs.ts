/**
 * FSRS-6 scheduling types — mirror the `review_state` and `review_log` tables.
 *
 * IMPORTANT (CLAUDE.md §7): ts-fsrs schedules REVIEWS only. New-card introduction
 * is OUR policy and lives in the backend queue builder, never inside the library.
 * These types are the contract between that backend logic and the rest of the stack;
 * the app never computes them.
 */

/**
 * Learner rating for a single review. Client-facing string union (stable across
 * the API); the backend maps these to ts-fsrs numeric Rating values.
 */
export type Rating = 'again' | 'hard' | 'good' | 'easy';

export const RATINGS: readonly Rating[] = ['again', 'hard', 'good', 'easy'];

/**
 * FSRS card lifecycle state. Mirrors ts-fsrs `State` (New/Learning/Review/Relearning).
 */
export type ReviewCardState = 'new' | 'learning' | 'review' | 'relearning';

export const REVIEW_CARD_STATES: readonly ReviewCardState[] = [
  'new',
  'learning',
  'review',
  'relearning',
];

/**
 * Per-user scheduling state for one card. PK is (userId, cardId) in Postgres.
 * Dates are ISO-8601 strings on the wire.
 */
export interface ReviewState {
  userId: string;
  cardId: string;
  stability: number;
  difficulty: number;
  /** When the card next becomes due (ISO-8601). */
  dueAt: string;
  state: ReviewCardState;
  /**
   * Current (re)learning step index for ts-fsrs short-term scheduling. Must be
   * round-tripped: dropping it rewinds a Learning/Relearning card to step 0 and it
   * never graduates. 0 once the card reaches Review (CLAUDE.md §7).
   */
  learningSteps: number;
  reps: number;
  lapses: number;
  /** Last time this card was graded (ISO-8601), or null if never reviewed. */
  lastReviewAt: string | null;
}

/** Default target retention for the scheduler (CLAUDE.md §7). */
export const DEFAULT_DESIRED_RETENTION = 0.9;
