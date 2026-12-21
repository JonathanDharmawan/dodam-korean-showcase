/**
 * The miss classifier — the difference between a drill that marks and a drill that teaches.
 *
 * Each test here is a learner making a specific, real mistake, and the assertion is that the app
 * can name it. The register cases matter most: those are the errors that cost someone something
 * outside the app, and they are indistinguishable from every other error if all you check is
 * whether the string matched.
 */
import { describe, expect, it } from 'vitest';
import { classifyMiss } from './missClassifier.js';
import type { Cell } from './types.js';

const HAPSYO_PAST: Cell = { register: 'hapsyo', tense: 'past', type: 'declarative' };
const HAEYO_PRESENT: Cell = { register: 'haeyo', tense: 'present', type: 'declarative' };

describe('a correct answer', () => {
  it('accepts the canonical form', () => {
    expect(classifyMiss('갔습니다', '가다', 'verb', HAPSYO_PAST).miss).toBe('correct');
  });

  it('accepts any variant in the accept-set, not just the canonical one', () => {
    // 했습니다 / 하였습니다 are both right; a drill that only knew one would fail real Korean.
    const a = classifyMiss('했습니다', '하다', 'verb', HAPSYO_PAST);
    const b = classifyMiss('하였습니다', '하다', 'verb', HAPSYO_PAST);
    expect([a.miss, b.miss]).toEqual(['correct', 'correct']);
  });

  it('is not fooled by stray whitespace', () => {
    expect(classifyMiss('  갔습니다 ', '가다', 'verb', HAPSYO_PAST).miss).toBe('correct');
  });
});

describe('the register miss — the one with consequences', () => {
  it('names 해요체 said where 합쇼체 was asked', () => {
    const v = classifyMiss('갔어요', '가다', 'verb', HAPSYO_PAST);
    expect(v.miss).toBe('register');
    expect(v.produced?.register).toBe('haeyo');
    expect(v.target).toBe('갔습니다');
  });

  it('names 반말 said where 합쇼체 was asked — the worst case at work', () => {
    const v = classifyMiss('갔어', '가다', 'verb', HAPSYO_PAST);
    expect(v.miss).toBe('register');
    expect(v.produced?.register).toBe('banmal');
  });

  it('names it in the other direction too — over-formality is also a miss', () => {
    const v = classifyMiss('갑니다', '가다', 'verb', HAEYO_PRESENT);
    expect(v.miss).toBe('register');
    expect(v.produced?.register).toBe('hapsyo');
  });

  it('reports register even when the tense is ALSO wrong — register outranks', () => {
    // 가요 is haeyo + present against a hapsyo + past prompt. Both differ; the lesson is register.
    expect(classifyMiss('가요', '가다', 'verb', HAPSYO_PAST).miss).toBe('register');
  });
});

describe('the other axes', () => {
  it('names a tense miss when the register was right', () => {
    const v = classifyMiss('갑니다', '가다', 'verb', HAPSYO_PAST);
    expect(v.miss).toBe('tense');
    expect(v.produced?.tense).toBe('present');
  });

  it('names the honorific axis — the -시- lesson', () => {
    const v = classifyMiss('가십니다', '가다', 'verb', { register: 'hapsyo', tense: 'present' });
    expect(v.miss).toBe('honorific');
    expect(v.produced?.honorific).toBe(true);
  });

  it('names a MISSING -시- when the prompt asked for it', () => {
    const v = classifyMiss('갑니다', '가다', 'verb', { register: 'hapsyo', tense: 'present', honorific: true });
    expect(v.miss).toBe('honorific');
    expect(v.produced?.honorific).toBe(false);
  });
});

describe('a slip of the thumb', () => {
  it('calls a one-jamo miss spelling, not a misunderstanding', () => {
    // 갓습니다 for 갔습니다 — ㅅ where ㅆ belongs. One shifted key.
    expect(classifyMiss('갓습니다', '가다', 'verb', HAPSYO_PAST).miss).toBe('spelling');
  });

  it('counts a dropped batchim as one jamo', () => {
    expect(classifyMiss('가습니다', '가다', 'verb', HAPSYO_PAST).miss).toBe('spelling');
  });

  it('does NOT call a whole different word a spelling slip', () => {
    expect(classifyMiss('먹었습니다', '가다', 'verb', HAPSYO_PAST).miss).toBe('other');
  });
});

describe('honest about what it cannot place', () => {
  it('says other for something that is not a form of this lemma at all', () => {
    const v = classifyMiss('사랑', '가다', 'verb', HAPSYO_PAST);
    expect(v.miss).toBe('other');
    expect(v.produced).toBeNull();
  });

  it('says other for an empty answer rather than pretending it is a near-miss', () => {
    expect(classifyMiss('', '가다', 'verb', HAPSYO_PAST).miss).toBe('other');
  });

  it('always reports the target, so feedback can show it whatever the miss', () => {
    for (const answer of ['갔어요', '갓습니다', '사랑', '']) {
      expect(classifyMiss(answer, '가다', 'verb', HAPSYO_PAST).target).toBe('갔습니다');
    }
  });
});

describe('irregular stems, where a drill would most like to be wrong', () => {
  it('handles ㅂ-irregular', () => {
    expect(classifyMiss('덥습니다', '덥다', 'adjective', { register: 'hapsyo' }).miss).toBe('correct');
    expect(classifyMiss('더워요', '덥다', 'adjective', { register: 'hapsyo' }).miss).toBe('register');
  });

  it('handles ㄷ-irregular', () => {
    expect(classifyMiss('들었어요', '듣다', 'verb', HAEYO_PRESENT).miss).toBe('tense');
  });

  it('handles 르-irregular', () => {
    expect(classifyMiss('불러요', '부르다', 'verb', HAEYO_PRESENT).miss).toBe('correct');
  });
});
