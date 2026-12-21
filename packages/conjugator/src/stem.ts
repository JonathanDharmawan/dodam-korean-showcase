import type { IrregularClass, Pos } from './types.js';
import { decompose, lastSyllable } from './jamo.js';

/**
 * Lemma parsing + irregular classification.
 *
 * Irregularity in Korean is LEXICAL, not phonological — two verbs with identical
 * final consonants can behave differently (돕다 irregular, 입다 regular). The
 * classifier therefore runs on curated lexicons with suffix matching (compounds
 * like 알아듣다 inherit 듣다's class), falling back to the statistically safe
 * default per final consonant. The lexicons cover the NIKL beginner/intermediate
 * band; misclassification of a rare lemma fails loudly in the oracle diff, and
 * additions land here — never as special cases in the engine.
 */

export interface StemInfo {
  lemma: string;
  pos: Pos;
  /** Dictionary stem: lemma minus 다. */
  stem: string;
  irregular: IrregularClass | null;
}

/** ㅂ-irregular VERBS (default for ㅂ-final verbs is regular). */
const IRREGULAR_P_VERBS = ['돕다', '눕다', '줍다', '깁다'];
/**
 * 굽다 is a homograph: roast (irregular, 구워) vs bend (regular, 굽어). The
 * learner-frequent sense is roast — classified irregular; the bend sense needs a
 * sup_no-aware entry when the dataset lands (flagged in PORTS.md).
 */
const IRREGULAR_P_VERBS_HOMOGRAPH = ['굽다'];
/** ㅂ-final ADJECTIVES are irregular by default; these are the regular exceptions. */
const REGULAR_P_ADJECTIVES = ['좁다', '수줍다'];
/** ㅂ-irregulars whose fused vowel is 와 (not 워) — the famous pair. */
const P_TAKES_WA = ['돕다', '곱다'];

/** ㄷ-irregular verbs (default for ㄷ-final is regular: 받다, 닫다, 믿다, 얻다…). */
const IRREGULAR_T_VERBS = ['듣다', '걷다', '묻다', '깨닫다', '싣다', '일컫다'];
/**
 * Homographs: 묻다 ask (irregular, 물어) vs bury (regular, 묻어); 걷다 walk
 * (irregular, 걸어) vs roll up (regular, 걷어). Learner-frequent senses win here
 * (ask, walk); sup_no-aware entries owed at dataset time (PORTS.md).
 */

/** ㅅ-irregular (default for ㅅ-final is regular: 웃다, 씻다, 벗다, 솟다…). */
const IRREGULAR_S = ['짓다', '낫다', '붓다', '잇다', '긋다', '젓다'];

/** 르-final stems that are 으-regular (NOT 르-irregular). */
const REGULAR_REU = ['따르다', '치르다', '들르다'];
/**
 * Homographs: 이르다 reach/early (러-irregular, 이르러) vs tell (르-irregular,
 * 일러); 누르다 press (르-irregular, 눌러) vs be-yellowish (러-irregular, 누르러).
 * The classifier takes the RARER 러 class only for the exact lemmas above when
 * pos=verb fails to disambiguate; the frequent senses (tell→일러, press→눌러)
 * need sup_no at dataset time. D0 keeps 이르다=reach, 누르다=press as defaults:
 * 누르다 is overwhelmingly "press" for learners → classified 르-irregular; 이르다
 * defaults to 러-irregular (reach/early is the graded-band sense). PORTS.md tracks it.
 */
const REO_DEFAULT = ['이르다', '푸르다'];

/** 우-irregular: exactly one word. */
const IRREGULAR_U = ['푸다'];

/** ㅎ-final REGULAR stems (default for ㅎ-final adjectives is irregular). */
const REGULAR_H = ['좋다', '놓다', '넣다', '낳다', '닿다', '빻다', '쌓다', '찧다'];

function endsWithLemma(lemma: string, entries: string[]): boolean {
  // Suffix match so compounds inherit: 알아듣다 → 듣다, 손쉽다 → 쉽다.
  return entries.some((e) => lemma.endsWith(e));
}

export function parseLemma(lemma: string, pos: Pos): StemInfo | null {
  if (lemma.length < 2 || !lemma.endsWith('다')) return null;
  const stem = lemma.slice(0, -1);
  const last = lastSyllable(stem);
  if (!last) return null;

  let irregular: IrregularClass | null = null;

  if (endsWithLemma(lemma, IRREGULAR_U)) {
    irregular = 'u';
  } else if (last.jong === '' && stem.length >= 2 && stem.endsWith('르')) {
    if (endsWithLemma(lemma, REO_DEFAULT)) irregular = 'reo';
    else if (endsWithLemma(lemma, REGULAR_REU)) irregular = 'eu';
    else irregular = 'reu';
  } else if (last.jong === '' && last.jung === 'ㅡ') {
    irregular = 'eu';
  } else if (last.jong === 'ㄹ') {
    irregular = 'l';
  } else if (last.jong === 'ㅂ') {
    if (pos === 'adjective') {
      irregular = endsWithLemma(lemma, REGULAR_P_ADJECTIVES) ? null : 'p';
    } else {
      irregular =
        endsWithLemma(lemma, IRREGULAR_P_VERBS) || endsWithLemma(lemma, IRREGULAR_P_VERBS_HOMOGRAPH)
          ? 'p'
          : null;
    }
  } else if (last.jong === 'ㄷ') {
    irregular = pos === 'verb' && endsWithLemma(lemma, IRREGULAR_T_VERBS) ? 't' : null;
  } else if (last.jong === 'ㅅ') {
    irregular = endsWithLemma(lemma, IRREGULAR_S) ? 's' : null;
  } else if (last.jong === 'ㅎ') {
    if (pos === 'adjective') {
      irregular = endsWithLemma(lemma, REGULAR_H) ? null : 'h';
    } else {
      irregular = null; // ㅎ-final verbs (놓다, 넣다…) are regular.
    }
  }

  return { lemma, pos, stem, irregular };
}

/** ㅂ-irregular fused-vowel exception: 돕다/곱다 → 와. */
export function pTakesWa(lemma: string): boolean {
  return endsWithLemma(lemma, P_TAKES_WA);
}

/**
 * Vowel-harmony brightness. `harmonyIndex` points at the syllable whose vowel
 * decides (the last stem syllable normally; the PRECEDING one after ㅡ-drop/르).
 */
export function isBrightSyllable(syl: string | undefined): boolean {
  if (!syl) return false; // no preceding syllable → dark (쓰다→써)
  const d = decompose(syl);
  if (!d) return false;
  return d.jung === 'ㅏ' || d.jung === 'ㅗ' || d.jung === 'ㅑ' || d.jung === 'ㅛ';
}
