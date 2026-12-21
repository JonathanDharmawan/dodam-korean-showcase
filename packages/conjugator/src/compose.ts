import type { CellRegister, DerivationStep, Pos, SentenceType, Tense } from './types.js';
import { conjugate } from './conjugate.js';
import { nonFinite } from './nonfinite.js';
import { parseLemma } from './stem.js';
import { presentBase } from './present.js';

/**
 * Aux constructions (보조 용언 + bound-noun frames): the grammar trainer's
 * multi-eojeol patterns, built by COMPOSING the engine's primitives — the main
 * verb's non-finite form + a full conjugation of the auxiliary. Tense, register,
 * sentence type, and the -(으)시- overlay ride the AUX (먹지 않았어요 · 먹고
 * 계세요); the main slot is never tensed (가지 않았어요, never *갔지 않아요).
 *
 * Answer-key discipline: `variants` carries every standard spelling — the main
 * form's 본말/준말 variants × the aux cell's variants, plus the solid spelling
 * of single-space 보조용언 (도와주세요 beside 도와 주세요, both standard).
 */

export type AuxConstructionId =
  | 'jiAnta' // -지 않다        먹지 않아요 · 좋지 않다 (aux pos follows the main)
  | 'jiMothada' // -지 못하다    먹지 못해요
  | 'jiMalda' // -지 말다       하지 마세요 · 하지 마 (imperative/propositive only)
  | 'goItda' // -고 있다        먹고 있어요 · 먹고 계세요 (honorific → lexical 계시다)
  | 'goSipda' // -고 싶다       먹고 싶어요
  | 'aEoBoda' // -아/어 보다    해 보세요 · 먹어 봤어요
  | 'aEoJuda' // -아/어 주다    도와 주세요 (variant 도와주세요)
  | 'aEoDeurida' // -아/어 드리다 알려 드려요
  | 'aEoyaHada' // -아/어야 하다  가야 해요
  | 'aEoyaDoeda' // -아/어야 되다  가야 돼요
  | 'aEodoDoeda' // -아/어도 되다  가도 돼요
  | 'myeonDoeda' // -(으)면 되다   오시면 돼요-class frames
  | 'myeonAnDoeda' // -(으)면 안 되다 먹으면 안 돼요
  | 'eulSuItda' // -(으)ㄹ 수 있다  들을 수 있어요
  | 'eulSuEopda' // -(으)ㄹ 수 없다
  | 'eulJulAlda' // -(으)ㄹ 줄 알다  할 줄 알아요
  | 'eulJulMoreuda' // -(으)ㄹ 줄 모르다
  | 'geDoeda' // -게 되다        가게 됐어요
  | 'aEoJida' // -아/어지다      좋아져요 (FUSED — one word)
  | 'aEoItda' // -아/어 있다     살아 있어요 (resultative)
  | 'aEoNota' // -아/어 놓다     만들어 놓았어요
  | 'eunJeogiItda' // -(으)ㄴ 적이 있다  간 적이 있어요
  | 'eunJeogiEopda' // -(으)ㄴ 적이 없다
  | 'dorokHada'; // -도록 하다    하도록 하세요

export interface ComposedConjugation {
  construction: AuxConstructionId;
  form: string;
  variants: string[];
  steps: DerivationStep[];
  register: CellRegister;
  tense: Tense;
  type: SentenceType;
  honorific: boolean;
}

export interface ComposeCell {
  register: CellRegister;
  tense?: Tense;
  type?: SentenceType;
  /** -(으)시- on the AUX (the final predicate carries the honorific). */
  honorific?: boolean;
}

type MainShape =
  | 'ji' | 'go' | 'ya' | 'myeon' | 'ge'
  | 'futureAdnominal' | 'adnominalPast'
  | 'base' // the fused 아/어 base
  | 'dorok'; // plain stem + 도록

