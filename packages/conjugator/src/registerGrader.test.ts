import { describe, expect, it } from 'vitest';
import { classifyRegister } from './registerGrader.js';
import { conjugate } from './conjugate.js';
import type { Pos, Register, SentenceType, Tense } from './types.js';

describe('classifyRegister — the closed table', () => {
  const cases: Array<[string, ReturnType<typeof classifyRegister>]> = [
    // 합쇼체
    ['갑니다', { kind: 'register', register: 'hapsyo', honorificSi: false }],
    ['먹습니다', { kind: 'register', register: 'hapsyo', honorificSi: false }],
    ['먹습니까?', { kind: 'register', register: 'hapsyo', honorificSi: false }],
    ['가십시오', { kind: 'register', register: 'hapsyo', honorificSi: true }],
    ['갑시다', { kind: 'register', register: 'hapsyo', honorificSi: false }],
    ['가셨습니다', { kind: 'register', register: 'hapsyo', honorificSi: true }],
    ['하시겠습니까?', { kind: 'register', register: 'hapsyo', honorificSi: true }],
    // best-effort si on -시겠-: a 시-final STEM plus -겠- is shape-identical to the
    // honorific (documented in the row comment) — 마시겠습니다 reads si:true here;
    // consumers needing a certain si read it from the requested cell.
    ['마시겠습니다', { kind: 'register', register: 'hapsyo', honorificSi: true }],
    // 해요체
    ['가요', { kind: 'register', register: 'haeyo', honorificSi: false }],
    ['먹었어요', { kind: 'register', register: 'haeyo', honorificSi: false }],
    ['가세요', { kind: 'register', register: 'haeyo', honorificSi: true }],
    ['좋네요', { kind: 'register', register: 'haeyo', honorificSi: false }],
    ['있거든요', { kind: 'register', register: 'haeyo', honorificSi: false }],
    ['가나요?', { kind: 'register', register: 'haeyo', honorificSi: false }],
    ['갈까요?', { kind: 'register', register: 'haeyo', honorificSi: false }],
    ['할게요', { kind: 'register', register: 'haeyo', honorificSi: false }],
    ['맛있잖아요', { kind: 'register', register: 'haeyo', honorificSi: false }],
    ['가실 거예요', { kind: 'register', register: 'haeyo', honorificSi: true }],
    // retrospective -더라 family (the misrouting trap)
    ['맛있더라고요', { kind: 'register', register: 'haeyo', honorificSi: false }],
    ['맛있더라고', { kind: 'register', register: 'banmal', honorificSi: false }],
    ['맛있더라', { kind: 'register', register: 'banmal', honorificSi: false }],
    // 반말 (해체 + spoken 해라체)
    ['가', { kind: 'register', register: 'banmal', honorificSi: false }],
    ['먹어', { kind: 'register', register: 'banmal', honorificSi: false }],
    ['갔어', { kind: 'register', register: 'banmal', honorificSi: false }],
    ['갈 거야', { kind: 'register', register: 'banmal', honorificSi: false }],
    ['가자', { kind: 'register', register: 'banmal', honorificSi: false }],
    ['와라', { kind: 'register', register: 'banmal', honorificSi: false }],
    ['뭐 하니', { kind: 'register', register: 'banmal', honorificSi: false }],
    ['했냐', { kind: 'register', register: 'banmal', honorificSi: false }],
    ['하지 마', { kind: 'register', register: 'banmal', honorificSi: false }],
    ['기다려', { kind: 'register', register: 'banmal', honorificSi: false }],
    ['가셔', { kind: 'register', register: 'banmal', honorificSi: true }],
    // volitional vs quotative -래(요)
    ['갈래요', { kind: 'register', register: 'haeyo', honorificSi: false }],
    ['갈래', { kind: 'register', register: 'banmal', honorificSi: false }],
    ['가래요', { kind: 'abstain_quoted' }],
    ['가래', { kind: 'abstain_quoted' }],
    // quotative abstains — only when the quotative itself ENDS the sentence;
    // an embedded quote with a polite matrix verb classifies by the matrix verb
    ['간다고 했어요', { kind: 'register', register: 'haeyo', honorificSi: false }],
    ['간다고', { kind: 'abstain_quoted' }],
    ['간다고요', { kind: 'abstain_quoted' }],
    ['가냐고', { kind: 'abstain_quoted' }],
    ['간대요', { kind: 'abstain_quoted' }],
    // 하오체 reception
    ['만지지 마시오', { kind: 'hao_reception' }],
    // plain written style — ambiguous
    ['간다', { kind: 'ambiguous_written' }],
    ['먹는다', { kind: 'ambiguous_written' }],
    ['좋다', { kind: 'ambiguous_written' }],
    // no_match — abstain, never guess
    ['안녕하세요만나서반갑', { kind: 'no_match' }],
    ['hello', { kind: 'no_match' }],
    ['', { kind: 'no_match' }],
  ];

  for (const [input, expected] of cases) {
    it(`${input || '(empty)'} → ${JSON.stringify(expected)}`, () => {
      expect(classifyRegister(input)).toEqual(expected);
    });
  }
});

