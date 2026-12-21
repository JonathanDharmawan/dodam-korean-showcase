import { describe, expect, it } from 'vitest';
import { conjugate } from './conjugate.js';
import { nonFinite } from './nonfinite.js';
import { SLOT_TO_CELL } from './types.js';
import type { CellRegister, NonFiniteId, Pos, Register, Slot, Tense } from './types.js';

/**
 * The D0 gate suite: golden forms for the 18-cell kamus grid (+ honorific
 * overlay) across regular stems and every irregular class. Every expected form
 * here is standard-textbook Korean; a failure is an engine bug, never a fixture
 * to "adjust". The full ~40-form oracle diff vs koreanverb.app is the D2a gate.
 */

/** Slot-vocabulary adapter: the D0 fixtures speak the original 6 slot names. */
function cj(lemma: string, pos: Pos, register: CellRegister, slot: Slot, opts: { honorific?: boolean } = {}) {
  return conjugate(lemma, pos, { register, ...SLOT_TO_CELL[slot], honorific: opts.honorific });
}

type Golden = [lemma: string, pos: Pos, register: Register, slot: Slot, form: string];

const GOLDEN: Golden[] = [
  // ── regular vowel stem: 가다
  ['가다', 'verb', 'hapsyo', 'present', '갑니다'],
  ['가다', 'verb', 'hapsyo', 'question', '갑니까'],
  ['가다', 'verb', 'hapsyo', 'past', '갔습니다'],
  ['가다', 'verb', 'hapsyo', 'future', '갈 겁니다'],
  ['가다', 'verb', 'hapsyo', 'imperative', '가십시오'],
  ['가다', 'verb', 'hapsyo', 'propositive', '갑시다'],
  ['가다', 'verb', 'haeyo', 'present', '가요'],
  ['가다', 'verb', 'haeyo', 'past', '갔어요'],
  ['가다', 'verb', 'haeyo', 'future', '갈 거예요'],
  ['가다', 'verb', 'haeyo', 'imperative', '가세요'],
  ['가다', 'verb', 'banmal', 'present', '가'],
  ['가다', 'verb', 'banmal', 'past', '갔어'],
  ['가다', 'verb', 'banmal', 'future', '갈 거야'],
  ['가다', 'verb', 'banmal', 'propositive', '가자'],
  // ── regular batchim stem: 먹다
  ['먹다', 'verb', 'hapsyo', 'present', '먹습니다'],
  ['먹다', 'verb', 'hapsyo', 'past', '먹었습니다'],
  ['먹다', 'verb', 'hapsyo', 'propositive', '먹읍시다'],
  ['먹다', 'verb', 'haeyo', 'present', '먹어요'],
  ['먹다', 'verb', 'haeyo', 'imperative', '먹으세요'],
  ['먹다', 'verb', 'haeyo', 'future', '먹을 거예요'],
  ['먹다', 'verb', 'banmal', 'present', '먹어'],
  ['먹다', 'verb', 'banmal', 'propositive', '먹자'],
  // ── contraction battery
  ['오다', 'verb', 'haeyo', 'present', '와요'],
  ['배우다', 'verb', 'haeyo', 'present', '배워요'],
  ['마시다', 'verb', 'haeyo', 'present', '마셔요'],
  ['마시다', 'verb', 'haeyo', 'past', '마셨어요'],
  ['보내다', 'verb', 'haeyo', 'present', '보내요'],
  ['서다', 'verb', 'haeyo', 'present', '서요'],
  ['켜다', 'verb', 'haeyo', 'present', '켜요'],
  ['되다', 'verb', 'haeyo', 'present', '돼요'],
  ['되다', 'verb', 'haeyo', 'past', '됐어요'],
  ['기다리다', 'verb', 'haeyo', 'present', '기다려요'],
  ['쉬다', 'verb', 'haeyo', 'present', '쉬어요'],
  // ── 하다
  ['하다', 'verb', 'haeyo', 'present', '해요'],
  ['하다', 'verb', 'haeyo', 'past', '했어요'],
  ['하다', 'verb', 'hapsyo', 'past', '했습니다'],
  ['공부하다', 'verb', 'haeyo', 'present', '공부해요'],
  // ── ㅂ-irregular
  ['돕다', 'verb', 'haeyo', 'present', '도와요'],
  ['돕다', 'verb', 'haeyo', 'imperative', '도우세요'],
  ['돕다', 'verb', 'hapsyo', 'present', '돕습니다'],
  ['돕다', 'verb', 'hapsyo', 'propositive', '도웁시다'],
  ['돕다', 'verb', 'haeyo', 'future', '도울 거예요'],
  ['춥다', 'adjective', 'haeyo', 'present', '추워요'],
  ['어렵다', 'adjective', 'haeyo', 'present', '어려워요'],
  ['어렵다', 'adjective', 'haeyo', 'past', '어려웠어요'],
  ['고맙다', 'adjective', 'haeyo', 'present', '고마워요'],
  ['입다', 'verb', 'haeyo', 'present', '입어요'], // regular ㅂ
  ['좁다', 'adjective', 'haeyo', 'present', '좁아요'], // regular ㅂ adjective
  // ── ㄷ-irregular
  ['듣다', 'verb', 'haeyo', 'present', '들어요'],
  ['듣다', 'verb', 'haeyo', 'imperative', '들으세요'],
  ['듣다', 'verb', 'hapsyo', 'present', '듣습니다'],
  ['듣다', 'verb', 'haeyo', 'future', '들을 거예요'],
  ['걷다', 'verb', 'haeyo', 'present', '걸어요'],
  ['받다', 'verb', 'haeyo', 'present', '받아요'], // regular ㄷ
  ['믿다', 'verb', 'haeyo', 'present', '믿어요'], // regular ㄷ
  // ── ㅅ-irregular (contraction blocked)
  ['짓다', 'verb', 'haeyo', 'present', '지어요'],
  ['낫다', 'verb', 'haeyo', 'present', '나아요'],
  ['짓다', 'verb', 'haeyo', 'future', '지을 거예요'],
  ['웃다', 'verb', 'haeyo', 'present', '웃어요'], // regular ㅅ
  // ── 르-irregular
  ['다르다', 'adjective', 'haeyo', 'present', '달라요'],
  ['모르다', 'verb', 'haeyo', 'present', '몰라요'],
  ['부르다', 'verb', 'haeyo', 'present', '불러요'],
  ['빠르다', 'adjective', 'haeyo', 'present', '빨라요'],
  ['모르다', 'verb', 'hapsyo', 'present', '모릅니다'],
  ['따르다', 'verb', 'haeyo', 'present', '따라요'], // 으-regular, NOT 르-irregular
  // ── ㄹ-final
  ['살다', 'verb', 'hapsyo', 'present', '삽니다'],
  ['살다', 'verb', 'haeyo', 'present', '살아요'],
  ['살다', 'verb', 'haeyo', 'imperative', '사세요'],
  ['살다', 'verb', 'hapsyo', 'imperative', '사십시오'],
  ['살다', 'verb', 'hapsyo', 'propositive', '삽시다'],
  ['살다', 'verb', 'haeyo', 'future', '살 거예요'],
  ['살다', 'verb', 'banmal', 'propositive', '살자'],
  ['만들다', 'verb', 'hapsyo', 'present', '만듭니다'],
  ['만들다', 'verb', 'haeyo', 'present', '만들어요'],
  ['알다', 'verb', 'haeyo', 'present', '알아요'],
  // ── ㅡ-drop
  ['쓰다', 'verb', 'haeyo', 'present', '써요'],
  ['바쁘다', 'adjective', 'haeyo', 'present', '바빠요'],
  ['예쁘다', 'adjective', 'haeyo', 'present', '예뻐요'],
  ['크다', 'adjective', 'haeyo', 'present', '커요'],
  ['쓰다', 'verb', 'hapsyo', 'present', '씁니다'],
  ['바쁘다', 'adjective', 'haeyo', 'past', '바빴어요'],
  // ── ㅎ-irregular
  ['그렇다', 'adjective', 'haeyo', 'present', '그래요'],
  ['그렇다', 'adjective', 'hapsyo', 'present', '그렇습니다'],
  ['그렇다', 'adjective', 'haeyo', 'future', '그럴 거예요'],
  ['노랗다', 'adjective', 'haeyo', 'present', '노래요'],
  ['하얗다', 'adjective', 'haeyo', 'present', '하얘요'],
  ['어떻다', 'adjective', 'haeyo', 'present', '어때요'],
  ['좋다', 'adjective', 'haeyo', 'present', '좋아요'], // regular ㅎ
  ['놓다', 'verb', 'haeyo', 'present', '놓아요'], // ㅎ-final verb = regular
  // ── 러- and 우-irregular
  ['이르다', 'verb', 'haeyo', 'present', '이르러요'],
  ['푸르다', 'adjective', 'haeyo', 'present', '푸르러요'],
  ['푸다', 'verb', 'haeyo', 'present', '퍼요'],
];

