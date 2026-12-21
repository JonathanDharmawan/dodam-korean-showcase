import type { Card } from './cards';
import type { ReviewState } from './fsrs';

/** A card paired with its scheduling state (null = not yet introduced / new). */
export interface QueueCard {
  card: Card;
  reviewState: ReviewState | null;
}
