/**
 * Tests for the shared SEARCH-KEY FOLDS: the romanization pair (packages/shared/src/romanFold.ts)
 * and the 초성 skeleton (packages/shared/src/choseongFold.ts).
 *
 * They live here, not beside the source: packages/shared is a zero-runtime-dependency type
 * package with no test runner of its own. Each fold is the single authority both the seed
 * pipeline and the query path use, so a regression here is a silently-missing-rows bug — hence
 * the rule-by-rule coverage below.
 */
import { describe, expect, it } from 'vitest';
import { choseongKey, readingKey, readingLoose } from '@dodam/shared';

describe('readingKey — the strict search key', () => {
  it('passes through an already-clean pipeline rr unchanged', () => {
    // build-search-keys.mjs already lowercases and strips [-\s]; the fold must be a no-op on it.
    expect(readingKey('haknyeon')).toBe('haknyeon');
    expect(readingKey('hanguk')).toBe('hanguk');
  });

  it('lowercases', () => {
    expect(readingKey('Haknyeon')).toBe('haknyeon');
    expect(readingKey('HANGUK')).toBe('hanguk');
  });

  it('strips hyphens, whitespace and apostrophes anywhere in the string', () => {
    expect(readingKey('hak-nyeon')).toBe('haknyeon');
    expect(readingKey('  han guk  ')).toBe('hanguk');
    expect(readingKey("han'gug")).toBe('hangug');
    expect(readingKey('han’gug')).toBe('hangug');
    expect(readingKey('\thak\nnyeon ')).toBe('haknyeon');
  });

  it('applies every rule at once for a hand-typed user reading', () => {
    expect(readingKey("  Hak-Nyeon' ")).toBe('haknyeon');
  });

  it('normalises to NFC before folding', () => {
    // Conjoining jamo U+1112 U+1161 U+11AB compose to the single precomposed syllable 한: two
    // byte-different spellings of the same text must never yield two different keys.
    const decomposed = '한';
    const precomposed = '한';
    expect(decomposed).not.toBe(precomposed);
    expect(readingKey(decomposed)).toBe(precomposed);
  });

  it('is total: empty and separator-only inputs fold to the empty key', () => {
    expect(readingKey('')).toBe('');
    expect(readingKey(' - ')).toBe('');
  });

  it('is idempotent (a key re-folded is the same key)', () => {
    for (const rr of ['hak-nyeon', 'HANGUK', "han'gug", '']) {
      expect(readingKey(readingKey(rr))).toBe(readingKey(rr));
    }
  });
});

describe('readingLoose — the sound-alike key', () => {
  it('matches the annex worked examples', () => {
    expect(readingLoose('haknyeon')).toBe('haknyon');
    expect(readingLoose('hangnyeon')).toBe('hangnyon');
    expect(readingLoose('kkoch')).toBe('koch');
  });

  it('folds the SPELLING and the SURFACE reading of one word independently', () => {
    // 학년 is written haknyeon and pronounced hangnyeon. The loose fold does NOT unify the two
    // (that is what surface_reading_key exists for) — it only makes each reachable from a
    // learner's approximate vowel spelling, so both keys must be stamped and both queried.
    expect(readingLoose('haknyeon')).toBe('haknyon');
    expect(readingLoose('hangnyeon')).toBe('hangnyon');
    expect(readingLoose('haknyon')).toBe('haknyon');
    expect(readingLoose('hangnyon')).toBe('hangnyon');
  });

  it('folds every tensed double to its plain consonant', () => {
    expect(readingLoose('kkok')).toBe('kok');
    expect(readingLoose('ttal')).toBe('tal');
    expect(readingLoose('ppang')).toBe('pang');
    expect(readingLoose('ssal')).toBe('sal');
    expect(readingLoose('jjim')).toBe('jim');
  });

  it('folds sh to s', () => {
    expect(readingLoose('shi')).toBe('si');
    expect(readingLoose('shwipda')).toBe('swipda');
  });

  it('folds eo to o', () => {
    expect(readingLoose('seoul')).toBe('soul');
    expect(readingLoose('jeong')).toBe('jong');
  });

  it('folds eu to u', () => {
    expect(readingLoose('geurim')).toBe('gurim');
    expect(readingLoose('eumak')).toBe('umak');
  });

  it('folds ae to e', () => {
    expect(readingLoose('gae')).toBe('ge');
    expect(readingLoose('baegopeuda')).toBe('begopuda');
  });

  it('folds wo to o', () => {
    expect(readingLoose('wonhada')).toBe('onhada');
    expect(readingLoose('gwonli')).toBe('gonli');
  });

  it('applies the doubles before the vowel rules (order is load-bearing)', () => {
    // 찌개: jj → j must fire before ae → e, and both must fire.
    expect(readingLoose('jjigae')).toBe('jige');
    // 쓰다: ss → s, then eu → u.
    expect(readingLoose('sseuda')).toBe('suda');
  });

  it('applies eo before eu so a rewritten vowel cannot swallow the digraph', () => {
    // 'eo' is consumed first; the 'eu' pass then sees only what that pass left behind.
    expect(readingLoose('geoeul')).toBe('goul');
    expect(readingLoose('meokeul')).toBe('mokul');
  });

  it('runs readingKey first, so a hand-typed reading folds too', () => {
    expect(readingLoose('  Hak-Nyeon ')).toBe('haknyon');
    expect(readingLoose("Kko'ch")).toBe('koch');
  });

  it('is total on empty input', () => {
    expect(readingLoose('')).toBe('');
  });

  it('leaves a string with no foldable sequence alone', () => {
    for (const rr of ['hanguk', 'mul', 'chingu', 'sarang']) {
      expect(readingLoose(rr)).toBe(rr);
    }
  });
});

