/**
 * FSRS-6 scheduler — the ONLY place ts-fsrs is touched (CLAUDE.md §3, §7).
 *
 * Responsibilities:
 *   - Initialise a brand-new card's state on its first grade
 *     (createEmptyCard → next), and
 *   - advance an existing card's state on subsequent grades.
 *
 * Explicitly NOT here: choosing WHICH new cards to introduce. That is our own
 * policy and lives in ./queue.ts. ts-fsrs schedules reviews; it never picks words.
 */
import {
  checkParameters,
  createEmptyCard,
  fsrs,
  generatorParameters,
  migrateParameters,
  Rating as FsrsRating,
  State as FsrsState,
  type Card as FsrsCard,
  type FSRS,
  type Grade,
} from 'ts-fsrs';
import {
  DEFAULT_DESIRED_RETENTION,
  type Rating,
  type ReviewCardState,
  type ReviewState,
} from '@dodam/shared';

const scheduler = fsrs(
  generatorParameters({ request_retention: DEFAULT_DESIRED_RETENTION, enable_fuzz: true }),
);

/**
 * Normalise a w vector into the current 21-element FSRS-6 parameter space, validated. Accepts the
 * older 17/19-element generations (migrateParameters auto-fills) — the fsrs-rs optimizer currently
 * emits FSRS-5 19-vectors, and this seam lifts them before they are stored or used. Throws on
 * anything else. Exported for fsrs/optimizer.ts so ts-fsrs stays imported ONLY here (§18).
 */
export function toFsrs6Parameters(w: readonly number[]): number[] {
  const migrated = migrateParameters([...checkParameters(w)]);
  if (migrated.length !== 21 || !migrated.every(Number.isFinite)) {
    throw new Error(`toFsrs6Parameters: invalid parameter vector (length ${migrated.length})`);
  }
  return migrated;
}

/**
 * Per-user schedulers (auto-recalibration), memoised by the w vector — user counts are
 * small and vectors change rarely, so the cache stays tiny. An invalid stored vector falls back
 * to the default scheduler (defensive: a bad row must never break grading) and caches that
 * decision under the same key.
 */
const schedulersByW = new Map<string, FSRS>();
/** Every per-user retrain mints a NEW vector (~every 200 reviews per user), so a long-lived
 *  process would otherwise accumulate instances forever. FIFO-evict past this bound (Map keeps
 *  insertion order); a hot process just rebuilds a scheduler occasionally — never a failed grade. */
const SCHEDULER_CACHE_MAX = 256;

function schedulerFor(w: readonly number[] | undefined): FSRS {
  if (w === undefined || w.length === 0) return scheduler;
  const key = w.join(',');
  const cached = schedulersByW.get(key);
  if (cached) return cached;
  let built: FSRS;
  try {
    built = fsrs(
      generatorParameters({
        request_retention: DEFAULT_DESIRED_RETENTION,
        enable_fuzz: true,
        w: toFsrs6Parameters(w),
      }),
    );
  } catch {
    built = scheduler; // invalid stored vector → default parameters, never a failed grade
  }
  if (schedulersByW.size >= SCHEDULER_CACHE_MAX) {
    const oldest = schedulersByW.keys().next().value;
    if (oldest !== undefined) schedulersByW.delete(oldest);
  }
  schedulersByW.set(key, built);
  return built;
}

// ---- mapping between our string unions and ts-fsrs enums --------------------

const RATING_TO_FSRS: Record<Rating, Grade> = {
  again: FsrsRating.Again,
  hard: FsrsRating.Hard,
  good: FsrsRating.Good,
  easy: FsrsRating.Easy,
};

const FSRS_STATE_TO_STRING: Record<FsrsState, ReviewCardState> = {
  [FsrsState.New]: 'new',
  [FsrsState.Learning]: 'learning',
  [FsrsState.Review]: 'review',
  [FsrsState.Relearning]: 'relearning',
};

