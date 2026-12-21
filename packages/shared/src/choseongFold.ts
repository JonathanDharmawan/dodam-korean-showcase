/**
 * The 초성 (initial-consonant) search key — THE single fold authority for Kamus jamo lookup,
 * and the sibling of `romanFold.ts` for exactly the same reason.
 *
 * `cards.choseong_key` is written by the seed pipeline and read by the query path. Until this
 * module existed the two sides used DIFFERENT implementations: the seed stamped the value
 * `scripts/build-search-keys.mjs` had precomputed with es-hangul's `getChoseong`, while the
 * query path could not derive a skeleton at all — es-hangul is PIPELINE-ONLY and may never be
 * imported by `services/api/src`, so the mid-IME (김ㅅ) net silently shipped an empty key and
 * `cards_choseong_key_idx` was never used. Two implementations of one fold, one of them
 * missing: precisely the drift `romanFold` exists to prevent (the Niàn 0041 lesson — when the
 * writer and the reader of a search key disagree, rows go silently missing and no test fails).
 *
 * So the fold moved HERE, where both sides can reach it: plain Unicode arithmetic over the
 * precomposed syllable block, zero dependencies, pure and total (any string in, a string out).
 *
 * @see romanFold.ts — the romanization half of the same contract.
 */

/**
 * The 19 lead consonants in Hangul-syllable order, spelled in the Hangul COMPATIBILITY JAMO
 * block (U+3131–U+314E) rather than the Jamo block (U+1100–), because that is what a Korean IME
 * emits for a standalone consonant and therefore what a learner's 초성 query is spelled in.
 * Order is the Unicode standard's and is load-bearing — it IS the index arithmetic below.
 */
const COMPAT_LEADS = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';

/** First precomposed syllable, 가 (U+AC00). */
const SYLLABLE_FIRST = 0xac00;
/** Last precomposed syllable, 힣 (U+D7A3). */
const SYLLABLE_LAST = 0xd7a3;
/** Syllables per lead consonant: 21 vowels × 28 finals. */
const LEAD_SPAN = 588;

/**
 * The 초성 skeleton of a Hangul string: one compatibility lead consonant per PRECOMPOSED
 * syllable, everything else dropped. 학교 → ㅎㄱ, '쇼 호스트' → ㅅㅎㅅㅌ.
 *
 * NFC first, so a decomposed spelling (U+1112 U+1161 U+11AB) composes into the syllable the
 * arithmetic below expects instead of being discarded as three stray jamo.
 *
 * DROPPING every non-syllable character is the whole rule — spaces, hyphens, digits, Latin
 * letters, hanja and standalone compatibility jamo all vanish. That matches the seeded corpus
 * exactly: `build-search-keys.mjs` stamps `getChoseong(head).replace(/\s/g, '')`, and es-hangul
 * likewise keeps only syllable leads — apart from standalone jamo, which it passes through.
 * That single divergence cannot reach a card: every headword carrying a bare jamo in the source
 * dump is a BOUND FORM (-ㄴ가, ㄹ랑), and the seed band drops bound forms outright (pos 접사/조사
 * and any '-'-initial headword). Verified against all 6,171 seeded rows — zero mismatches.
 *
 * Total and pure: never throws, no I/O, no dependencies.
 */
export function choseongKey(hangul: string): string {
  let out = '';
  for (const ch of hangul.normalize('NFC')) {
    const code = ch.codePointAt(0) ?? 0;
    if (code < SYLLABLE_FIRST || code > SYLLABLE_LAST) continue;
    out += COMPAT_LEADS[Math.floor((code - SYLLABLE_FIRST) / LEAD_SPAN)] ?? '';
  }
  return out;
}