describe('D0 golden forms', () => {
  for (const [lemma, pos, register, slot, form] of GOLDEN) {
    it(`${lemma} · ${register}/${slot} → ${form}`, () => {
      const c = cj(lemma, pos, register, slot);
      expect(c, `${lemma} ${register}/${slot} returned null`).not.toBeNull();
      expect(c?.form).toBe(form);
      expect(c?.variants[0]).toBe(form);
    });
  }
});

describe('variants (the typed-grading accept-set)', () => {
  it('하다 past carries 하였- variants', () => {
    expect(cj('하다', 'verb', 'haeyo', 'past')?.variants).toContain('하였어요');
    expect(cj('하다', 'verb', 'hapsyo', 'past')?.variants).toContain('하였습니다');
  });
  it('되다 carries the uncontracted variants', () => {
    expect(cj('되다', 'verb', 'haeyo', 'present')?.variants).toContain('되어요');
    expect(cj('되다', 'verb', 'haeyo', 'past')?.variants).toContain('되었어요');
  });
  it('보내다 carries 보내어요', () => {
    expect(cj('보내다', 'verb', 'haeyo', 'present')?.variants).toContain('보내어요');
  });
  it('hapsyo future carries 것입니다', () => {
    expect(cj('가다', 'verb', 'hapsyo', 'future')?.variants).toContain('갈 것입니다');
  });
  it('banmal imperative accepts the 해라체 -라 form', () => {
    expect(cj('먹다', 'verb', 'banmal', 'imperative')?.variants).toContain('먹어라');
    expect(cj('가다', 'verb', 'banmal', 'imperative')?.variants).toContain('가라');
  });
  it('haeyo imperative also accepts the plain -아/어요 form', () => {
    expect(cj('가다', 'verb', 'haeyo', 'imperative')?.variants).toContain('가요');
  });
});

