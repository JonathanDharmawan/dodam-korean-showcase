/**
 * The Indonesian-gloss search key — THE single fold authority for Kamus gloss lookup, and the
 * third sibling of `romanFold.ts` / `choseongFold.ts` for exactly the same reason.
 *
 * `cards.gloss_normalized` is written by the seed pipeline (`scripts/seed-cards.ts`) and by the
 * one runtime write path (`routes/decks.ts`, add/edit card), and it is read by the query path
 * (`kamus/rank.ts` tiers 10/11/12, and the store's three gloss nets). Until this module existed
 * those THREE sides used TWO different folds:
 *
 *   writers  `gloss.normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim()`  — punctuation KEPT
 *   reader   `…replace(/[^\p{L}\p{N}]+/gu, ' ').trim()`                          — punctuation → space
 *
 * Measured over `data/dodam_master.json` (47,612 glossed entries, the seed's own `buildGloss`)
 * the two disagreed on 30,637 rows — 64.3% of the corpus. Every one of those rows was
 * unreachable through the gloss-EXACT net, and 30,555 through the gloss-PREFIX net, because the
 * stored key and the folded query were different strings. That is the Niàn 0041 drift the
 * romanization and 초성 folds were lifted here to make impossible; the gloss fold had simply
 * never been lifted with them.
 *
 * THE READER'S RULE IS THE RIGHT ONE, and not merely because it was there first:
 *  - A gloss LINE is a punctuation-JOINED list of sense words ('tahun ajaran; kelas'), so its
 *    punctuation is a SEPARATOR, not content. Fold it to a space and a word boundary is exactly
 *    a space — which is what tiers 10/11 are defined in terms of and what `split(' ')` assumes.
 *  - A learner's typed query carries the punctuation THEY chose ('kira-kira'); a stored gloss
 *    carries the punctuation Krdict chose ('kira-kira, kurang lebih'). Collapsing both to the
 *    same shape is the only way the two can ever meet.
 *
 * Pure, zero-dependency and total (any string in, a string out) — the same contract its two
 * siblings hold. Tests live in `services/api/src/kamus/rank.test.ts` (packages/shared has no
 * test runner of its own), including a writer/reader agreement pin over a punctuation-heavy
 * corpus sample.
 *
 * @see romanFold.ts — the romanization third of the same contract.
 * @see choseongFold.ts — the 초성 third.
 */

/**
 * Everything that is neither a letter nor a digit, in RUNS — the separator class. Unicode
 * property escapes, so an Indonesian gloss's accented letters (é in a loanword) and any digit
 * survive while `;` `,` `-` `(` `)` `~` `"` and whitespace all collapse.
 */
const SEPARATORS = /[^\p{L}\p{N}]+/gu;

/**
 * Fold a gloss — or a gloss-shaped query — to its comparison form: NFC, lowercased, every
 * separator run collapsed to ONE space, trimmed.
 *
 *   'Tahun ajaran; kelas'            → 'tahun ajaran kelas'
 *   'kira-kira, kurang lebih'        → 'kira kira kurang lebih'
 *   '  (sekolah)  '                  → 'sekolah'
 *
 * IDEMPOTENT, unlike `readingLoose`: the output contains only letters, digits and single
 * interior spaces, so re-folding it is a no-op. That matters because the same function folds
 * BOTH sides of every gloss comparison — the stored column and the query — and a non-idempotent
 * fold would make `f(stored) === f(query)` depend on how many times each side had been folded.
 */
export function glossKey(text: string): string {
  return text.normalize('NFC').toLowerCase().replace(SEPARATORS, ' ').trim();
}
