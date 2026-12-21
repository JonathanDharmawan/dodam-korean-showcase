import type { Cell, CellRegister, Conjugation, DerivationStep, Pos, SentenceType, Tense } from './types.js';
import { withJong, lastSyllable, replaceLast } from './jamo.js';
import { parseLemma } from './stem.js';
import type { StemInfo } from './stem.js';
import { pastBase, presentBase } from './present.js';
import { euStem, futureStem, imnida } from './attach.js';
import { honorificStem, siFuse } from './honorific.js';

/**
 * The D2a cell grid: 4 cell-registers × 4 tenses × 4 sentence types
 * (+ the honorific overlay), addressed orthogonally per the drill-suite annex
 * API. Null cells (by design, never errors):
 *   - imperative/propositive outside the present tense
 *   - adjective imperative/propositive
 *   - honorific propositive (-(으)십시다 unnatural; 시죠-forms are later inventory)
 *   - honorific × plain (D2a-later; written honorific narration)
 *
 * Register surfaces at a glance (declaratives, 먹다):
 *   hapsyo : 먹습니다 · 먹었습니다 · 먹을 겁니다 · 먹겠습니다
 *   haeyo  : 먹어요 · 먹었어요 · 먹을 거예요 · 먹겠어요
 *   banmal : 먹어 · 먹었어 · 먹을 거야 · 먹겠어
 *   plain  : 먹는다 · 먹었다 · 먹을 거다 · 먹겠다   (한다체 — reception/paradigm only)
 * Interrogatives: hapsyo -습니까 · plain -니 (variant -냐) · haeyo/banmal by intonation.
 *
 * The copula 이다 and negation aux forms remain out of scope here.
 */

function fused(
  steps: DerivationStep[],
  form: string,
  variants: string[],
  register: CellRegister,
  tense: Tense,
  type: SentenceType,
  honorific: boolean,
): Conjugation {
  const all = [form, ...variants.filter((v) => v !== form)];
  return { form, variants: all, steps, register, tense, type, honorific };
}

function step(from: string, to: string, ruleId: string, ruleLabel: string, ruleLabelEn: string): DerivationStep {
  return { from, to, ruleId, ruleLabel, ruleLabelEn };
}

/** The -겠- stem: plain attach, no 으, ㄹ kept, no class mutates (먹겠 · 살겠 · 듣겠). */
function gessStem(info: StemInfo): { text: string; steps: DerivationStep[] } {
  const text = info.stem + '겠';
  return { text, steps: [step(info.stem, text, 'attach-gess', '-겠- menempel langsung ke akar (niat/dugaan)', '-겠- attaches straight to the stem (intention/guess)')] };
}

/** The 한다체 verb present: ㄴ다 into the open syllable, 는다 after batchim, ㄹ drops (산다). */
function ndaForm(info: StemInfo): { text: string; steps: DerivationStep[] } {
  const { stem, irregular } = info;
  if (stem.endsWith('있') || stem.endsWith('없')) {
    // 있다/없다(-compounds) never take -는다: plain present IS the dictionary
    // form (먹고 있다 · 맛없다), even with pos=verb (the aux/existence uses).
    const text = stem + '다';
    return { text, steps: [step(stem, text, 'itda-plain', '있다/없다: bentuk kamus = bentuk 한다체', '있다/없다: dictionary form = 한다체 form')] };
  }
  const last = lastSyllable(stem);
  if (!last) throw new Error(`ndaForm: bad stem ${stem}`);
  if (irregular === 'l') {
    const text = replaceLast(stem, { ...last, jong: 'ㄴ' }) + '다';
    return { text, steps: [step(stem, text, 'l-drop-n', 'ㄹ hilang, lalu ㄴ다 menempel (bentuk ㄴ다)', 'ㄹ drops, then ㄴ다 attaches (the ㄴ다 form)')] };
  }
  if (last.jong === '') {
    const text = withJong(stem, 'ㄴ') + '다';
    return { text, steps: [step(stem, text, 'attach-nda', 'ㄴ menempel di suku terakhir + 다', 'ㄴ attaches to the last syllable + 다')] };
  }
  const text = stem + '는다';
  return { text, steps: [step(stem, text, 'attach-neunda', '는다 setelah konsonan akhir', '는다 after a final consonant')] };
}