const STRING_TO_FSRS_STATE: Record<ReviewCardState, FsrsState> = {
  new: FsrsState.New,
  learning: FsrsState.Learning,
  review: FsrsState.Review,
  relearning: FsrsState.Relearning,
};

/**
 * Rebuild a ts-fsrs Card from our stored ReviewState so it can be graded again.
 * We start from createEmptyCard() and override the meaningful fields — this keeps
 * us forward-compatible with ts-fsrs Card shape changes (e.g. added bookkeeping
 * fields) instead of hand-listing every property.
 */
function toFsrsCard(state: ReviewState): FsrsCard {
  const last = state.lastReviewAt ? new Date(state.lastReviewAt) : undefined;
  return {
    ...createEmptyCard(last),
    due: new Date(state.dueAt),
    stability: state.stability,
    difficulty: state.difficulty,
    reps: state.reps,
    lapses: state.lapses,
    // Round-trip the short-term step; without it a Learning card resets to step 0.
    learning_steps: state.learningSteps,
    state: STRING_TO_FSRS_STATE[state.state],
    last_review: last,
  };
}

function fromFsrsCard(card: FsrsCard, userId: string, cardId: string): ReviewState {
  return {
    userId,
    cardId,
    stability: card.stability,
    difficulty: card.difficulty,
    dueAt: card.due.toISOString(),
    state: FSRS_STATE_TO_STRING[card.state],
    learningSteps: card.learning_steps,
    reps: card.reps,
    lapses: card.lapses,
    // last_review is always set by scheduler.next(); `?? null` honors the
    // ReviewState contract (null = never reviewed) without a wall-clock read.
    lastReviewAt: card.last_review?.toISOString() ?? null,
  };
}

export interface GradeResult {
  reviewState: ReviewState;
  /** Days since the previous review (0 for a first grade) — for review_log. */
  elapsedDays: number;
}

/**
 * Grade a card. Pass `prev = null` for the card's first-ever review: we
 * createEmptyCard() then advance it (CLAUDE.md §7). Otherwise we advance the
 * stored state. `now` is injectable for deterministic tests. `w` is the user's
 * trained parameter vector (auto-recalibration), omitted = the default FSRS-6 parameters.
 */
export function gradeCard(
  prev: ReviewState | null,
  ids: { userId: string; cardId: string },
  rating: Rating,
  now: Date = new Date(),
  w?: readonly number[],
): GradeResult {
  const current = prev ? toFsrsCard(prev) : createEmptyCard(now);
  const { card, log } = schedulerFor(w).next(current, now, RATING_TO_FSRS[rating]);
  return {
    reviewState: fromFsrsCard(card, ids.userId, ids.cardId),
    elapsedDays: log.elapsed_days,
  };
}

/**
 * When each rating would bring a card back if it were graded at `now` (R's S1 / S4 previews): the due moments
 * (ISO), nothing written. A preview, not a promise: the scheduler's fuzz is seeded by the review instant (ts-fsrs
 * DefaultInitSeedStrategy), so the real grade a little later can land a long interval a day apart. A grade the card
 * could not take (a stored state ts-fsrs refuses) gives null rather than failing the read.
 */
export function previewDueAts<R extends Rating>(
  prev: ReviewState | null,
  ratings: readonly R[],
  now: Date = new Date(),
  w?: readonly number[],
): Record<R, string> | null {
  try {
    const current = prev ? toFsrsCard(prev) : createEmptyCard(now);
    // A clock behind the card's last review would make ts-fsrs throw: preview from that instant instead.
    const at = prev?.lastReviewAt && Date.parse(prev.lastReviewAt) > now.getTime() ? new Date(prev.lastReviewAt) : now;
    const fsrs = schedulerFor(w);
    const out = {} as Record<R, string>;
    for (const r of ratings) out[r] = fsrs.next(current, at, RATING_TO_FSRS[r]).card.due.toISOString();
    return out;
  } catch {
    return null;
  }
}