describe('honorific overlay (the two-axes rule)', () => {
  const H: Golden[] = [
    ['가다', 'verb', 'haeyo', 'present', '가세요'],
    ['가다', 'verb', 'haeyo', 'past', '가셨어요'],
    ['가다', 'verb', 'hapsyo', 'present', '가십니다'],
    ['가다', 'verb', 'hapsyo', 'past', '가셨습니다'],
    ['가다', 'verb', 'hapsyo', 'imperative', '가십시오'],
    ['가다', 'verb', 'haeyo', 'future', '가실 거예요'],
    ['가다', 'verb', 'banmal', 'present', '가셔'],
    ['가다', 'verb', 'banmal', 'past', '가셨어'],
    ['살다', 'verb', 'haeyo', 'present', '사세요'],
    ['듣다', 'verb', 'haeyo', 'present', '들으세요'],
    ['돕다', 'verb', 'haeyo', 'present', '도우세요'],
    ['읽다', 'verb', 'haeyo', 'present', '읽으세요'],
  ];
  for (const [lemma, pos, register, slot, form] of H) {
    it(`${lemma} +si · ${register}/${slot} → ${form}`, () => {
      expect(cj(lemma, pos, register, slot, { honorific: true })?.form).toBe(form);
    });
  }
  it('lexical honorifics replace the lemma', () => {
    expect(cj('먹다', 'verb', 'haeyo', 'present', { honorific: true })?.form).toBe('드세요');
    expect(cj('자다', 'verb', 'haeyo', 'present', { honorific: true })?.form).toBe('주무세요');
    expect(cj('있다', 'verb', 'haeyo', 'present', { honorific: true })?.form).toBe('계세요');
    expect(cj('먹다', 'verb', 'hapsyo', 'present', { honorific: true })?.form).toBe('드십니다');
  });
});

