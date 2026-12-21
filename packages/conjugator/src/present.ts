import type { DerivationStep } from './types.js';
import { decompose, lastSyllable, replaceLast, withJong } from './jamo.js';
import { isBrightSyllable, pTakesWa, type StemInfo } from './stem.js';

/**
 * The fused 아/어 base — the workhorse of the whole engine. Every register's
 * present derives from it (banmal = the base itself, haeyo = base + 요), the
 * past is the base with ㅆ appended to its (always-open) final syllable, and
 * the 해라체 imperative is base + 라.
 */

export interface Derived {
  text: string;
  steps: DerivationStep[];
  /** Standard orthographic variants of the SAME cell (uncontracted spellings). */
  variantTexts: string[];
}

const CONTRACTIONS: Record<string, { jung: string; ruleId: string; label: string; labelEn: string; optional?: boolean }> = {
  'ㅏ+아': { jung: 'ㅏ', ruleId: 'contract-aa', label: 'ㅏ + 아 melebur jadi ㅏ', labelEn: 'ㅏ + 아 merge into ㅏ' },
  'ㅓ+어': { jung: 'ㅓ', ruleId: 'contract-eo', label: 'ㅓ + 어 melebur jadi ㅓ', labelEn: 'ㅓ + 어 merge into ㅓ' },
  'ㅕ+어': { jung: 'ㅕ', ruleId: 'contract-yeo', label: 'ㅕ + 어 melebur jadi ㅕ', labelEn: 'ㅕ + 어 merge into ㅕ' },
  // ㅗ/ㅜ/ㅣ contractions are 준말 (맞춤법 35항) — the uncontracted 본말 (보아, 바꾸어,
  // 마시어) stays standard and joins the accept-set, EXCEPT for the 오-stem
  // (오다 → 와 only), handled at the call site.
  'ㅗ+아': { jung: 'ㅘ', ruleId: 'contract-wa', label: 'ㅗ + 아 melebur jadi ㅘ', labelEn: 'ㅗ + 아 merge into ㅘ', optional: true },
  'ㅜ+어': { jung: 'ㅝ', ruleId: 'contract-wo', label: 'ㅜ + 어 melebur jadi ㅝ', labelEn: 'ㅜ + 어 merge into ㅝ', optional: true },
  'ㅣ+어': { jung: 'ㅕ', ruleId: 'contract-yeo-i', label: 'ㅣ + 어 melebur jadi ㅕ', labelEn: 'ㅣ + 어 merge into ㅕ', optional: true },
  'ㅐ+어': { jung: 'ㅐ', ruleId: 'contract-ae', label: 'ㅐ + 어 melebur jadi ㅐ', labelEn: 'ㅐ + 어 merge into ㅐ', optional: true },
  'ㅔ+어': { jung: 'ㅔ', ruleId: 'contract-e', label: 'ㅔ + 어 melebur jadi ㅔ', labelEn: 'ㅔ + 어 merge into ㅔ', optional: true },
  'ㅚ+어': { jung: 'ㅙ', ruleId: 'contract-oe', label: 'ㅚ + 어 melebur jadi ㅙ', labelEn: 'ㅚ + 어 merge into ㅙ', optional: true },
};

function step(from: string, to: string, ruleId: string, ruleLabel: string, ruleLabelEn: string): DerivationStep {
  return { from, to, ruleId, ruleLabel, ruleLabelEn };
}

