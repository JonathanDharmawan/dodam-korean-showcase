/**
 * The dictation diff — the F7 fixture suite.
 *
 * Three classes have to stay separate, and the spec names all three: spelling, spacing, and the
 * bare-jamo case. The reason is the same each time — a learner should be told the mistake they
 * actually made. Joining two words is one spacing error, not four spelling ones; a dropped
 * syllable is a dropped syllable, not two wrong ones and a gap.
 */
import { describe, expect, it } from 'vitest';
import { gradeDictation, substitutionCost } from './dikteDiff.js';

const kinds = (expected: string, typed: string): string[] =>
  gradeDictation(expected, typed).syllables.map((s) => s.kind);

describe('substitutionCost — the numbers that pick an alignment, not a score', () => {
  it('is free for an identical syllable', () => {
    expect(substitutionCost('학', '학')).toBe(0);
  });

  it('is cheapest for a jongseong-only difference — the commonest real mishearing', () => {
    // 밥 / 밤: same 초성, same 중성. Someone heard the word, missed the final consonant.
    expect(substitutionCost('밥', '밤')).toBe(0.3);
  });

  it('prices any other single-jamo difference above that', () => {
    expect(substitutionCost('학', '박')).toBe(0.5); // 초성
    expect(substitutionCost('학', '헉')).toBe(0.5); // 중성
  });

  it('prices a wholly different syllable at full cost', () => {
    expect(substitutionCost('학', '녀')).toBe(1);
  });

  it('keeps a half-typed syllable near the syllable it was becoming', () => {
    // A dangling ㅅ is an interrupted composition, not a different word.
    expect(substitutionCost('사', 'ㅅ')).toBe(0.5);
    expect(substitutionCost('사', 'ㅁ')).toBe(1);
  });
});

describe('a perfect answer', () => {
  it('matches every syllable and reports nothing else', () => {
    const r = gradeDictation('학교에 갑니다', '학교에 갑니다');
    expect(r.perfect).toBe(true);
    expect(r.correctCount).toBe(r.totalExpected);
    expect(r.spacing).toEqual({ missing: 0, extra: 0 });
  });

  it('is not upset by decomposed input — NFC first', () => {
    // The same word, jamo-composed vs precomposed. A learner's keyboard should never decide this.
    const r = gradeDictation('학교', '학교'.normalize('NFD'));
    expect(r.perfect).toBe(true);
  });
});

describe('spelling', () => {
  it('marks one wrong syllable and leaves the rest alone', () => {
    const r = gradeDictation('학교', '학표');
    expect(kinds('학교', '학표')).toEqual(['match', 'wrong']);
    expect(r.correctCount).toBe(1);
    expect(r.totalExpected).toBe(2);
  });

  it('hands back the jamo of both sides so the miss can be SHOWN, not scored', () => {
    const wrong = gradeDictation('밤', '밥').syllables[0]!;
    expect(wrong.kind).toBe('wrong');
    expect(wrong.jamo).toEqual({ expected: ['ㅂ', 'ㅏ', 'ㅁ'], typed: ['ㅂ', 'ㅏ', 'ㅂ'] });
  });

  it('reports a dropped syllable as ONE missing, not as a cascade', () => {
    // The whole reason alignment costs exist: without them this becomes wrong/wrong/gap.
    expect(kinds('한국어', '한어')).toEqual(['match', 'missing', 'match']);
  });

  it('reports an inserted syllable as ONE extra', () => {
    expect(kinds('한어', '한국어')).toEqual(['match', 'extra', 'match']);
  });
});

describe('spacing is its OWN class', () => {
  it('counts a joined-up sentence as spacing, never as spelling', () => {
    // Every syllable is right. Calling this four spelling errors would be a lie about the skill.
    const r = gradeDictation('학교에 갑니다', '학교에갑니다');
    expect(r.correctCount).toBe(r.totalExpected);
    expect(r.syllables.every((s) => s.kind === 'match')).toBe(true);
    expect(r.spacing).toEqual({ missing: 1, extra: 0 });
    expect(r.perfect).toBe(false);
  });

  it('counts an invented space as extra, and still spells everything right', () => {
    const r = gradeDictation('학교에', '학 교에');
    expect(r.correctCount).toBe(3);
    expect(r.spacing).toEqual({ missing: 0, extra: 1 });
  });

  it('re-projects spaces through the alignment, so one dropped syllable does not break them all', () => {
    // 한국 사람 typed without the 국. The space is still in the right PLACE relative to the words
    // that survived; a positional comparison would report it as both missing and extra.
    const r = gradeDictation('한국 사람', '한 사람');
    expect(r.spacing).toEqual({ missing: 0, extra: 0 });
    expect(r.syllables.map((s) => s.kind)).toEqual(['match', 'missing', 'match', 'match']);
  });

  it('ignores leading and doubled spaces — they say nothing about word boundaries', () => {
    expect(gradeDictation('학교', '  학교').spacing).toEqual({ missing: 0, extra: 0 });
    expect(gradeDictation('학교 에', '학교  에').spacing).toEqual({ missing: 0, extra: 0 });
  });

  it('never double-counts: a wrong syllable AND a wrong space are one of each', () => {
    const r = gradeDictation('학교에 갑니다', '학표에갑니다');
    expect(r.syllables.filter((s) => s.kind === 'wrong')).toHaveLength(1);
    expect(r.spacing).toEqual({ missing: 1, extra: 0 });
  });
});

describe('the answers a real learner actually gives', () => {
  it('handles an empty answer without pretending it aligned to anything', () => {
    const r = gradeDictation('학교', '');
    expect(r.correctCount).toBe(0);
    expect(r.totalExpected).toBe(2);
    expect(r.syllables.every((s) => s.kind === 'missing')).toBe(true);
    expect(r.perfect).toBe(false);
  });

  it('handles an answer to a sentence that was never given', () => {
    const r = gradeDictation('', '학교');
    expect(r.totalExpected).toBe(0);
    expect(r.syllables.every((s) => s.kind === 'extra')).toBe(true);
  });

  it('keeps a dangling jamo attached to the syllable it was becoming', () => {
    // Interrupted mid-composition: ㅅ where 사 belongs. One wrong syllable, not a gap plus an extra.
    expect(kinds('사람', 'ㅅ람')).toEqual(['wrong', 'match']);
  });

  it('is not perfect when the learner typed MORE than the sentence', () => {
    expect(gradeDictation('학교', '학교요').perfect).toBe(false);
  });
});