describe('non-conjugable cells return null (never throw)', () => {
  it('adjective imperative/propositive', () => {
    expect(cj('춥다', 'adjective', 'haeyo', 'imperative')).toBeNull();
    expect(cj('바쁘다', 'adjective', 'banmal', 'propositive')).toBeNull();
  });
  it('honorific propositive (D2a inventory)', () => {
    expect(cj('가다', 'verb', 'hapsyo', 'propositive', { honorific: true })).toBeNull();
  });
  it('malformed lemma', () => {
    expect(cj('가', 'verb', 'haeyo', 'present')).toBeNull();
    expect(cj('go', 'verb', 'haeyo', 'present')).toBeNull();
  });
});

// ─────────────────────────── D2a cells ───────────────────────────

type CellGolden = [lemma: string, pos: Pos, register: CellRegister, tense: Tense, form: string];

describe('suppositive -겠- (dongsa "future conditional")', () => {
  const G: CellGolden[] = [
    ['가다', 'verb', 'hapsyo', 'suppositive', '가겠습니다'],
    ['알다', 'verb', 'hapsyo', 'suppositive', '알겠습니다'], // ㄹ kept before ㄱ
    ['살다', 'verb', 'hapsyo', 'suppositive', '살겠습니다'],
    ['듣다', 'verb', 'hapsyo', 'suppositive', '듣겠습니다'], // no ㄷ-mutation
    ['하다', 'verb', 'hapsyo', 'suppositive', '하겠습니다'],
    ['먹다', 'verb', 'haeyo', 'suppositive', '먹겠어요'],
    ['좋다', 'adjective', 'haeyo', 'suppositive', '좋겠어요'],
    ['먹다', 'verb', 'banmal', 'suppositive', '먹겠어'],
    ['먹다', 'verb', 'plain', 'suppositive', '먹겠다'],
  ];
  for (const [lemma, pos, register, tense, form] of G) {
    it(`${lemma} · ${register}/${tense} → ${form}`, () => {
      expect(conjugate(lemma, pos, { register, tense })?.form).toBe(form);
    });
  }
  it('suppositive interrogative', () => {
    expect(conjugate('하다', 'verb', { register: 'hapsyo', tense: 'suppositive', type: 'interrogative' })?.form).toBe('하겠습니까');
    expect(conjugate('먹다', 'verb', { register: 'plain', tense: 'suppositive', type: 'interrogative' })?.form).toBe('먹겠니');
  });
});

describe('past/future interrogatives (the tense × type split)', () => {
  it('hapsyo past questions', () => {
    expect(conjugate('먹다', 'verb', { register: 'hapsyo', tense: 'past', type: 'interrogative' })?.form).toBe('먹었습니까');
    expect(conjugate('가다', 'verb', { register: 'hapsyo', tense: 'past', type: 'interrogative' })?.form).toBe('갔습니까');
    expect(conjugate('하다', 'verb', { register: 'hapsyo', tense: 'past', type: 'interrogative' })?.form).toBe('했습니까');
  });
  it('hapsyo future question carries both 겁니까/것입니까', () => {
    const c = conjugate('가다', 'verb', { register: 'hapsyo', tense: 'future', type: 'interrogative' });
    expect(c?.form).toBe('갈 겁니까');
    expect(c?.variants).toContain('갈 것입니까');
  });
  it('haeyo/banmal questions are the declarative surface (intonation)', () => {
    expect(conjugate('먹다', 'verb', { register: 'haeyo', tense: 'past', type: 'interrogative' })?.form).toBe('먹었어요');
    expect(conjugate('먹다', 'verb', { register: 'banmal', tense: 'past', type: 'interrogative' })?.form).toBe('먹었어');
  });
});

