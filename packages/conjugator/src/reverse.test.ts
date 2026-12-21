import { describe, expect, it } from 'vitest';
import { conjugate } from './conjugate.js';
import { nonFinite } from './nonfinite.js';
import { reverse } from './reverse.js';
import type { CellRegister, NonFiniteId, Pos, SentenceType, Tense } from './types.js';

/**
 * Reverse de-conjugation suite: targeted goldens (ambiguity is returned, not
 * guessed away) + the round-trip property — EVERY surface the forward engine
 * can produce for the battery, canonical and variant alike, must reverse to
 * its lemma. This is the recall gate for the inverse shape rules; precision
 * is structural (verify-by-forward).
 */

const has = (surface: string, lemma: string, pos?: Pos): boolean =>
  reverse(surface).some((a) => a.lemma === lemma && (pos === undefined || a.pos === pos));

describe('reverse — targeted goldens', () => {
  it('들어요 is genuinely ambiguous: 듣다 and 들다', () => {
    expect(has('들어요', '듣다', 'verb')).toBe(true);
    expect(has('들어요', '들다', 'verb')).toBe(true);
  });
  it('도와요 → 돕다 (ㅂ-inverse through the fused vowel)', () => {
    expect(has('도와요', '돕다', 'verb')).toBe(true);
  });
  it('드세요 → 먹다 (lexical honorific) and 들다 (morphological)', () => {
    const analyses = reverse('드세요');
    expect(analyses.some((a) => a.lemma === '먹다' && a.cell?.honorific === true)).toBe(true);
    expect(analyses.some((a) => a.lemma === '들다' && a.cell?.honorific === true)).toBe(true);
  });
  it('주무세요/계세요 → the lexical bases', () => {
    expect(has('주무세요', '자다', 'verb')).toBe(true);
    expect(has('계세요', '있다', 'verb')).toBe(true);
  });
  it('사세요 → 살다 and 사다 (both honorific-se)', () => {
    expect(has('사세요', '살다')).toBe(true);
    expect(has('사세요', '사다')).toBe(true);
  });
  it('갑니다/삽니다 → the ㅂ니다-shape strips', () => {
    expect(has('갑니다', '가다', 'verb')).toBe(true);
    expect(has('삽니다', '살다', 'verb')).toBe(true);
  });
  it('fused pasts reverse through two rule levels', () => {
    expect(has('됐어요', '되다', 'verb')).toBe(true);
    expect(has('했어요', '하다', 'verb')).toBe(true);
    expect(has('그랬어요', '그렇다', 'adjective')).toBe(true);
    expect(has('도왔어요', '돕다', 'verb')).toBe(true);
  });
  it('르/러/우-irregular surfaces', () => {
    expect(has('몰라요', '모르다', 'verb')).toBe(true);
    expect(has('이르러요', '이르다', 'verb')).toBe(true);
    expect(has('퍼요', '푸다', 'verb')).toBe(true);
  });
  it('노래요 → 노랗다 (the ㅎ-fused adjective, not a noun guess)', () => {
    expect(has('노래요', '노랗다', 'adjective')).toBe(true);
  });
  it('갈 거예요 → 가다 and 갈다', () => {
    expect(has('갈 거예요', '가다', 'verb')).toBe(true);
    expect(has('갈 거예요', '갈다', 'verb')).toBe(true);
  });
  it('nominals/adnominals with composed jong', () => {
    expect(has('삶', '살다', 'verb')).toBe(true);
    expect(has('만듦', '만들다', 'verb')).toBe(true);
    expect(has('그런', '그렇다', 'adjective')).toBe(true);
    expect(has('추운', '춥다', 'adjective')).toBe(true);
  });
  it('non-finite ids come back labeled', () => {
    const a = reverse('먹으려고').find((x) => x.lemma === '먹다');
    expect(a?.kind).toBe('nonFinite');
    expect(a?.nonFiniteId).toBe('ryeogo');
  });
  it('past interrogative cells come back labeled', () => {
    const a = reverse('먹었습니까').find((x) => x.lemma === '먹다');
    expect(a?.cell).toEqual({ register: 'hapsyo', tense: 'past', type: 'interrogative', honorific: false });
  });
  it('non-verbal input → no analyses', () => {
    expect(reverse('hello')).toEqual([]);
    expect(reverse('')).toEqual([]);
  });
  it('trailing punctuation is stripped', () => {
    expect(has('먹었어요?', '먹다', 'verb')).toBe(true);
  });
});

describe('reverse — round-trip property (every forward surface reverses)', () => {
  const BATTERY: Array<[string, Pos]> = [
    ['가다', 'verb'], ['먹다', 'verb'], ['하다', 'verb'], ['돕다', 'verb'], ['듣다', 'verb'],
    ['짓다', 'verb'], ['모르다', 'verb'], ['살다', 'verb'], ['쓰다', 'verb'], ['마시다', 'verb'],
    ['배우다', 'verb'], ['되다', 'verb'], ['놓다', 'verb'], ['받다', 'verb'], ['웃다', 'verb'],
    ['보내다', 'verb'], ['오다', 'verb'], ['만들다', 'verb'], ['눕다', 'verb'], ['모으다', 'verb'],
    ['이르다', 'verb'], ['푸다', 'verb'], ['공부하다', 'verb'],
    ['춥다', 'adjective'], ['그렇다', 'adjective'], ['바쁘다', 'adjective'], ['좋다', 'adjective'],
    ['다르다', 'adjective'], ['하얗다', 'adjective'], ['멀다', 'adjective'], ['크다', 'adjective'],
    ['아프다', 'adjective'], ['재미있다', 'adjective'],
  ];
  const REGISTERS: CellRegister[] = ['hapsyo', 'haeyo', 'banmal', 'plain'];
  const TENSES: Tense[] = ['present', 'past', 'future', 'suppositive'];
  const TYPES: SentenceType[] = ['declarative', 'interrogative', 'imperative', 'propositive'];
  const NF_IDS: NonFiniteId[] = [
    'go', 'myeon', 'eum', 'gi', 'futureAdnominal', 'pastBase',
    'seo', 'ya', 'nikka', 'jiman', 'myeonseo', 'daga', 'ge',
    'reoPurpose', 'ryeogo', 'geona', 'ji', 'deon',
    'adnominalPresent', 'adnominalPast', 'nde',
  ];

  for (const [lemma, pos] of BATTERY) {
    it(`${lemma} (${pos}): every cell + non-finite surface reverses to it`, () => {
      const missed: string[] = [];
      const check = (surface: string) => {
        if (!reverse(surface).some((a) => a.lemma === lemma && a.pos === pos)) missed.push(surface);
      };
      for (const register of REGISTERS) {
        for (const tense of TENSES) {
          for (const type of TYPES) {
            for (const honorific of [false, true]) {
              const c = conjugate(lemma, pos, { register, tense, type, honorific });
              if (!c) continue;
              for (const v of c.variants) check(v);
            }
          }
        }
      }
      for (const id of NF_IDS) {
        const n = nonFinite(lemma, pos, id);
        if (!n) continue;
        for (const v of n.variants) check(v);
      }
      expect(missed, `surfaces that did not reverse to ${lemma}: ${missed.join(', ')}`).toEqual([]);
    });
  }
});
