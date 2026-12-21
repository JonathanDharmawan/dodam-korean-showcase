import { describe, expect, it } from 'vitest';
import { compose } from './compose.js';
import { classifyRegister } from './registerGrader.js';
import type { AuxConstructionId } from './compose.js';
import type { CellRegister, Pos, SentenceType, Tense } from './types.js';

/**
 * Aux-composition goldens: every expected form is standard-textbook Korean.
 * Tense/register/type ride the aux; the main slot is never tensed.
 */

type Golden = [
  lemma: string, pos: Pos, construction: AuxConstructionId,
  register: CellRegister, tense: Tense, type: SentenceType, form: string,
];

const G: Golden[] = [
  // -지 않다 (aux pos follows the main: verbs 않는다, adjectives 않다)
  ['먹다', 'verb', 'jiAnta', 'haeyo', 'present', 'declarative', '먹지 않아요'],
  ['먹다', 'verb', 'jiAnta', 'haeyo', 'past', 'declarative', '먹지 않았어요'],
  ['먹다', 'verb', 'jiAnta', 'plain', 'present', 'declarative', '먹지 않는다'],
  ['좋다', 'adjective', 'jiAnta', 'plain', 'present', 'declarative', '좋지 않다'],
  ['좋다', 'adjective', 'jiAnta', 'hapsyo', 'present', 'declarative', '좋지 않습니다'],
  // -지 못하다
  ['먹다', 'verb', 'jiMothada', 'haeyo', 'present', 'declarative', '먹지 못해요'],
  // -지 말다
  ['하다', 'verb', 'jiMalda', 'haeyo', 'present', 'imperative', '하지 마세요'],
  ['하다', 'verb', 'jiMalda', 'hapsyo', 'present', 'imperative', '하지 마십시오'],
  ['하다', 'verb', 'jiMalda', 'banmal', 'present', 'imperative', '하지 마'],
  ['가다', 'verb', 'jiMalda', 'banmal', 'present', 'propositive', '가지 말자'],
  ['걱정하다', 'verb', 'jiMalda', 'hapsyo', 'present', 'propositive', '걱정하지 맙시다'],
  // -고 있다 (plain = 있다, never *있는다; honorific = lexical 계시다)
  ['가다', 'verb', 'goItda', 'haeyo', 'present', 'declarative', '가고 있어요'],
  ['먹다', 'verb', 'goItda', 'plain', 'present', 'declarative', '먹고 있다'],
  ['일하다', 'verb', 'goItda', 'hapsyo', 'present', 'declarative', '일하고 있습니다'],
  // -고 싶다
  ['먹다', 'verb', 'goSipda', 'haeyo', 'present', 'declarative', '먹고 싶어요'],
  ['가다', 'verb', 'goSipda', 'haeyo', 'past', 'declarative', '가고 싶었어요'],
  // -아/어 보다
  ['하다', 'verb', 'aEoBoda', 'haeyo', 'present', 'imperative', '해 보세요'],
  ['먹다', 'verb', 'aEoBoda', 'haeyo', 'past', 'declarative', '먹어 봤어요'],
  ['듣다', 'verb', 'aEoBoda', 'haeyo', 'present', 'imperative', '들어 보세요'],
  // -아/어 주다/드리다
  ['돕다', 'verb', 'aEoJuda', 'haeyo', 'present', 'imperative', '도와 주세요'],
  ['알리다', 'verb', 'aEoDeurida', 'haeyo', 'present', 'declarative', '알려 드려요'],
  // -아/어야 하다/되다 · -아/어도 되다
  ['가다', 'verb', 'aEoyaHada', 'haeyo', 'present', 'declarative', '가야 해요'],
  ['먹다', 'verb', 'aEoyaDoeda', 'haeyo', 'present', 'declarative', '먹어야 돼요'],
  ['가다', 'verb', 'aEodoDoeda', 'haeyo', 'present', 'declarative', '가도 돼요'],
  ['먹다', 'verb', 'aEoyaDoeda', 'hapsyo', 'present', 'declarative', '먹어야 됩니다'],
  // -(으)면 (안) 되다
  ['먹다', 'verb', 'myeonAnDoeda', 'haeyo', 'present', 'declarative', '먹으면 안 돼요'],
  ['오다', 'verb', 'myeonDoeda', 'haeyo', 'present', 'declarative', '오면 돼요'],
  // -(으)ㄹ 수 있다/없다 · -(으)ㄹ 줄 알다/모르다
  ['듣다', 'verb', 'eulSuItda', 'haeyo', 'present', 'declarative', '들을 수 있어요'],
  ['만들다', 'verb', 'eulSuItda', 'hapsyo', 'present', 'declarative', '만들 수 있습니다'],
  ['먹다', 'verb', 'eulSuEopda', 'haeyo', 'present', 'declarative', '먹을 수 없어요'],
  ['듣다', 'verb', 'eulSuItda', 'plain', 'present', 'declarative', '들을 수 있다'],
  ['하다', 'verb', 'eulJulAlda', 'haeyo', 'present', 'declarative', '할 줄 알아요'],
  ['하다', 'verb', 'eulJulAlda', 'plain', 'present', 'declarative', '할 줄 안다'],
  ['운전하다', 'verb', 'eulJulMoreuda', 'haeyo', 'present', 'declarative', '운전할 줄 몰라요'],
  // -게 되다 · -아/어지다 · -아/어 있다 · -아/어 놓다
  ['가다', 'verb', 'geDoeda', 'haeyo', 'past', 'declarative', '가게 됐어요'],
  ['좋다', 'adjective', 'aEoJida', 'haeyo', 'present', 'declarative', '좋아져요'],
  ['좋다', 'adjective', 'aEoJida', 'haeyo', 'past', 'declarative', '좋아졌어요'],
  ['살다', 'verb', 'aEoItda', 'haeyo', 'present', 'declarative', '살아 있어요'],
  ['만들다', 'verb', 'aEoNota', 'haeyo', 'past', 'declarative', '만들어 놓았어요'],
  // -(으)ㄴ 적이 있다/없다
  ['하다', 'verb', 'eunJeogiItda', 'haeyo', 'present', 'declarative', '한 적이 있어요'],
  ['가다', 'verb', 'eunJeogiEopda', 'haeyo', 'present', 'declarative', '간 적이 없어요'],
  // -도록 하다
  ['하다', 'verb', 'dorokHada', 'haeyo', 'present', 'imperative', '하도록 하세요'],
  ['조심하다', 'verb', 'dorokHada', 'hapsyo', 'present', 'imperative', '조심하도록 하십시오'],
];