describe('choseongKey — the 초성 skeleton', () => {
  it('emits one COMPATIBILITY lead per syllable', () => {
    // U+3131–U+314E, not the Jamo block: that is what a Korean IME emits for a standalone
    // consonant, and therefore what a learner's 초성 query is spelled in.
    expect(choseongKey('학교')).toBe('ㅎㄱ');
    expect(choseongKey('한국')).toBe('ㅎㄱ');
    expect(choseongKey('김치')).toBe('ㄱㅊ');
    expect(choseongKey('가')).toBe('ㄱ');
  });

  it('covers all nineteen leads, including the tensed ones', () => {
    // One syllable per lead, in Unicode order — an off-by-one in the index arithmetic shows up
    // here as a neighbouring consonant rather than as a silently-unfindable corner of the corpus.
    expect(choseongKey('가까나다따라마바빠사싸아자짜차카타파하')).toBe('ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ');
  });

  it('spans the whole syllable block, first to last', () => {
    expect(choseongKey('가힣')).toBe('ㄱㅎ');
  });

  it('DROPS every non-syllable character', () => {
    // Spaces are the case that matters for the corpus: build-search-keys.mjs stamped
    // `getChoseong(head).replace(/\s/g, '')`, so a multi-word headword has an unspaced key.
    expect(choseongKey('쇼 호스트')).toBe('ㅅㅎㅅㅌ');
    expect(choseongKey('맏손녀 ')).toBe('ㅁㅅㄴ');
    expect(choseongKey('한국어(韓國語)')).toBe('ㅎㄱㅇ');
    expect(choseongKey('A형')).toBe('ㅎ');
    expect(choseongKey('1월')).toBe('ㅇ');
    // The authoring path's cases — a learner may type any of these into add-card.
    expect(choseongKey('PC방')).toBe('ㅂ');
    expect(choseongKey('비타민C')).toBe('ㅂㅌㅁ');
    expect(choseongKey('OK목장')).toBe('ㅁㅈ');
    expect(choseongKey('안녕 하세요')).toBe('ㅇㄴㅎㅅㅇ');
    // A standalone jamo is dropped too. This is the ONE place the fold parts company with
    // es-hangul's getChoseong (which passes bare jamo through) and it cannot reach a card: every
    // such headword is a bound form (-ㄴ가, ㄹ랑), which the seed band excludes outright.
    expect(choseongKey('ㄴ들')).toBe('ㄷ');
  });

  it('composes decomposed jamo before folding', () => {
    // U+1112 U+1161 U+11AB → 한. Two byte-different spellings of one word must not yield two
    // different keys — the same NFC-first rule readingKey applies.
    expect(choseongKey('한국'.normalize('NFD'))).toBe(choseongKey('한국'));
    expect(choseongKey('한국'.normalize('NFD'))).toBe('ㅎㄱ');
  });

  it('is total: any string in, a string out', () => {
    expect(choseongKey('')).toBe('');
    expect(choseongKey('hakgyo')).toBe('');
    expect(choseongKey('ㅎㄱ')).toBe(''); // an ALREADY-folded key is not re-foldable input
  });
});
