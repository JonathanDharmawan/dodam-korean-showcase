import type { Register } from './types.js';
import { decompose } from './jamo.js';

/**
 * The closed-set sentence-final-ending classifier (Spesifikasi §5-F6).
 *
 * Scope honesty: this grader classifies the register of a VERB-FINAL sentence by
 * its ending. It abstains (`no_match`) on anything it does not positively
 * recognise — it never guesses. Consumers each define their no_match behavior:
 * the 쓰기 register deduction fires ONLY on positive haeyo/hapsyo verdicts; the
 * arrange-pipeline R_REGISTER gate treats no_match as "cannot verify" (reject
 * the sentence from susun, keep it elsewhere); drills grade conjugator-generated
 * forms, which always classify.
 */

export type RegisterVerdict =
  | { kind: 'register'; register: Register; honorificSi: boolean }
  | { kind: 'ambiguous_written' } // bare -다/-ㄴ다/-는다: diary style or banmal — context decides
  | { kind: 'abstain_quoted' } // -다고/-냐고/-라고/-자고 (+contracted 대/래/냬/재): register neutralized in quotation
  | { kind: 'hao_reception' } // -(으)시오/-(으)오: written 하오체 (signage) — reception-only, never a production target
  | { kind: 'no_match' }; // "gaya lain — nggak dinilai"

interface Row {
  suffix: string;
  verdict: RegisterVerdict;
}

const r = (register: Register, honorificSi = false): RegisterVerdict => ({ kind: 'register', register, honorificSi });

/**
 * Longest-match rows. Order inside this list does not matter — matching sorts by
 * suffix length descending, so 더라고요 beats 라고요 beats 고요, and 십시오 beats 시오.
 */
