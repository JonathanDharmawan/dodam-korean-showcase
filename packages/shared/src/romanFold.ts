/**
 * Romanization search keys — THE single fold authority for Kamus lookup.
 *
 * Imported by BOTH the seed pipeline (which stamps `cards.reading_key`,
 * `surface_reading_key` and `reading_loose`) and the query path (which folds the learner's
 * typed query before it hits those indexes). ONE module, ONE fold: this is the Niàn 0041
 * romanization-key lesson — when the writer and the reader of a search key disagree on the
 * fold by even one rule, rows go silently missing and no test fails.
 *
 * Both functions are pure, zero-dependency and total (any string in, a string out); es-hangul
 * stays PIPELINE-ONLY (it produces the RR these take as input, and is never imported by
 * services/api/src). Tests live in `services/api/src/kamus/fold.test.ts` — packages/shared has
 * no test runner of its own.
 */

/**
 * Characters dropped wholesale from a romanization key: hyphens, ANY whitespace, and
 * apostrophes (straight + typographic). The pipeline's `rr` is already free of them
 * (`build-search-keys.mjs` lowercases and strips `[-\s]`), but a user-authored card's reading
 * is hand-typed — so every key, seeded or not, goes through {@link readingKey}.
 */
const DROPPED = /[-\s'’]/g;

/** Tensed (doubled) consonant digraphs, folded to their plain counterpart. */
const TENSE_DOUBLES = /kk|tt|pp|ss|jj/g;

/**
 * The STRICT search key for one Revised Romanization string: NFC-normalised, lowercased, with
 * every hyphen / whitespace / apostrophe removed. `haknyeon` stays `haknyeon`.
 *
 * This is what `cards.reading_key` (RR of the headword) and `cards.surface_reading_key`
 * (RR of the surface pronunciation, when it differs) hold, and what a latin-mode query is
 * folded to before the strict tiers (5/6) match.
 */
export function readingKey(rr: string): string {
  return rr.normalize('NFC').toLowerCase().replace(DROPPED, '');
}

/**
 * The LOOSE search key: {@link readingKey}, then the vowel/consonant collapses that let a
 * learner who types what a word SOUNDS like still find it (tier 7). `haknyeon` → `haknyon`,
 * `hangnyeon` → `hangnyon`, `kkoch` → `koch`.
 *
 * The rule ORDER is load-bearing and must never be reshuffled — digraphs before singles, so
 * `eo` → `o` fires before `eu` → `u` can rewrite the vowel out from under it:
 *   1. `kk` `tt` `pp` `ss` `jj` → `k` `t` `p` `s` `j`
 *   2. `sh` → `s`
 *   3. `eo` → `o`
 *   4. `eu` → `u`
 *   5. `ae` → `e`
 *   6. `wo` → `o`
 *
 * Deliberately lossy and NOT idempotent (folding can expose a new digraph across a seam), so
 * it is only ever applied to a raw RR string — never to an already-folded key.
 */
export function readingLoose(rr: string): string {
  let out = readingKey(rr);
  out = out.replace(TENSE_DOUBLES, (m) => m.slice(0, 1));
  out = out.replace(/sh/g, 's');
  out = out.replace(/eo/g, 'o');
  out = out.replace(/eu/g, 'u');
  out = out.replace(/ae/g, 'e');
  out = out.replace(/wo/g, 'o');
  return out;
}