/** The -니 stem: plain attach except ㄹ-drop (먹니 · 가니 · 사니 · 듣니). */
function niStem(info: StemInfo): { text: string; steps: DerivationStep[] } {
  const { stem, irregular } = info;
  if (irregular === 'l') {
    const last = lastSyllable(stem);
    if (!last) throw new Error(`niStem: bad stem ${stem}`);
    const text = replaceLast(stem, { ...last, jong: '' });
    return { text, steps: [step(stem, text, 'l-drop', 'ㄹ hilang sebelum ㄴ', 'ㄹ drops before ㄴ')] };
  }
  return { text: stem, steps: [] };
}

function conjugatePlain(info: StemInfo, register: CellRegister, tense: Tense, type: SentenceType): Conjugation | null {
  const isAdjective = info.pos === 'adjective';
  if (type === 'imperative' || type === 'propositive') {
    if (isAdjective || tense !== 'present') return null;
  }

  const base = presentBase(info);
  const past = () => pastBase(base);

  if (type === 'imperative') {
    switch (register) {
      case 'hapsyo': {
        const e = euStem(info, true);
        return fused(e.steps, e.stem + '십시오', [], register, tense, type, false);
      }
      case 'haeyo': {
        const e = euStem(info, true);
        return fused(e.steps, e.stem + '세요', [base.text + '요'], register, tense, type, false);
      }
      case 'banmal':
        return fused(base.steps, base.text, [base.text + '라'], register, tense, type, false);
      case 'plain':
        // 해라체 canonical: base + 라 (먹어라 · 가라 · 들어라).
        return fused(
          [...base.steps, step(base.text, base.text + '라', 'attach-ra', '-라 menempel ke bentuk 아/어 (perintah 해라체)', '-라 attaches to the 아/어 form (해라체 command)')],
          base.text + '라',
          [],
          register,
          tense,
          type,
          false,
        );
    }
  }

  if (type === 'propositive') {
    switch (register) {
      case 'hapsyo': {
        const e = euStem(info, true);
        // -(으)ㅂ시다: the ㅂ lands as the final consonant of the (open) prepared stem —
        // 가 → 갑시다, 먹으 → 먹읍시다, 사(←살) → 삽시다, 도우 → 도웁시다.
        return fused(e.steps, normalizeBsida(e.stem), [], register, tense, type, false);
      }
      case 'haeyo':
        return fused(base.steps, base.text + '요', base.variantTexts.map((v) => v + '요'), register, tense, type, false);
      case 'banmal':
      case 'plain':
        // -자 attaches to the plain stem; ㄹ is kept (살자), irregulars untouched (듣자, 돕자).
        return fused(
          [step(info.stem, info.stem + '자', 'attach-ja', '-자 menempel langsung ke akar', '-자 attaches straight to the stem')],
          info.stem + '자',
          [],
          register,
          tense,
          type,
          false,
        );
    }
  }

  // declarative / interrogative — the tense-bearing types.
  const interrogative = type === 'interrogative';

  if (register === 'hapsyo') {
    switch (tense) {
      case 'present': {
        const r = imnida(info, interrogative);
        return fused(r.steps, r.text, [], register, tense, type, false);
      }
      case 'past': {
        const p = past();
        const tail = interrogative ? '습니까' : '습니다';
        return fused(p.steps, p.text + tail, p.variantTexts.map((v) => v + tail), register, tense, type, false);
      }
      case 'future': {
        const f = futureStem(info);
        const tail = interrogative ? ' 겁니까' : ' 겁니다';
        const tailFull = interrogative ? ' 것입니까' : ' 것입니다';
        return fused(f.steps, f.text + tail, [f.text + tailFull], register, tense, type, false);
      }
      case 'suppositive': {
        const g = gessStem(info);
        return fused(g.steps, g.text + (interrogative ? '습니까' : '습니다'), [], register, tense, type, false);
      }
    }
  }

  if (register === 'haeyo') {
    switch (tense) {
      case 'present':
        return fused(base.steps, base.text + '요', base.variantTexts.map((v) => v + '요'), register, tense, type, false);
      case 'past': {
        const p = past();
        return fused(p.steps, p.text + '어요', p.variantTexts.map((v) => v + '어요'), register, tense, type, false);
      }
      case 'future': {
        const f = futureStem(info);
        return fused(f.steps, f.text + ' 거예요', [], register, tense, type, false);
      }
      case 'suppositive': {
        const g = gessStem(info);
        return fused(g.steps, g.text + '어요', [], register, tense, type, false);
      }
    }
  }

  if (register === 'banmal') {
    switch (tense) {
      case 'present':
        return fused(base.steps, base.text, base.variantTexts, register, tense, type, false);
      case 'past': {
        const p = past();
        return fused(p.steps, p.text + '어', p.variantTexts.map((v) => v + '어'), register, tense, type, false);
      }
      case 'future': {
        const f = futureStem(info);
        return fused(f.steps, f.text + ' 거야', [], register, tense, type, false);
      }
      case 'suppositive': {
        const g = gessStem(info);
        return fused(g.steps, g.text + '어', [], register, tense, type, false);
      }
    }
  }

  // plain (한다체)
  if (interrogative) {
    // -니 canonical, colloquial -냐 in the accept-set (먹니/먹냐 · 먹었니 · 먹겠니).
    switch (tense) {
      case 'present': {
        const n = niStem(info);
        const variants = [n.text + '냐'];
        if (info.irregular === 'h') {
          // ㅎ-irregular before ㄴ: both retained and dropped forms are standard
          // since the 2015 NIKL revision (그렇니/그러니, 그렇네/그러네).
          const last = lastSyllable(n.text);
          if (last) {
            const dropped = replaceLast(n.text, { ...last, jong: '' });
            variants.push(dropped + '니', dropped + '냐');
          }
        }
        return fused(
          [...n.steps, step(n.text, n.text + '니', 'attach-ni', '-니 menempel (tanya 해라체)', '-니 attaches (해라체 question)')],
          n.text + '니',
          variants,
          register, tense, type, false,
        );
      }
      case 'past': {
        const p = past();
        return fused(p.steps, p.text + '니', [...p.variantTexts.map((v) => v + '니'), p.text + '냐'], register, tense, type, false);
      }
      case 'future': {
        const f = futureStem(info);
        return fused(f.steps, f.text + ' 거니', [], register, tense, type, false);
      }
      case 'suppositive': {
        const g = gessStem(info);
        return fused(g.steps, g.text + '니', [g.text + '냐'], register, tense, type, false);
      }
    }
  }
  switch (tense) {
    case 'present': {
      if (isAdjective) {
        // Adjectives never take -는다: the plain present IS the dictionary form (좋다).
        return fused(
          [step(info.stem, info.stem + '다', 'adj-plain', 'kata sifat: bentuk kamus = bentuk 한다체', 'adjective: dictionary form = 한다체 form')],
          info.stem + '다',
          [],
          register, tense, type, false,
        );
      }
      const n = ndaForm(info);
      return fused(n.steps, n.text, [], register, tense, type, false);
    }
    case 'past': {
      const p = past();
      return fused(p.steps, p.text + '다', p.variantTexts.map((v) => v + '다'), register, tense, type, false);
    }
    case 'future': {
      const f = futureStem(info);
      return fused(f.steps, f.text + ' 거다', [f.text + ' 것이다'], register, tense, type, false);
    }
    case 'suppositive': {
      const g = gessStem(info);
      return fused(g.steps, g.text + '다', [], register, tense, type, false);
    }
  }
}