const ROWS: Row[] = [
  // ── quotatives (abstain) — incl. the polite-요 forms
  ...['다고', '냐고', '라고', '자고', '다고요', '냐고요', '라고요', '자고요'].map((s) => ({ suffix: s, verdict: { kind: 'abstain_quoted' } as RegisterVerdict })),
  ...['대', '냬', '재', '대요', '냬요', '재요'].map((s) => ({ suffix: s, verdict: { kind: 'abstain_quoted' } as RegisterVerdict })),
  // 래/래요 is genuinely ambiguous (volitional -(으)ㄹ래요 vs quotative -래요) and is
  // resolved in code by the preceding ㄹ-jong — see classifyRegister.
  // ── honorific past/future composites (must outrank their plain umbrellas)
  { suffix: '셨습니다', verdict: r('hapsyo', true) },
  { suffix: '셨습니까', verdict: r('hapsyo', true) },
  { suffix: '실 거예요', verdict: r('haeyo', true) },
  { suffix: '실 겁니다', verdict: r('hapsyo', true) },
  { suffix: '실 것입니다', verdict: r('hapsyo', true) },
  { suffix: '실 겁니까', verdict: r('hapsyo', true) },
  { suffix: '실 것입니까', verdict: r('hapsyo', true) },
  { suffix: '실 거야', verdict: r('banmal', true) },
  // -(으)시겠- composites (하시겠습니까 — the service-register offer). Best-effort
  // si flag, same stance as the 세요/셔요 rows: a 시-final STEM plus -겠- (마시겠습니다,
  // 모시겠습니다) is indistinguishable from the honorific by ending shape alone —
  // documented, accepted: consumers that need a certain si read it from the
  // requested cell, never from this classifier.
  { suffix: '시겠습니다', verdict: r('hapsyo', true) },
  { suffix: '시겠습니까', verdict: r('hapsyo', true) },
  { suffix: '시겠어요', verdict: r('haeyo', true) },
  { suffix: '시겠어', verdict: r('banmal', true) },
  // ── retrospective -더라 family (NOT quotative; must outrank 라고요 by length)
  { suffix: '더라고요', verdict: r('haeyo') },
  { suffix: '더라고', verdict: r('banmal') },
  { suffix: '더라', verdict: r('banmal') },
  { suffix: '데요', verdict: r('haeyo') }, // -는데요/-ㄴ데요 umbrella (…데요)
  // ── 합쇼체
  { suffix: '습니다', verdict: r('hapsyo') },
  { suffix: '습니까', verdict: r('hapsyo') },
  { suffix: '십니다', verdict: r('hapsyo', true) },
  { suffix: '십니까', verdict: r('hapsyo', true) },
  { suffix: '십시오', verdict: r('hapsyo', true) },
  { suffix: '시다', verdict: r('hapsyo') }, // -(으)ㅂ시다 / 읍시다 (…ㅂ시다 surfaces end in 시다)
  // ── 하오체 (reception-only; 십시오 above outranks 시오)
  { suffix: '시오', verdict: { kind: 'hao_reception' } },
  { suffix: '으오', verdict: { kind: 'hao_reception' } },
  // ── 해요체 (specific rows first; the bare-요 umbrella last)
  { suffix: '세요', verdict: r('haeyo', true) },
  { suffix: '셔요', verdict: r('haeyo', true) },
  { suffix: '셨어요', verdict: r('haeyo', true) },
  { suffix: '어요', verdict: r('haeyo') },
  { suffix: '아요', verdict: r('haeyo') },
  { suffix: '여요', verdict: r('haeyo') },
  { suffix: '예요', verdict: r('haeyo') },
  { suffix: '이에요', verdict: r('haeyo') },
  { suffix: '지요', verdict: r('haeyo') },
  { suffix: '죠', verdict: r('haeyo') },
  { suffix: '네요', verdict: r('haeyo') },
  { suffix: '군요', verdict: r('haeyo') },
  { suffix: '거든요', verdict: r('haeyo') },
  { suffix: '나요', verdict: r('haeyo') },
  { suffix: '가요', verdict: r('haeyo') }, // -(으)ㄴ가요
  { suffix: '걸요', verdict: r('haeyo') }, // -(으)ㄹ걸요
  { suffix: '게요', verdict: r('haeyo') }, // -(으)ㄹ게요
  { suffix: '까요', verdict: r('haeyo') }, // -(으)ㄹ까요
  { suffix: '잖아요', verdict: r('haeyo') },
  { suffix: '해요', verdict: r('haeyo') }, // 하다-fusion (공부해요)
  // ㅎ-irregular fused surfaces — whitelisted so the 래요-quotative check can't
  // swallow them (그래요 is 그렇다, not "says to X"):
  ...['그래요', '이래요', '저래요', '어때요', '노래요', '파래요', '하얘요', '까매요', '동그래요'].map((s) => ({ suffix: s, verdict: r('haeyo') })),
  ...['그래', '이래', '저래', '어때', '노래', '파래', '하얘', '까매', '동그래'].map((s) => ({ suffix: s, verdict: r('banmal') })),
  // ── 반말 (해체 + spoken 해라체)
  { suffix: '셨어', verdict: r('banmal', true) },
  { suffix: '셔', verdict: r('banmal', true) },
  { suffix: '았어', verdict: r('banmal') },
  { suffix: '었어', verdict: r('banmal') },
  { suffix: '였어', verdict: r('banmal') },
  { suffix: '거야', verdict: r('banmal') },
  { suffix: '야', verdict: r('banmal') },
  { suffix: '지', verdict: r('banmal') },
  { suffix: '네', verdict: r('banmal') },
  { suffix: '데', verdict: r('banmal') }, // -는데/-ㄴ데 trailing
  { suffix: '거든', verdict: r('banmal') },
  { suffix: '걸', verdict: r('banmal') }, // bare -(으)ㄹ걸 conjecture (했을걸)
  { suffix: '잖아', verdict: r('banmal') },
  { suffix: '자', verdict: r('banmal') }, // propositive 해라체 = spoken banmal (가자)
  { suffix: '니', verdict: r('banmal') },
  { suffix: '냐', verdict: r('banmal') },
  { suffix: '어라', verdict: r('banmal') },
  { suffix: '아라', verdict: r('banmal') },
  { suffix: '여라', verdict: r('banmal') },
  { suffix: '구나', verdict: r('banmal') },
  { suffix: '군', verdict: r('banmal') },
  { suffix: '마', verdict: r('banmal') }, // 하지 마
  { suffix: '마라', verdict: r('banmal') },
  // ── plain declarative -다/-ㄴ다/-는다 (ambiguous: written style or banmal)
  { suffix: '는다', verdict: { kind: 'ambiguous_written' } },
  { suffix: '다', verdict: { kind: 'ambiguous_written' } },
];