describe('plain 한다체 register (reception/paradigm only)', () => {
  const DECL: CellGolden[] = [
    ['먹다', 'verb', 'plain', 'present', '먹는다'],
    ['가다', 'verb', 'plain', 'present', '간다'],
    ['살다', 'verb', 'plain', 'present', '산다'], // ㄹ-drop before ㄴ
    ['만들다', 'verb', 'plain', 'present', '만든다'],
    ['듣다', 'verb', 'plain', 'present', '듣는다'], // no mutation before consonant
    ['돕다', 'verb', 'plain', 'present', '돕는다'],
    ['모르다', 'verb', 'plain', 'present', '모른다'],
    ['쓰다', 'verb', 'plain', 'present', '쓴다'],
    ['하다', 'verb', 'plain', 'present', '한다'],
    ['좋다', 'adjective', 'plain', 'present', '좋다'], // adjectives never take -는다
    ['크다', 'adjective', 'plain', 'present', '크다'],
    ['그렇다', 'adjective', 'plain', 'present', '그렇다'],
    ['먹다', 'verb', 'plain', 'past', '먹었다'],
    ['가다', 'verb', 'plain', 'past', '갔다'],
    ['먹다', 'verb', 'plain', 'future', '먹을 거다'],
  ];
  for (const [lemma, pos, register, tense, form] of DECL) {
    it(`${lemma} · plain/${tense} → ${form}`, () => {
      expect(conjugate(lemma, pos, { register, tense })?.form).toBe(form);
    });
  }
  it('하다 plain past carries 하였다', () => {
    expect(conjugate('하다', 'verb', { register: 'plain', tense: 'past' })?.variants).toContain('하였다');
  });
  it('plain future carries 것이다', () => {
    expect(conjugate('먹다', 'verb', { register: 'plain', tense: 'future' })?.variants).toContain('먹을 것이다');
  });
  it('-니 interrogatives (variant -냐)', () => {
    const c = conjugate('먹다', 'verb', { register: 'plain', type: 'interrogative' });
    expect(c?.form).toBe('먹니');
    expect(c?.variants).toContain('먹냐');
    expect(conjugate('살다', 'verb', { register: 'plain', type: 'interrogative' })?.form).toBe('사니'); // ㄹ-drop
    expect(conjugate('먹다', 'verb', { register: 'plain', tense: 'past', type: 'interrogative' })?.form).toBe('먹었니');
  });
  it('해라체 imperative -아/어라', () => {
    expect(conjugate('먹다', 'verb', { register: 'plain', type: 'imperative' })?.form).toBe('먹어라');
    expect(conjugate('가다', 'verb', { register: 'plain', type: 'imperative' })?.form).toBe('가라');
    expect(conjugate('듣다', 'verb', { register: 'plain', type: 'imperative' })?.form).toBe('들어라');
    expect(conjugate('하다', 'verb', { register: 'plain', type: 'imperative' })?.form).toBe('해라');
  });
  it('propositive -자 (shared surface with banmal)', () => {
    expect(conjugate('먹다', 'verb', { register: 'plain', type: 'propositive' })?.form).toBe('먹자');
  });
  it('null cells: adjective imperative · honorific overlay · non-present imperative', () => {
    expect(conjugate('좋다', 'adjective', { register: 'plain', type: 'imperative' })).toBeNull();
    expect(conjugate('가다', 'verb', { register: 'plain', honorific: true })).toBeNull();
    expect(conjugate('가다', 'verb', { register: 'haeyo', tense: 'past', type: 'imperative' })).toBeNull();
  });
});

describe('honorific overlay × the new cells', () => {
  it('past interrogative: 가셨습니까', () => {
    expect(conjugate('가다', 'verb', { register: 'hapsyo', tense: 'past', type: 'interrogative', honorific: true })?.form).toBe('가셨습니까');
  });
  it('suppositive: 하시겠습니까 (the service-register offer)', () => {
    expect(conjugate('하다', 'verb', { register: 'hapsyo', tense: 'suppositive', type: 'interrogative', honorific: true })?.form).toBe('하시겠습니까');
    expect(conjugate('먹다', 'verb', { register: 'haeyo', tense: 'suppositive', honorific: true })?.form).toBe('드시겠어요');
  });
  it('future interrogative: 가실 겁니까', () => {
    expect(conjugate('가다', 'verb', { register: 'hapsyo', tense: 'future', type: 'interrogative', honorific: true })?.form).toBe('가실 겁니까');
  });
});