/** Build the fused 아/어 base for a stem. */
export function presentBase(info: StemInfo): Derived {
  const { stem, lemma, irregular } = info;
  const steps: DerivationStep[] = [];
  const variantTexts: string[] = [];

  // 하다 → 해 (variant 하여): the 여-irregular.
  if (stem.endsWith('하')) {
    const contracted = stem.slice(0, -1) + '해';
    const uncontracted = stem + '여';
    steps.push(step(stem + ' + -여', contracted, 'ha-yeo', '하 + 여 melebur jadi 해 (kata 하다)', '하 + 여 merge into 해 (하다 words)'));
    variantTexts.push(uncontracted);
    return { text: contracted, steps, variantTexts };
  }

  // 러-irregular: 이르다 → 이르러 (attach 러, no contraction).
  if (irregular === 'reo') {
    const text = stem + '러';
    steps.push(step(stem + ' + -어', text, 'irr-reo', '러 tidak beraturan: tambah 러, bukan 어', '러-irregular: add 러, not 어'));
    return { text, steps, variantTexts };
  }

  // 우-irregular: 푸다 → 퍼.
  if (irregular === 'u') {
    const last = lastSyllable(stem);
    if (!last) throw new Error(`presentBase: bad stem ${stem}`);
    const text = replaceLast(stem, { ...last, jung: 'ㅓ' });
    steps.push(step(stem + ' + -어', text, 'irr-u', '우 tidak beraturan: ㅜ hilang sebelum 어', '우-irregular: ㅜ drops before 어'));
    return { text, steps, variantTexts };
  }

  // 르-irregular: 다르다 → 달라, 부르다 → 불러.
  if (irregular === 'reu') {
    const body = stem.slice(0, -1); // drop 르
    const prev = body[body.length - 1];
    if (!prev) throw new Error(`presentBase: 르-stem too short ${stem}`);
    const bright = isBrightSyllable(prev);
    const prevSyl = decompose(prev);
    if (!prevSyl) throw new Error(`presentBase: bad syllable ${prev}`);
    const doubled = replaceLast(body, { ...prevSyl, jong: 'ㄹ' });
    const text = doubled + (bright ? '라' : '러');
    steps.push(
      step(stem, doubled + (bright ? ' + -아' : ' + -어'), 'irr-reu', '르 tidak beraturan: ㅡ hilang, ㄹ jadi dobel', '르-irregular: ㅡ drops, ㄹ doubles'),
      step(doubled + (bright ? ' + -아' : ' + -어'), text, bright ? 'harmony-a' : 'harmony-eo', bright ? 'vokal terang → 아' : 'vokal gelap → 어', bright ? 'bright vowel → 아' : 'dark vowel → 어'),
    );
    return { text, steps, variantTexts };
  }

  const last = lastSyllable(stem);
  if (!last) throw new Error(`presentBase: bad stem ${stem}`);

  // ㅎ-irregular adjectives: 그렇 → 그래, 하얗 → 하얘.
  if (irregular === 'h') {
    const jung = last.jung === 'ㅑ' ? 'ㅒ' : 'ㅐ';
    const text = replaceLast(stem, { cho: last.cho, jung, jong: '' });
    steps.push(step(stem + ' + -어', text, 'irr-h', 'ㅎ tidak beraturan: ㅎ hilang, vokalnya jadi ' + jung, 'ㅎ-irregular: ㅎ drops, the vowel becomes ' + jung));
    return { text, steps, variantTexts };
  }

  // ㅂ-irregular: ㅂ → 우, then fuse (돕/곱 → 와; everything else → 워).
  if (irregular === 'p') {
    const wa = pTakesWa(lemma);
    const openLast = replaceLast(stem, { ...last, jong: '' }); // 돕 → 도
    const uStem = openLast + '우'; // 도우
    const fusedFinal = wa ? '와' : '워';
    const text = openLast + fusedFinal; // 도와 / 추워
    steps.push(
      step(stem, uStem, 'irr-p', 'ㅂ tidak beraturan: ㅂ jadi 우 sebelum vokal', 'ㅂ-irregular: ㅂ becomes 우 before a vowel'),
      step(uStem + (wa ? ' + -아' : ' + -어'), text, wa ? 'contract-wa' : 'contract-wo', wa ? '우(←오) + 아 melebur jadi 와' : '우 + 어 melebur jadi 워', wa ? '우(←오) + 아 merge into 와' : '우 + 어 merge into 워'),
    );
    return { text, steps, variantTexts };
  }

  // ㄷ-irregular: 듣 → 들, then attach as a regular batchim stem.
  if (irregular === 't') {
    const dStem = replaceLast(stem, { ...last, jong: 'ㄹ' });
    const bright = isBrightSyllable(dStem[dStem.length - 1]);
    const text = dStem + (bright ? '아' : '어');
    steps.push(
      step(stem, dStem, 'irr-t', 'ㄷ tidak beraturan: ㄷ jadi ㄹ sebelum vokal', 'ㄷ-irregular: ㄷ becomes ㄹ before a vowel'),
      step(dStem + (bright ? ' + -아' : ' + -어'), text, bright ? 'harmony-a' : 'harmony-eo', bright ? 'vokal terang → 아' : 'vokal gelap → 어', bright ? 'bright vowel → 아' : 'dark vowel → 어'),
    );
    return { text, steps, variantTexts };
  }

  // ㅅ-irregular: 짓 → 지 + 어 — ㅅ drops and BLOCKS contraction (지어, never 져).
  if (irregular === 's') {
    const sStem = replaceLast(stem, { ...last, jong: '' });
    const bright = isBrightSyllable(sStem[sStem.length - 1]);
    const text = sStem + (bright ? '아' : '어');
    steps.push(
      step(stem, sStem, 'irr-s', 'ㅅ tidak beraturan: ㅅ hilang sebelum vokal', 'ㅅ-irregular: ㅅ drops before a vowel'),
      step(sStem + (bright ? ' + -아' : ' + -어'), text, 'no-contract-s', 'setelah ㅅ hilang, vokal TIDAK melebur (지어, bukan 져)', 'after ㅅ drops, the vowels do NOT merge (지어, not 져)'),
    );
    return { text, steps, variantTexts };
  }

  // ㅡ-drop: 쓰 → 써, 바쁘 → 바빠 (harmony from the PRECEDING syllable).
  if (irregular === 'eu') {
    const prev = stem.length >= 2 ? stem[stem.length - 2] : undefined;
    const bright = isBrightSyllable(prev);
    const text = replaceLast(stem, { cho: last.cho, jung: bright ? 'ㅏ' : 'ㅓ', jong: '' });
    steps.push(step(stem + (bright ? ' + -아' : ' + -어'), text, 'eu-drop', 'ㅡ hilang sebelum ' + (bright ? '아' : '어'), 'ㅡ drops before ' + (bright ? '아' : '어')));
    return { text, steps, variantTexts };
  }

  // Batchim stem (incl. ㄹ-final, regular ㅂ/ㄷ/ㅅ/ㅎ): plain attach with harmony.
  if (last.jong !== '') {
    const bright = isBrightSyllable(stem[stem.length - 1]);
    const text = stem + (bright ? '아' : '어');
    steps.push(step(stem + (bright ? ' + -아' : ' + -어'), text, bright ? 'harmony-a' : 'harmony-eo', bright ? 'vokal terang → 아' : 'vokal gelap → 어', bright ? 'bright vowel → 아' : 'dark vowel → 어'));
    // 놓다-family 준말 (맞춤법 35항 붙임1): 놓아 → 놔 — a standard contraction
    // unique to the 놓-stem; joins the accept-set (놨어요 must grade correct).
    if (stem.endsWith('놓')) variantTexts.push(stem.slice(0, -1) + '놔');
    return { text, steps, variantTexts };
  }

  // Open-syllable stem: contraction table.
  const bright = isBrightSyllable(stem[stem.length - 1]);
  const vowel = bright ? '아' : '어';
  const key = `${last.jung}+${vowel}`;
  const rule = CONTRACTIONS[key];
  if (rule) {
    const text = replaceLast(stem, { cho: last.cho, jung: rule.jung, jong: '' });
    steps.push(step(stem + ` + -${vowel}`, text, rule.ruleId, rule.label, rule.labelEn));
    // The uncontracted 본말 stays standard (보아/바꾸어/마시어/보내어/되어) — except
    // the 오-stem, whose contraction is obligatory (오다 → 와, never 오아).
    if (rule.optional && stem[stem.length - 1] !== '오') variantTexts.push(stem + vowel);
    return { text, steps, variantTexts };
  }

  // No contraction applies (쉬다 → 쉬어, 뛰다 → 뛰어, ㅢ…).
  const text = stem + vowel;
  steps.push(step(stem + ` + -${vowel}`, text, 'attach-plain', `tambah ${vowel} (tanpa peleburan)`, `add ${vowel} (no merging)`));
  return { text, steps, variantTexts };
}

/** Past base: the fused base with ㅆ appended to its final (always open) syllable. */
export function pastBase(base: Derived): Derived {
  const text = withJong(base.text, 'ㅆ');
  const variantTexts = base.variantTexts.map((v) => withJong(v, 'ㅆ'));
  return {
    text,
    variantTexts,
    steps: [...base.steps, step(base.text + ' + -ㅆ-', text, 'past-ss', 'penanda lampau ㅆ menempel di suku terakhir', 'the past marker ㅆ attaches to the last syllable')],
  };
}
