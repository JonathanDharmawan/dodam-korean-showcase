import type { DerivationStep, NonFiniteConjugation, NonFiniteId, Pos } from './types.js';
import { lastSyllable, replaceLast, withJong } from './jamo.js';
import { parseLemma } from './stem.js';
import type { StemInfo } from './stem.js';
import { pastBase, presentBase } from './present.js';
import { euStem, futureStem } from './attach.js';

/**
 * Register-less endings: connectives, nominalizers, adnominals, and the bound
 * bases the reverse engine peels against. Oracle coverage: 고/면/음 + both bases
 * are dongsa slots; the rest have none (golden-tested; the 500-form corpus is
 * the D2a gate for the full trainer inventory).
 *
 * Attachment families:
 *   plain stem (no mutation, ㄹ kept): -고 -기 -지만 -다가 -게 -거나 -지 -던
 *   fused 아/어 base:                  -아/어서 -아/어야
 *   (으)-family, ㄹ KEPT:              -(으)면 -(으)면서 -(으)러 -(으)려고 -(으)ㅁ*
 *   (으)-family, ㄹ DROPS (ㄴ/ㅅ-class): -(으)니까 · the (으)ㄴ adnominals
 *   verbal 는 (ㄹ-drop):               는 adnominal · -는데
 *   (* -(으)ㅁ on an ㄹ-stem composes ㄻ instead: 살다 → 삶)
 *
 * Aux constructions (-지 않다, -고 있다, -아/어 보다/주다, -(으)ㄹ 수 있다…) are
 * COMPOSITIONS: the main verb's non-finite form here + conjugate() on the aux —
 * they are deliberately not single endings.
 */

function step(from: string, to: string, ruleId: string, ruleLabel: string, ruleLabelEn: string): DerivationStep {
  return { from, to, ruleId, ruleLabel, ruleLabelEn };
}

function make(id: NonFiniteId, form: string, variants: string[], steps: DerivationStep[]): NonFiniteConjugation {
  return { id, form, variants: [form, ...variants.filter((v) => v !== form)], steps };
}

/** Plain-stem attach: no mutation in any class, ㄹ kept. */
function plainAttach(info: StemInfo, id: NonFiniteId, suffix: string, label: string, labelEn: string): NonFiniteConjugation {
  const form = info.stem + suffix;
  return make(id, form, [], [step(info.stem, form, `attach-${id}`, label, labelEn)]);
}

/** The verbal 는-shape: ㄹ drops (사는), everything else attaches plain (먹는, 듣는). */
function neunStem(info: StemInfo): { text: string; steps: DerivationStep[] } {
  if (info.irregular === 'l') {
    const last = lastSyllable(info.stem);
    if (!last) throw new Error(`neunStem: bad stem ${info.stem}`);
    const text = replaceLast(info.stem, { ...last, jong: '' });
    return { text, steps: [step(info.stem, text, 'l-drop', 'ㄹ hilang sebelum ㄴ', 'ㄹ drops before ㄴ')] };
  }
  return { text: info.stem, steps: [] };
}

/** The (으)ㄴ-shape (ㄴ lands as jong of the prepared stem): 먹은 · 간 · 산 · 들은 · 도운 · 그런 · 먼. */
function eunForm(info: StemInfo): { text: string; steps: DerivationStep[] } {
  const e = euStem(info, true); // ㄴ is an ㄴ/ㅅ-class ending: ㄹ drops (사-, 머-)
  const text = withJong(e.stem, 'ㄴ');
  return { text, steps: [...e.steps, step(e.stem, text, 'attach-n', 'ㄴ menempel di suku terakhir', 'ㄴ attaches to the last syllable')] };
}

/** 있다/없다(-compound) stems take the verbal 는-forms even as adjectives (재미있는). */
function isItda(info: StemInfo): boolean {
  return info.stem.endsWith('있') || info.stem.endsWith('없');
}