describe('non-finite endings', () => {
  type NfGolden = [lemma: string, pos: Pos, id: NonFiniteId, form: string];
  const G: NfGolden[] = [
    // -고: plain attach, no class mutates
    ['먹다', 'verb', 'go', '먹고'],
    ['살다', 'verb', 'go', '살고'],
    ['듣다', 'verb', 'go', '듣고'],
    ['돕다', 'verb', 'go', '돕고'],
    ['그렇다', 'adjective', 'go', '그렇고'],
    ['하다', 'verb', 'go', '하고'],
    // -기
    ['먹다', 'verb', 'gi', '먹기'],
    ['살다', 'verb', 'gi', '살기'],
    ['쓰다', 'verb', 'gi', '쓰기'],
    ['듣다', 'verb', 'gi', '듣기'],
    // -(으)면
    ['먹다', 'verb', 'myeon', '먹으면'],
    ['가다', 'verb', 'myeon', '가면'],
    ['살다', 'verb', 'myeon', '살면'], // ㄹ kept, no 으
    ['듣다', 'verb', 'myeon', '들으면'],
    ['돕다', 'verb', 'myeon', '도우면'],
    ['짓다', 'verb', 'myeon', '지으면'],
    ['그렇다', 'adjective', 'myeon', '그러면'],
    ['쓰다', 'verb', 'myeon', '쓰면'],
    ['모르다', 'verb', 'myeon', '모르면'],
    ['하다', 'verb', 'myeon', '하면'],
    // -(으)ㅁ
    ['먹다', 'verb', 'eum', '먹음'],
    ['가다', 'verb', 'eum', '감'],
    ['살다', 'verb', 'eum', '삶'], // ㄹ+ㅁ → ㄻ
    ['만들다', 'verb', 'eum', '만듦'],
    ['듣다', 'verb', 'eum', '들음'],
    ['돕다', 'verb', 'eum', '도움'],
    ['짓다', 'verb', 'eum', '지음'],
    ['쓰다', 'verb', 'eum', '씀'],
    ['하다', 'verb', 'eum', '함'],
    ['다르다', 'adjective', 'eum', '다름'],
    // -(으)ㄹ adnominal
    ['먹다', 'verb', 'futureAdnominal', '먹을'],
    ['가다', 'verb', 'futureAdnominal', '갈'],
    ['살다', 'verb', 'futureAdnominal', '살'],
    ['듣다', 'verb', 'futureAdnominal', '들을'],
    ['돕다', 'verb', 'futureAdnominal', '도울'],
    // past base
    ['먹다', 'verb', 'pastBase', '먹었'],
    ['가다', 'verb', 'pastBase', '갔'],
    ['다르다', 'adjective', 'pastBase', '달랐'],
    ['이르다', 'verb', 'pastBase', '이르렀'],
    ['푸다', 'verb', 'pastBase', '펐'],
  ];
  for (const [lemma, pos, id, form] of G) {
    it(`${lemma} · ${id} → ${form}`, () => {
      const n = nonFinite(lemma, pos, id);
      expect(n, `${lemma} ${id} returned null`).not.toBeNull();
      expect(n?.form).toBe(form);
      expect(n?.variants[0]).toBe(form);
    });
  }
  it('하다 past base carries 하였', () => {
    expect(nonFinite('하다', 'verb', 'pastBase')?.variants).toContain('하였');
  });
  it('malformed lemma → null', () => {
    expect(nonFinite('가', 'verb', 'go')).toBeNull();
  });
});