interface AuxDef {
  main: MainShape;
  /** Literal bridge between main form and aux, spacing included. */
  bridge: string;
  aux: { lemma: string; pos: Pos };
  /** The aux's pos mirrors the main's (지 않다: 좋지 않다 stays adjectival). */
  auxPosFollowsMain?: boolean;
  types: SentenceType[];
  mainPos?: Pos;
  /** Concatenate without a boundary (아/어지다 is one word). */
  fused?: boolean;
}

const DI = ['declarative', 'interrogative'] as const;

const DEFS: Record<AuxConstructionId, AuxDef> = {
  jiAnta: { main: 'ji', bridge: ' ', aux: { lemma: '않다', pos: 'verb' }, auxPosFollowsMain: true, types: [...DI] },
  jiMothada: { main: 'ji', bridge: ' ', aux: { lemma: '못하다', pos: 'verb' }, types: [...DI], mainPos: 'verb' },
  jiMalda: { main: 'ji', bridge: ' ', aux: { lemma: '말다', pos: 'verb' }, types: ['imperative', 'propositive'], mainPos: 'verb' },
  goItda: { main: 'go', bridge: ' ', aux: { lemma: '있다', pos: 'verb' }, types: [...DI], mainPos: 'verb' },
  goSipda: { main: 'go', bridge: ' ', aux: { lemma: '싶다', pos: 'adjective' }, types: [...DI], mainPos: 'verb' },
  aEoBoda: { main: 'base', bridge: ' ', aux: { lemma: '보다', pos: 'verb' }, types: [...DI, 'imperative'], mainPos: 'verb' },
  aEoJuda: { main: 'base', bridge: ' ', aux: { lemma: '주다', pos: 'verb' }, types: [...DI, 'imperative'], mainPos: 'verb' },
  aEoDeurida: { main: 'base', bridge: ' ', aux: { lemma: '드리다', pos: 'verb' }, types: [...DI, 'imperative'], mainPos: 'verb' },
  aEoyaHada: { main: 'ya', bridge: ' ', aux: { lemma: '하다', pos: 'verb' }, types: [...DI] },
  aEoyaDoeda: { main: 'ya', bridge: ' ', aux: { lemma: '되다', pos: 'verb' }, types: [...DI] },
  aEodoDoeda: { main: 'base', bridge: '도 ', aux: { lemma: '되다', pos: 'verb' }, types: [...DI] },
  myeonDoeda: { main: 'myeon', bridge: ' ', aux: { lemma: '되다', pos: 'verb' }, types: [...DI] },
  myeonAnDoeda: { main: 'myeon', bridge: ' 안 ', aux: { lemma: '되다', pos: 'verb' }, types: [...DI] },
  eulSuItda: { main: 'futureAdnominal', bridge: ' 수 ', aux: { lemma: '있다', pos: 'verb' }, types: [...DI] },
  eulSuEopda: { main: 'futureAdnominal', bridge: ' 수 ', aux: { lemma: '없다', pos: 'verb' }, types: [...DI] },
  eulJulAlda: { main: 'futureAdnominal', bridge: ' 줄 ', aux: { lemma: '알다', pos: 'verb' }, types: [...DI], mainPos: 'verb' },
  eulJulMoreuda: { main: 'futureAdnominal', bridge: ' 줄 ', aux: { lemma: '모르다', pos: 'verb' }, types: [...DI], mainPos: 'verb' },
  geDoeda: { main: 'ge', bridge: ' ', aux: { lemma: '되다', pos: 'verb' }, types: [...DI] },
  aEoJida: { main: 'base', bridge: '', aux: { lemma: '지다', pos: 'verb' }, types: [...DI], fused: true },
  aEoItda: { main: 'base', bridge: ' ', aux: { lemma: '있다', pos: 'verb' }, types: [...DI], mainPos: 'verb' },
  aEoNota: { main: 'base', bridge: ' ', aux: { lemma: '놓다', pos: 'verb' }, types: [...DI, 'imperative'], mainPos: 'verb' },
  eunJeogiItda: { main: 'adnominalPast', bridge: ' 적이 ', aux: { lemma: '있다', pos: 'verb' }, types: [...DI], mainPos: 'verb' },
  eunJeogiEopda: { main: 'adnominalPast', bridge: ' 적이 ', aux: { lemma: '없다', pos: 'verb' }, types: [...DI], mainPos: 'verb' },
  dorokHada: { main: 'dorok', bridge: ' ', aux: { lemma: '하다', pos: 'verb' }, types: [...DI, 'imperative', 'propositive'] },
};