const SORTED: Row[] = dedupBySuffix(ROWS).sort((a, b) => b.suffix.length - a.suffix.length);

function dedupBySuffix(rows: Row[]): Row[] {
  const seen = new Map<string, Row>();
  for (const row of rows) if (!seen.has(row.suffix)) seen.set(row.suffix, row);
  return [...seen.values()];
}

/** 갑니다/갑니까-shape: -니다/-니까 whose preceding syllable carries the ㅂ jong. */
function bnidaShape(text: string): RegisterVerdict | null {
  if (!text.endsWith('니다') && !text.endsWith('니까')) return null;
  const prev = text[text.length - 3];
  const d = prev ? decompose(prev) : null;
  return d && d.jong === 'ㅂ' ? r('hapsyo') : null;
}

function stripTrailing(text: string): string {
  return text.replace(/[\s.?!…〜~„"”'’)\]]+$/gu, '');
}

/** True when the char before the matched suffix implies a fused banmal past/ㅂ-form etc. */
function endsWithFusedBanmalPresent(text: string): RegisterVerdict | null {
  // An open final syllable in an 아/어-fusion shape (가, 먹어, 마셔, 도와, 기다려,
  // 해) is the fused banmal present. On arbitrary text this can false-positive on
  // vowel-final nouns — accepted and documented: every consumer either grades
  // conjugator-generated forms (always real verb forms) or acts only on positive
  // haeyo/hapsyo verdicts, so a stray banmal on a noun is inert.
  const last = text[text.length - 1];
  if (!last) return null;
  const d = decompose(last);
  if (!d || d.jong !== '') return null;
  const banmalVowels = new Set(['ㅏ', 'ㅓ', 'ㅕ', 'ㅘ', 'ㅝ', 'ㅐ', 'ㅔ', 'ㅙ']);
  return banmalVowels.has(d.jung) ? r('banmal') : null;
}

/**
 * Classify the register of a sentence by its final ending. Longest-match over
 * the closed row set; abstains rather than guessing.
 */
export function classifyRegister(sentence: string): RegisterVerdict {
  const text = stripTrailing(sentence.trim());
  if (text.length === 0) return { kind: 'no_match' };

  for (const row of SORTED) {
    if (text.endsWith(row.suffix)) {
      // The bare -다/-는다 rows must not swallow ㅂ니다-shapes (갑니다, 갈 겁니다):
      // the ㅂ rides the PREVIOUS syllable, invisible to suffix matching.
      if (row.verdict.kind === 'ambiguous_written') {
        const bnida = bnidaShape(text);
        if (bnida) return bnida;
      }
      return row.verdict;
    }
  }

  // ㅂ니까 (갑니까) — no row covers it; same shape check.
  {
    const bnida = bnidaShape(text);
    if (bnida) return bnida;
  }

  // -래(요): volitional -(으)ㄹ래요 (the preceding syllable carries the ㄹ) vs the
  // contracted quotative -래요. 갈래요 → haeyo; 가래요 → abstain. Runs AFTER the
  // rows so the ㅎ-fused whitelist (그래요, 노래요) wins first.
  for (const [suffix, reg] of [['래요', 'haeyo'], ['래', 'banmal']] as const) {
    if (text.endsWith(suffix)) {
      const prev = text[text.length - suffix.length - 1];
      const d = prev ? decompose(prev) : null;
      if (d && (d.jong === 'ㄹ' || d.jong === 'ㅀ')) return r(reg);
      return { kind: 'abstain_quoted' };
    }
  }

  // The bare-요 umbrella (spec rule): any remaining 요-final sentence is polite.
  // Quotative-요, 하오체, and honorific-시 forms were all caught above.
  if (text.endsWith('요') && text.length >= 2 && decompose(text[text.length - 2] as string)) {
    return r('haeyo');
  }

  const fused = endsWithFusedBanmalPresent(text);
  if (fused) return fused;

  return { kind: 'no_match' };
}