describe('trainer endings (D2a inventory beyond oracle coverage)', () => {
  type NfGolden = [lemma: string, pos: Pos, id: NonFiniteId, form: string];
  const G: NfGolden[] = [
    // -아/어서: fused-base attach
    ['먹다', 'verb', 'seo', '먹어서'],
    ['가다', 'verb', 'seo', '가서'],
    ['살다', 'verb', 'seo', '살아서'],
    ['돕다', 'verb', 'seo', '도와서'],
    ['듣다', 'verb', 'seo', '들어서'],
    ['짓다', 'verb', 'seo', '지어서'],
    ['쓰다', 'verb', 'seo', '써서'],
    ['다르다', 'adjective', 'seo', '달라서'],
    ['그렇다', 'adjective', 'seo', '그래서'],
    ['이르다', 'verb', 'seo', '이르러서'],
    ['푸다', 'verb', 'seo', '퍼서'],
    ['하다', 'verb', 'seo', '해서'],
    // -아/어야
    ['먹다', 'verb', 'ya', '먹어야'],
    ['하다', 'verb', 'ya', '해야'],
    ['가다', 'verb', 'ya', '가야'],
    // -(으)니까: ㄹ drops
    ['먹다', 'verb', 'nikka', '먹으니까'],
    ['가다', 'verb', 'nikka', '가니까'],
    ['살다', 'verb', 'nikka', '사니까'],
    ['듣다', 'verb', 'nikka', '들으니까'],
    ['돕다', 'verb', 'nikka', '도우니까'],
    ['그렇다', 'adjective', 'nikka', '그러니까'],
    ['하다', 'verb', 'nikka', '하니까'],
    // plain-stem connectives
    ['먹다', 'verb', 'jiman', '먹지만'],
    ['살다', 'verb', 'jiman', '살지만'],
    ['듣다', 'verb', 'jiman', '듣지만'],
    ['먹다', 'verb', 'daga', '먹다가'],
    ['먹다', 'verb', 'ge', '먹게'],
    ['예쁘다', 'adjective', 'ge', '예쁘게'],
    ['조용하다', 'adjective', 'ge', '조용하게'],
    ['먹다', 'verb', 'geona', '먹거나'],
    ['먹다', 'verb', 'ji', '먹지'],
    ['살다', 'verb', 'ji', '살지'],
    ['먹다', 'verb', 'deon', '먹던'],
    ['살다', 'verb', 'deon', '살던'],
    // -(으)면서 / -(으)러 / -(으)려고: ㄹ kept
    ['먹다', 'verb', 'myeonseo', '먹으면서'],
    ['가다', 'verb', 'myeonseo', '가면서'],
    ['살다', 'verb', 'myeonseo', '살면서'],
    ['듣다', 'verb', 'myeonseo', '들으면서'],
    ['먹다', 'verb', 'reoPurpose', '먹으러'],
    ['놀다', 'verb', 'reoPurpose', '놀러'],
    ['사다', 'verb', 'reoPurpose', '사러'],
    ['듣다', 'verb', 'reoPurpose', '들으러'],
    ['배우다', 'verb', 'reoPurpose', '배우러'],
    ['먹다', 'verb', 'ryeogo', '먹으려고'],
    ['가다', 'verb', 'ryeogo', '가려고'],
    ['살다', 'verb', 'ryeogo', '살려고'],
    // adnominals
    ['먹다', 'verb', 'adnominalPresent', '먹는'],
    ['가다', 'verb', 'adnominalPresent', '가는'],
    ['살다', 'verb', 'adnominalPresent', '사는'],
    ['만들다', 'verb', 'adnominalPresent', '만드는'],
    ['듣다', 'verb', 'adnominalPresent', '듣는'],
    ['좋다', 'adjective', 'adnominalPresent', '좋은'],
    ['크다', 'adjective', 'adnominalPresent', '큰'],
    ['그렇다', 'adjective', 'adnominalPresent', '그런'],
    ['멀다', 'adjective', 'adnominalPresent', '먼'],
    ['춥다', 'adjective', 'adnominalPresent', '추운'],
    ['다르다', 'adjective', 'adnominalPresent', '다른'],
    ['재미있다', 'adjective', 'adnominalPresent', '재미있는'], // 있-compound exception
    ['맛없다', 'adjective', 'adnominalPresent', '맛없는'],
    ['먹다', 'verb', 'adnominalPast', '먹은'],
    ['가다', 'verb', 'adnominalPast', '간'],
    ['살다', 'verb', 'adnominalPast', '산'],
    ['듣다', 'verb', 'adnominalPast', '들은'],
    ['돕다', 'verb', 'adnominalPast', '도운'],
    ['짓다', 'verb', 'adnominalPast', '지은'],
    ['하다', 'verb', 'adnominalPast', '한'],
    // -는데/-(으)ㄴ데
    ['먹다', 'verb', 'nde', '먹는데'],
    ['살다', 'verb', 'nde', '사는데'],
    ['좋다', 'adjective', 'nde', '좋은데'],
    ['크다', 'adjective', 'nde', '큰데'],
    ['그렇다', 'adjective', 'nde', '그런데'],
    ['멀다', 'adjective', 'nde', '먼데'],
    ['재미있다', 'adjective', 'nde', '재미있는데'],
  ];
  for (const [lemma, pos, id, form] of G) {
    it(`${lemma} · ${id} → ${form}`, () => {
      const n = nonFinite(lemma, pos, id);
      expect(n, `${lemma} ${id} returned null`).not.toBeNull();
      expect(n?.form).toBe(form);
    });
  }
  it('하다 -아/어서 carries 하여서', () => {
    expect(nonFinite('하다', 'verb', 'seo')?.variants).toContain('하여서');
  });
  it('adjective adnominalPast → null (compose with -던 instead)', () => {
    expect(nonFinite('좋다', 'adjective', 'adnominalPast')).toBeNull();
  });
});