function mainForms(lemma: string, pos: Pos, shape: MainShape): { forms: string[]; steps: DerivationStep[] } | null {
  if (shape === 'base') {
    const info = parseLemma(lemma, pos);
    if (!info) return null;
    const b = presentBase(info);
    return { forms: [b.text, ...b.variantTexts], steps: b.steps };
  }
  if (shape === 'dorok') {
    const info = parseLemma(lemma, pos);
    if (!info) return null;
    const form = info.stem + '도록';
    return { forms: [form], steps: [{ from: info.stem, to: form, ruleId: 'attach-dorok', ruleLabel: '-도록 menempel langsung ke akar', ruleLabelEn: '-도록 attaches straight to the stem' }] };
  }
  const n = nonFinite(lemma, pos, shape);
  return n ? { forms: n.variants, steps: n.steps } : null;
}

/**
 * Build one aux-construction cell. Null (never a throw) on: a pos-restricted
 * main, a sentence type the construction rejects, or an aux cell the engine
 * refuses. Suppositive on the aux is allowed (할 수 있겠어요).
 */
export function compose(
  lemma: string,
  pos: Pos,
  construction: AuxConstructionId,
  cell: ComposeCell,
): ComposedConjugation | null {
  const def = DEFS[construction];
  const tense = cell.tense ?? 'present';
  const type = cell.type ?? 'declarative';
  if (def.mainPos && def.mainPos !== pos) return null;
  if (!def.types.includes(type)) return null;

  const main = mainForms(lemma, pos, def.main);
  if (!main) return null;

  const auxPos = def.auxPosFollowsMain ? pos : def.aux.pos;
  const aux = conjugate(def.aux.lemma, auxPos, { register: cell.register, tense, type, honorific: cell.honorific });
  if (!aux) return null;

  let auxForms = aux.variants;
  // 2015 NIKL: 하지 마 and 하지 말아 are both standard; 마 is the everyday casual.
  if (construction === 'jiMalda' && cell.register === 'banmal' && type === 'imperative' && !cell.honorific) {
    auxForms = ['마', ...aux.variants.filter((v) => v !== '마'), '마라'];
  }

  const variants: string[] = [];
  for (const m of main.forms) {
    for (const a of auxForms) {
      const spaced = m + def.bridge + a;
      variants.push(spaced);
      // Single-space 보조용언 may be written solid (도와주세요) — both standard.
      if (def.bridge === ' ') variants.push(m + a);
    }
  }
  const canonical = variants[0];
  if (!canonical) return null;

  const steps: DerivationStep[] = [
    ...main.steps,
    {
      from: main.forms[0] ?? '',
      to: canonical,
      ruleId: `compose-${construction}`,
      ruleLabel: `pola ${construction}: bentuk utama + ${def.aux.lemma} yang dikonjugasi (waktu/register menempel di ${def.aux.lemma})`,
      ruleLabelEn: `pattern ${construction}: main form + ${def.aux.lemma} conjugated (tense/register go on ${def.aux.lemma})`,
    },
    ...aux.steps,
  ];

  return {
    construction,
    form: canonical,
    variants: [...new Set(variants)],
    steps,
    register: cell.register,
    tense,
    type,
    honorific: cell.honorific ?? false,
  };
}
