/**
 * Hangul syllable ⇄ jamo arithmetic (Unicode standard decomposition).
 * Pure math over U+AC00..U+D7A3 — no dependencies.
 */

export const CHOSEONG = [
  'ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ', 'ㅅ',
  'ㅆ', 'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ',
] as const;

export const JUNGSEONG = [
  'ㅏ', 'ㅐ', 'ㅑ', 'ㅒ', 'ㅓ', 'ㅔ', 'ㅕ', 'ㅖ', 'ㅗ', 'ㅘ',
  'ㅙ', 'ㅚ', 'ㅛ', 'ㅜ', 'ㅝ', 'ㅞ', 'ㅟ', 'ㅠ', 'ㅡ', 'ㅢ', 'ㅣ',
] as const;

/** Index 0 = no final consonant. */
export const JONGSEONG = [
  '', 'ㄱ', 'ㄲ', 'ㄳ', 'ㄴ', 'ㄵ', 'ㄶ', 'ㄷ', 'ㄹ', 'ㄺ',
  'ㄻ', 'ㄼ', 'ㄽ', 'ㄾ', 'ㄿ', 'ㅀ', 'ㅁ', 'ㅂ', 'ㅄ', 'ㅅ',
  'ㅆ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ',
] as const;

const BASE = 0xac00;
const LAST = 0xd7a3;

export interface Syllable {
  cho: string;
  jung: string;
  /** '' when the syllable is open. */
  jong: string;
}

export function isHangulSyllable(ch: string): boolean {
  if (ch.length !== 1) return false;
  const code = ch.charCodeAt(0);
  return code >= BASE && code <= LAST;
}

export function decompose(ch: string): Syllable | null {
  if (!isHangulSyllable(ch)) return null;
  const idx = ch.charCodeAt(0) - BASE;
  const cho = CHOSEONG[Math.floor(idx / (21 * 28))];
  const jung = JUNGSEONG[Math.floor(idx / 28) % 21];
  const jong = JONGSEONG[idx % 28];
  if (cho === undefined || jung === undefined || jong === undefined) return null;
  return { cho, jung, jong };
}

export function compose(cho: string, jung: string, jong = ''): string {
  const ci = (CHOSEONG as readonly string[]).indexOf(cho);
  const ji = (JUNGSEONG as readonly string[]).indexOf(jung);
  const gi = (JONGSEONG as readonly string[]).indexOf(jong);
  if (ci < 0 || ji < 0 || gi < 0) {
    throw new Error(`compose: invalid jamo ${cho}/${jung}/${jong || '∅'}`);
  }
  return String.fromCharCode(BASE + (ci * 21 + ji) * 28 + gi);
}

/** Last syllable of a hangul string, decomposed. Null when the last char is not a syllable. */
export function lastSyllable(text: string): Syllable | null {
  if (text.length === 0) return null;
  return decompose(text[text.length - 1] as string);
}

/** Replace the final syllable of `text` with a recomposed one. */
export function replaceLast(text: string, syl: Syllable): string {
  if (text.length === 0) throw new Error('replaceLast: empty string');
  return text.slice(0, -1) + compose(syl.cho, syl.jung, syl.jong);
}

/** True when the final syllable carries a final consonant (받침). */
export function hasBatchim(text: string): boolean {
  const syl = lastSyllable(text);
  return syl !== null && syl.jong !== '';
}

/** Set (or clear) the final consonant of the last syllable. */
export function withJong(text: string, jong: string): string {
  const syl = lastSyllable(text);
  if (!syl) throw new Error(`withJong: not a hangul syllable: ${text}`);
  return replaceLast(text, { ...syl, jong });
}