/** -(으)ㅂ시다 surface: ㅂ lands as the final consonant of the prepared open stem. */
function normalizeBsida(stemForEu: string): string {
  return withJong(stemForEu, 'ㅂ') + '시다';
}

function conjugateHonorific(info: StemInfo, register: CellRegister, tense: Tense, type: SentenceType): Conjugation | null {
  const isAdjective = info.pos === 'adjective';
  if (register === 'plain') return null; // written honorific narration (하신다) — later inventory
  if (type === 'propositive') return null; // -(으)십시다 is unnatural; 시죠-forms are later inventory
  if (type === 'imperative' && (isAdjective || tense !== 'present')) return null;
  if (isAdjective && type === 'imperative') return null;

  const h = honorificStem(info);
  const steps = h.steps;
  const interrogative = type === 'interrogative';

  if (type === 'imperative') {
    if (register === 'hapsyo') return fused(steps, h.stem.slice(0, -1) + '십시오', [], register, tense, type, true);
    if (register === 'haeyo') return fused(steps, siFuse(h.stem, 'se') + '요', [], register, tense, type, true);
    return fused(steps, siFuse(h.stem, 'syeo'), [], register, tense, type, true);
  }

  if (register === 'hapsyo') {
    switch (tense) {
      case 'present':
        return fused(steps, h.stem.slice(0, -1) + (interrogative ? '십니까' : '십니다'), [], register, tense, type, true);
      case 'past':
        return fused(steps, siFuse(h.stem, 'syeoss') + (interrogative ? '습니까' : '습니다'), [], register, tense, type, true);
      case 'future': {
        const tail = interrogative ? ' 겁니까' : ' 겁니다';
        const tailFull = interrogative ? ' 것입니까' : ' 것입니다';
        return fused(steps, h.stem.slice(0, -1) + '실' + tail, [h.stem.slice(0, -1) + '실' + tailFull], register, tense, type, true);
      }
      case 'suppositive':
        // 하시겠습니까 — THE service-register offer form.
        return fused(steps, h.stem + '겠' + (interrogative ? '습니까' : '습니다'), [], register, tense, type, true);
    }
  }
  if (register === 'haeyo') {
    switch (tense) {
      case 'present':
        return fused(steps, siFuse(h.stem, 'se') + '요', [siFuse(h.stem, 'syeo') + '요'], register, tense, type, true);
      case 'past':
        return fused(steps, siFuse(h.stem, 'syeoss') + '어요', [], register, tense, type, true);
      case 'future':
        return fused(steps, h.stem.slice(0, -1) + '실 거예요', [], register, tense, type, true);
      case 'suppositive':
        return fused(steps, h.stem + '겠어요', [], register, tense, type, true);
    }
  }
  // banmal
  switch (tense) {
    case 'present':
      return fused(steps, siFuse(h.stem, 'syeo'), [], register, tense, type, true);
    case 'past':
      return fused(steps, siFuse(h.stem, 'syeoss') + '어', [], register, tense, type, true);
    case 'future':
      return fused(steps, h.stem.slice(0, -1) + '실 거야', [], register, tense, type, true);
    case 'suppositive':
      return fused(steps, h.stem + '겠어', [], register, tense, type, true);
  }
}

/**
 * Conjugate one cell. Returns null when the cell is not conjugable (see the
 * null-cell list in the module docstring). NEVER throws on a well-formed
 * hangul lemma.
 */
export function conjugate(lemma: string, pos: Pos, cell: Cell): Conjugation | null {
  const info = parseLemma(lemma, pos);
  if (!info) return null;
  const tense = cell.tense ?? 'present';
  const type = cell.type ?? 'declarative';
  try {
    return cell.honorific
      ? conjugateHonorific(info, cell.register, tense, type)
      : conjugatePlain(info, cell.register, tense, type);
  } catch {
    return null;
  }
}