function build(info: StemInfo, id: NonFiniteId): NonFiniteConjugation | null {
  switch (id) {
    case 'go':
      return plainAttach(info, id, '고', '-고 menempel langsung ke akar', '-고 attaches straight to the stem');
    case 'gi':
      return plainAttach(info, id, '기', '-기 menempel langsung ke akar', '-기 attaches straight to the stem');
    case 'jiman':
      return plainAttach(info, id, '지만', '-지만 menempel langsung ke akar', '-지만 attaches straight to the stem');
    case 'daga':
      return plainAttach(info, id, '다가', '-다가 menempel langsung ke akar', '-다가 attaches straight to the stem');
    case 'ge':
      return plainAttach(info, id, '게', '-게 menempel langsung ke akar', '-게 attaches straight to the stem');
    case 'geona':
      return plainAttach(info, id, '거나', '-거나 menempel langsung ke akar', '-거나 attaches straight to the stem');
    case 'ji':
      return plainAttach(info, id, '지', '-지 menempel langsung ke akar', '-지 attaches straight to the stem');
    case 'deon':
      return plainAttach(info, id, '던', '-던 menempel langsung ke akar', '-던 attaches straight to the stem');
    case 'seo': {
      const b = presentBase(info);
      return make(id, b.text + '서', b.variantTexts.map((v) => v + '서'),
        [...b.steps, step(b.text, b.text + '서', 'attach-seo', '-서 menempel ke bentuk 아/어', '-서 attaches to the 아/어 form')]);
    }
    case 'ya': {
      const b = presentBase(info);
      return make(id, b.text + '야', b.variantTexts.map((v) => v + '야'),
        [...b.steps, step(b.text, b.text + '야', 'attach-ya', '-야 menempel ke bentuk 아/어', '-야 attaches to the 아/어 form')]);
    }
    case 'nikka': {
      const e = euStem(info, true);
      const form = e.stem + '니까';
      return make(id, form, [], [...e.steps, step(e.stem, form, 'attach-nikka', '-(으)니까 menempel', '-(으)니까 attaches')]);
    }
    case 'myeonseo': {
      const e = euStem(info, false);
      const form = e.stem + '면서';
      return make(id, form, [], [...e.steps, step(e.stem, form, 'attach-myeonseo', '-(으)면서 menempel', '-(으)면서 attaches')]);
    }
    case 'reoPurpose': {
      if (info.pos === 'adjective') return null; // purpose-of-motion is verbal only
      const e = euStem(info, false);
      const form = e.stem + '러';
      return make(id, form, [], [...e.steps, step(e.stem, form, 'attach-reo', '-(으)러 menempel (tujuan pergi/datang)', '-(으)러 attaches (purpose of going/coming)')]);
    }
    case 'ryeogo': {
      if (info.pos === 'adjective') return null; // intention is verbal only
      const e = euStem(info, false);
      const form = e.stem + '려고';
      return make(id, form, [], [...e.steps, step(e.stem, form, 'attach-ryeogo', '-(으)려고 menempel (niat)', '-(으)려고 attaches (intention)')]);
    }
    case 'adnominalPresent': {
      if (info.pos === 'adjective' && !isItda(info)) {
        const n = eunForm(info);
        return make(id, n.text, [], n.steps);
      }
      const n = neunStem(info);
      return make(id, n.text + '는', [],
        [...n.steps, step(n.text, n.text + '는', 'attach-neun', '는 menempel (bentuk penerang kata kerja)', '는 attaches (the verb\'s noun-describing form)')]);
    }
    case 'adnominalPast': {
      if (info.pos === 'adjective') return null; // adjective past attributive is -던/-았던 — compose via 'deon'
      const n = eunForm(info);
      return make(id, n.text, [], n.steps);
    }
    case 'nde': {
      if (info.pos === 'adjective' && !isItda(info)) {
        const n = eunForm(info);
        return make(id, n.text + '데', [], [...n.steps, step(n.text, n.text + '데', 'attach-nde', '-(으)ㄴ데 menempel', '-(으)ㄴ데 attaches')]);
      }
      const n = neunStem(info);
      return make(id, n.text + '는데', [],
        [...n.steps, step(n.text, n.text + '는데', 'attach-neunde', '-는데 menempel', '-는데 attaches')]);
    }
    case 'myeon': {
      const e = euStem(info, false);
      const form = e.stem + '면';
      return make(id, form, [], [...e.steps, step(e.stem, form, 'attach-myeon', '-(으)면 menempel', '-(으)면 attaches')]);
    }
    case 'eum': {
      const last = lastSyllable(info.stem);
      if (!last) throw new Error(`eum: bad stem ${info.stem}`);
      if (info.irregular === 'l') {
        // ㄹ + ㅁ compose the ㄻ double jong: 살다 → 삶, 만들다 → 만듦.
        const form = replaceLast(info.stem, { ...last, jong: 'ㄻ' });
        return make(id, form, [], [step(info.stem, form, 'attach-m-lm', 'ㅁ bergabung dengan ㄹ jadi ㄻ', 'ㅁ joins ㄹ as ㄻ')]);
      }
      const e = euStem(info, false);
      const form = withJong(e.stem, 'ㅁ');
      return make(id, form, [], [...e.steps, step(e.stem, form, 'attach-m', 'ㅁ menempel di suku terakhir', 'ㅁ attaches to the last syllable')]);
    }
    case 'futureAdnominal': {
      const f = futureStem(info);
      return make(id, f.text, [], f.steps);
    }
    case 'pastBase': {
      const p = pastBase(presentBase(info));
      return make(id, p.text, p.variantTexts, p.steps);
    }
  }
}

/**
 * Build one non-finite form. Returns null on a malformed lemma or a
 * pos-invalid ending (adjective adnominalPast); never throws on well-formed
 * hangul. Otherwise both parts of speech take every ending (좋음 · 크기 · 좋으면).
 */
export function nonFinite(lemma: string, pos: Pos, id: NonFiniteId): NonFiniteConjugation | null {
  const info = parseLemma(lemma, pos);
  if (!info) return null;
  try {
    return build(info, id);
  } catch {
    return null;
  }
}