const LEMMAS: Array<[string, Pos]> = [
  ['가다', 'verb'], ['먹다', 'verb'], ['하다', 'verb'], ['돕다', 'verb'], ['듣다', 'verb'],
  ['짓다', 'verb'], ['모르다', 'verb'], ['살다', 'verb'], ['쓰다', 'verb'], ['마시다', 'verb'],
  ['배우다', 'verb'], ['되다', 'verb'], ['놓다', 'verb'], ['받다', 'verb'], ['웃다', 'verb'],
  ['춥다', 'adjective'], ['그렇다', 'adjective'], ['바쁘다', 'adjective'], ['좋다', 'adjective'],
  ['다르다', 'adjective'], ['이르다', 'verb'], ['푸다', 'verb'],
];
const TENSES: Tense[] = ['present', 'past', 'future', 'suppositive'];
const TYPES: SentenceType[] = ['declarative', 'interrogative', 'imperative', 'propositive'];

describe('fuzz: every spoken-register cell classifies as its requested register', () => {
  const REGISTERS: Register[] = ['hapsyo', 'haeyo', 'banmal'];
  for (const [lemma, pos] of LEMMAS) {
    for (const register of REGISTERS) {
      for (const tense of TENSES) {
        for (const type of TYPES) {
          for (const honorific of [false, true]) {
            const c = conjugate(lemma, pos, { register, tense, type, honorific });
            if (!c) continue;
            it(`${lemma} ${register}/${tense}/${type}${honorific ? '+si' : ''} = ${c.form}`, () => {
              const verdict = classifyRegister(c.form);
              expect(verdict.kind, `${c.form} did not classify`).toBe('register');
              if (verdict.kind === 'register') {
                expect(verdict.register).toBe(register);
                if (honorific) expect(verdict.honorificSi).toBe(true);
              }
            });
          }
        }
      }
    }
  }
});

describe('fuzz: plain 한다체 cells classify per the F6 table', () => {
  // Declaratives are the written-style ambiguity by design; the spoken 해라체
  // surfaces (-니/-냐, -아/어라, -자) are filed under banmal by the grader.
  const EXPECT: Record<SentenceType, 'ambiguous_written' | 'banmal'> = {
    declarative: 'ambiguous_written',
    interrogative: 'banmal',
    imperative: 'banmal',
    propositive: 'banmal',
  };
  for (const [lemma, pos] of LEMMAS) {
    for (const tense of TENSES) {
      for (const type of TYPES) {
        const c = conjugate(lemma, pos, { register: 'plain', tense, type });
        if (!c) continue;
        const expected = EXPECT[type];
        it(`${lemma} plain/${tense}/${type} = ${c.form} → ${expected}`, () => {
          const verdict = classifyRegister(c.form);
          if (expected === 'ambiguous_written') {
            expect(verdict.kind, `${c.form} → ${JSON.stringify(verdict)}`).toBe('ambiguous_written');
          } else {
            expect(verdict.kind, `${c.form} → ${JSON.stringify(verdict)}`).toBe('register');
            if (verdict.kind === 'register') expect(verdict.register).toBe('banmal');
          }
        });
      }
    }
  }
});
