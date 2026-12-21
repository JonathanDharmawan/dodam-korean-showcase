import { describe, expect, it } from 'vitest';
import { compose, decompose, hasBatchim, withJong } from './jamo.js';

describe('jamo arithmetic', () => {
  it('round-trips syllables', () => {
    for (const s of ['가', '먹', '돕', '들', '괜', '뷁', '하', '읽']) {
      const d = decompose(s);
      expect(d).not.toBeNull();
      if (d) expect(compose(d.cho, d.jung, d.jong)).toBe(s);
    }
  });
  it('decomposes 한 correctly', () => {
    expect(decompose('한')).toEqual({ cho: 'ㅎ', jung: 'ㅏ', jong: 'ㄴ' });
  });
  it('withJong sets and clears finals', () => {
    expect(withJong('가', 'ㅆ')).toBe('갔');
    expect(withJong('먹어', 'ㅆ')).toBe('먹었');
    expect(withJong('갔', '')).toBe('가');
  });
  it('hasBatchim', () => {
    expect(hasBatchim('먹')).toBe(true);
    expect(hasBatchim('가')).toBe(false);
  });
  it('rejects non-hangul', () => {
    expect(decompose('a')).toBeNull();
    expect(decompose('ㄱ')).toBeNull();
  });
});
