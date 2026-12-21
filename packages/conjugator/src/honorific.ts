import type { DerivationStep } from './types.js';
import { lastSyllable, replaceLast, withJong } from './jamo.js';
import { euStem } from './attach.js';
import type { StemInfo } from './stem.js';
import { parseLemma } from './stem.js';

/**
 * Subject honorific -(으)시- plus the lexical-honorific table.
 *
 * The two-axes rule (Spesifikasi F6): -(으)시- honors the SUBJECT and is
 * independent of the addressee register — register rewrites must preserve it.
 */

/** Lexical subject-honorific replacements (the ~10 the textbooks teach). */
export const LEXICAL_HONORIFICS: Record<string, string> = {
  먹다: '드시다',
  마시다: '드시다',
  자다: '주무시다',
  있다: '계시다', // exist-as-person sense; 있다 possession stays morphological
  말하다: '말씀하시다',
  아프다: '편찮으시다',
  죽다: '돌아가시다',
};

export interface HonorificStem {
  /** Stem ending in the 시 syllable (가시, 들으시, 드시…). */
  stem: string;
  steps: DerivationStep[];
  lexical: boolean;
}

export function honorificStem(info: StemInfo): HonorificStem {
  const lexical = LEXICAL_HONORIFICS[info.lemma];
  if (lexical) {
    const lexInfo = parseLemma(lexical, info.pos);
    if (!lexInfo) throw new Error(`honorificStem: bad lexical entry ${lexical}`);
    return {
      stem: lexInfo.stem,
      lexical: true,
      steps: [
        {
          from: info.lemma,
          to: lexical,
          ruleId: 'honorific-lexical',
          ruleLabel: `kata hormatnya sendiri: ${info.lemma} → ${lexical}`,
          ruleLabelEn: `its own honorific word: ${info.lemma} → ${lexical}`,
        },
      ],
    };
  }
  const base = euStem(info, true); // 시 counts as an ㅅ-class ending: ㄹ drops (사시-)
  const stem = base.stem + '시';
  return {
    stem,
    lexical: false,
    steps: [
      ...base.steps,
      { from: base.stem, to: stem, ruleId: 'honorific-si', ruleLabel: '-(으)시- menghormati subjek (sumbu terpisah dari register)', ruleLabelEn: '-(으)시- honors the subject (a separate axis from register)' },
    ],
  };
}

/** 시 → 셔 (banmal present), 시 → 셨 (past), 시 → 세 (the standard 세요 shape). */
export function siFuse(hStem: string, shape: 'syeo' | 'syeoss' | 'se'): string {
  const last = lastSyllable(hStem);
  if (!last || last.cho !== 'ㅅ' || last.jung !== 'ㅣ' || last.jong !== '') {
    throw new Error(`siFuse: stem does not end in 시: ${hStem}`);
  }
  if (shape === 'se') return replaceLast(hStem, { cho: 'ㅅ', jung: 'ㅔ', jong: '' });
  const syeo = replaceLast(hStem, { cho: 'ㅅ', jung: 'ㅕ', jong: '' });
  return shape === 'syeo' ? syeo : withJong(syeo, 'ㅆ');
}