describe('aux compositions — goldens', () => {
  for (const [lemma, pos, construction, register, tense, type, form] of G) {
    it(`${lemma} · ${construction} · ${register}/${tense}/${type} → ${form}`, () => {
      const c = compose(lemma, pos, construction, { register, tense, type });
      expect(c, `${lemma} ${construction} returned null`).not.toBeNull();
      expect(c?.form).toBe(form);
    });
  }

  it('honorific rides the aux: 가고 계세요 (lexical 계시다)', () => {
    expect(compose('가다', 'verb', 'goItda', { register: 'haeyo', honorific: true })?.form).toBe('가고 계세요');
  });
  it('suppositive on the aux: 할 수 있겠어요', () => {
    expect(compose('하다', 'verb', 'eulSuItda', { register: 'haeyo', tense: 'suppositive' })?.form).toBe('할 수 있겠어요');
  });
  it('solid spellings join the accept-set (도와주세요)', () => {
    const c = compose('돕다', 'verb', 'aEoJuda', { register: 'haeyo', type: 'imperative' });
    expect(c?.variants).toContain('도와주세요');
  });
  it('하지 마 carries the 말아/마라 variants', () => {
    const c = compose('하다', 'verb', 'jiMalda', { register: 'banmal', type: 'imperative' });
    expect(c?.form).toBe('하지 마');
    expect(c?.variants).toContain('하지 말아');
    expect(c?.variants).toContain('하지 마라');
  });
  it('main-slot variants propagate: 되어 주세요 beside 돼 주세요', () => {
    const c = compose('되다', 'verb', 'aEoJuda', { register: 'haeyo', type: 'imperative' });
    expect(c?.variants).toContain('되어 주세요');
  });

  it('null cells: type/pos violations', () => {
    expect(compose('하다', 'verb', 'jiMalda', { register: 'haeyo' })).toBeNull(); // declarative 말다
    expect(compose('좋다', 'adjective', 'goItda', { register: 'haeyo' })).toBeNull(); // adjective progressive
    expect(compose('먹다', 'verb', 'jiAnta', { register: 'haeyo', type: 'imperative' })).toBeNull(); // use 지 마세요
    expect(compose('가', 'verb', 'goItda', { register: 'haeyo' })).toBeNull(); // malformed lemma
  });
});

describe('aux compositions — the final eojeol classifies to its register', () => {
  const CONSTRUCTIONS: AuxConstructionId[] = [
    'jiAnta', 'goItda', 'goSipda', 'aEoyaDoeda', 'eulSuItda', 'geDoeda', 'aEoJida',
  ];
  const REGISTERS: CellRegister[] = ['hapsyo', 'haeyo', 'banmal', 'plain'];
  for (const construction of CONSTRUCTIONS) {
    for (const register of REGISTERS) {
      for (const tense of ['present', 'past'] as Tense[]) {
        const c = compose('먹다', 'verb', construction, { register, tense });
        if (!c) continue;
        it(`${construction} ${register}/${tense} = ${c.form}`, () => {
          const verdict = classifyRegister(c.form);
          if (register === 'plain') {
            expect(verdict.kind, c.form).toBe('ambiguous_written');
          } else {
            expect(verdict.kind, `${c.form} → ${JSON.stringify(verdict)}`).toBe('register');
            if (verdict.kind === 'register') expect(verdict.register).toBe(register);
          }
        });
      }
    }
  }
});
