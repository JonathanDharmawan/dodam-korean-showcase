import type { DerivationStep } from './types.js';
import { lastSyllable, replaceLast, withJong } from './jamo.js';
import type { StemInfo } from './stem.js';

/**
 * Attachment machinery for consonant-shaped ending families:
 *  - (으)-endings: -(으)세요, -(으)십시오, -(으)ㅂ시다, -(으)시-, -(으)ㄹ
 *  - the ㅂ니다/습니다 pair
 *  - plain-stem endings (-자, -지…)
 *
 * Per-class behavior (the load-bearing table):
 *   vowel-final     → no 으                      가세요 · 갈
 *   ㄹ-final         → no 으; ㄹ DROPS before ㄴ/ㅂ/ㅅ(시) endings (사세요, 삽니다,
 *                      삽시다, 사십시오, 사시-) and IS the future marker (살 거예요)
 *   ㄷ-irregular     → ㄷ→ㄹ + 으                 들으세요 · 들을
 *   ㅂ-irregular     → ㅂ→우, no 으               도우세요 · 도울
 *   ㅅ-irregular     → ㅅ drops + 으              지으세요 · 지을
 *   ㅎ-irregular     → ㅎ drops, no 으            그러세요? → 그러- · 그럴
 *   regular batchim → + 으                       먹으세요 · 먹을
 */

export interface AttachResult {
  /** The stem as modified for this ending family (WITHOUT the ending itself). */
  stem: string;
  /** '으' inserted? (already included in `stem` when true) */
  euInserted: boolean;
  steps: DerivationStep[];
}

function step(from: string, to: string, ruleId: string, ruleLabel: string, ruleLabelEn: string): DerivationStep {
  return { from, to, ruleId, ruleLabel, ruleLabelEn };
}

/** Prepare a stem for a -(으)X ending. `dropsL` = the ending starts with ㄴ/ㅂ/ㅅ-class sound (세요/십시오/ㅂ시다/시). */
export function euStem(info: StemInfo, dropsL: boolean): AttachResult {
  const { stem, irregular } = info;
  const steps: DerivationStep[] = [];
  const last = lastSyllable(stem);
  if (!last) throw new Error(`euStem: bad stem ${stem}`);

  if (irregular === 't') {
    const dStem = replaceLast(stem, { ...last, jong: 'ㄹ' });
    steps.push(step(stem, dStem, 'irr-t', 'ㄷ tidak beraturan: ㄷ jadi ㄹ sebelum vokal', 'ㄷ-irregular: ㄷ becomes ㄹ before a vowel'));
    return { stem: dStem + '으', euInserted: true, steps };
  }
  if (irregular === 'p') {
    const uStem = replaceLast(stem, { ...last, jong: '' }) + '우';
    steps.push(step(stem, uStem, 'irr-p', 'ㅂ tidak beraturan: ㅂ jadi 우', 'ㅂ-irregular: ㅂ becomes 우'));
    return { stem: uStem, euInserted: false, steps };
  }
  if (irregular === 's') {
    const sStem = replaceLast(stem, { ...last, jong: '' });
    steps.push(step(stem, sStem, 'irr-s', 'ㅅ tidak beraturan: ㅅ hilang', 'ㅅ-irregular: ㅅ drops'));
    return { stem: sStem + '으', euInserted: true, steps };
  }
  if (irregular === 'h') {
    // 그렇- → 그러-: only the ㅎ drops; the vowel stays. No 으 is inserted.
    const dropped = replaceLast(stem, { ...last, jong: '' });
    steps.push(step(stem, dropped, 'irr-h-eu', 'ㅎ tidak beraturan: ㅎ hilang sebelum -(으)', 'ㅎ-irregular: ㅎ drops before -(으)'));
    return { stem: dropped, euInserted: false, steps };
  }
  if (irregular === 'l') {
    if (dropsL) {
      const dropped = replaceLast(stem, { ...last, jong: '' });
      steps.push(step(stem, dropped, 'l-drop', 'ㄹ hilang sebelum ㄴ/ㅂ/ㅅ', 'ㄹ drops before ㄴ/ㅂ/ㅅ'));
      return { stem: dropped, euInserted: false, steps };
    }
    return { stem, euInserted: false, steps };
  }
  if (last.jong === '') {
    return { stem, euInserted: false, steps };
  }
  return { stem: stem + '으', euInserted: true, steps };
}

/** -(스)ㅂ니다 family: returns the full surface up to and including 니다/니까. */
export function imnida(info: StemInfo, interrogative: boolean): { text: string; steps: DerivationStep[] } {
  const { stem, irregular } = info;
  const steps: DerivationStep[] = [];
  const tail = interrogative ? '니까' : '니다';
  const last = lastSyllable(stem);
  if (!last) throw new Error(`imnida: bad stem ${stem}`);

  if (irregular === 'l') {
    const dropped = replaceLast(stem, { ...last, jong: 'ㅂ' });
    steps.push(step(stem, dropped + tail, 'l-drop-b', 'ㄹ hilang, lalu ㅂ menempel (bentuk ㅂ니다)', 'ㄹ drops, then ㅂ attaches (the ㅂ니다 form)'));
    return { text: dropped + tail, steps };
  }
  if (last.jong === '') {
    const withB = withJong(stem, 'ㅂ');
    steps.push(step(stem, withB + tail, 'attach-mnida', 'ㅂ menempel di suku terakhir + ' + tail, 'ㅂ attaches to the last syllable + ' + tail));
    return { text: withB + tail, steps };
  }
  steps.push(step(stem, stem + '습' + tail, 'attach-seumnida', '습 + ' + tail + ' setelah konsonan akhir', '습 + ' + tail + ' after a final consonant'));
  return { text: stem + '습' + tail, steps };
}

/** Future stem: -(으)ㄹ attached (갈, 들을, 살, 도울, 그럴, 먹을). */
export function futureStem(info: StemInfo): { text: string; steps: DerivationStep[] } {
  const { stem, irregular } = info;
  if (irregular === 'l') {
    // ㄹ-final: the stem's own ㄹ serves as the future marker.
    return { text: stem, steps: [step(stem, stem, 'l-as-future', 'ㄹ akhir kata langsung jadi penanda -(으)ㄹ', 'a word-final ㄹ already serves as the -(으)ㄹ marker')] };
  }
  const base = euStem(info, false);
  const last = lastSyllable(base.stem);
  if (!last) throw new Error(`futureStem: bad stem ${base.stem}`);
  if (last.jong !== '') {
    // 으 was inserted → 으 carries the ㄹ (들으 → 들을? No: 들으 ends open; this branch is unreachable for eu-inserted stems.)
    throw new Error(`futureStem: unexpected closed syllable in ${base.stem}`);
  }
  const text = withJong(base.stem, 'ㄹ');
  return { text, steps: [...base.steps, step(base.stem, text, 'attach-l', '-(으)ㄹ menempel', '-(으)ㄹ attaches')] };
}
