/**
 * @dodam/conjugator — shared types.
 *
 * The Register union is spelled 'hapsyo' | 'haeyo' | 'banmal' everywhere in Dodam
 * (Spesifikasi §4 naming rule; matches the 합쇼체 grader-table terminology).
 * `CellRegister` widens it with 'plain' (한다체 written/plain style) for CELL
 * ADDRESSING only — reception drills, the paradigm map, and reader narration
 * need those cells, but 'plain' is never a register-grader verdict (the grader
 * files -다/-ㄴ다/-는다 as ambiguous_written) and never a production target.
 */

export type Register = 'hapsyo' | 'haeyo' | 'banmal';

export type CellRegister = Register | 'plain';

/** 'suppositive' = the -겠- paradigm (dongsa's "future conditional"). */
export type Tense = 'present' | 'past' | 'future' | 'suppositive';

export type SentenceType = 'declarative' | 'interrogative' | 'imperative' | 'propositive';

/**
 * One finite cell in the register × tense × type space (the drill-suite annex
 * API shape). Imperative/propositive exist only in the present tense;
 * adjectives have no imperative/propositive; 'plain' has no honorific overlay
 * yet (D2a inventory) — conjugate() returns null for all of those.
 */
export interface Cell {
  register: CellRegister;
  /** Defaults to 'present'. */
  tense?: Tense;
  /** Defaults to 'declarative'. */
  type?: SentenceType;
  /** The -(으)시- subject-honorific overlay (incl. lexical 드시다-class swaps). */
  honorific?: boolean;
}

export type Pos = 'verb' | 'adjective';

/**
 * The seven canonical irregular classes plus the two tiny lexical ones (러, 우).
 * `l` (ㄹ-final) and `eu` (ㅡ-final) are regular sound rules in school grammar but
 * need the same machinery, so they are classified here too.
 */
export type IrregularClass =
  | 'p' // ㅂ  돕다→도와, 춥다→추워
  | 't' // ㄷ  듣다→들어
  | 's' // ㅅ  짓다→지어
  | 'reu' // 르  다르다→달라
  | 'l' // ㄹ-final  살다→삽니다/사세요
  | 'eu' // ㅡ-final  쓰다→써, 바쁘다→바빠
  | 'h' // ㅎ  그렇다→그래
  | 'reo' // 러  이르다→이르러 (lexical)
  | 'u'; // 우  푸다→퍼 (lexical)

export interface DerivationStep {
  from: string;
  to: string;
  ruleId: string;
  /** Indonesian, learner-facing — rendered in the "kenapa bentuknya begini?" panel. */
  ruleLabel: string;
  /** The same line for the English interface (the API serves whichever the request asks for). */
  ruleLabelEn: string;
}

export interface Conjugation {
  /** Canonical surface form. */
  form: string;
  /**
   * The FULL accept-set for typed grading: canonical first, then every standard
   * variant (했습니다 + 하였습니다, 돼요 + 되어요, …). Never empty; always contains `form`.
   */
  variants: string[];
  steps: DerivationStep[];
  register: CellRegister;
  tense: Tense;
  type: SentenceType;
  honorific: boolean;
}

/** Register-less, tense-less endings (connectives, nominals, adnominals, bound bases). */
export type NonFiniteId =
  | 'go' // -고           먹고 (plain-stem attach, no mutation in any class)
  | 'myeon' // -(으)면     먹으면 · 살면 · 들으면 · 그러면
  | 'eum' // -(으)ㅁ       먹음 · 감 · 삶 (ㄹ+ㅁ → ㄻ) · 씀
  | 'gi' // -기           먹기 · 살기 · 듣기 (plain-stem attach)
  | 'futureAdnominal' // -(으)ㄹ  먹을 · 갈 · 살 — the stem of -(으)ㄹ 수 있다 / 때 / 까요
  | 'pastBase' // 먹었 — the bound past base (reverse peel target)
  | 'seo' // -아/어서      먹어서 · 가서 · 도와서 · 그래서 (sequence/reason)
  | 'ya' // -아/어야       먹어야 · 해야 — the -아/어야 하다/되다 base
  | 'nikka' // -(으)니까   먹으니까 · 사니까 (ㄹ-drop) · 들으니까 · 그러니까
  | 'jiman' // -지만       먹지만 · 살지만 (plain-stem attach)
  | 'myeonseo' // -(으)면서 먹으면서 · 살면서 (ㄹ kept)
  | 'daga' // -다가        먹다가 (plain-stem attach)
  | 'ge' // -게            먹게 · 예쁘게 (plain-stem attach; adverbial/purposive)
  | 'reoPurpose' // -(으)러 먹으러 · 놀러 (ㄹ kept) — purpose of motion
  | 'ryeogo' // -(으)려고   먹으려고 · 살려고 — intention
  | 'geona' // -거나       먹거나 (plain-stem attach)
  | 'ji' // -지            먹지 — the -지 않다 / -지 마세요 / -지요 base
  | 'deon' // -던          먹던 · 살던 (plain-stem attach; retrospective adnominal)
  | 'adnominalPresent' // verbs 는 (먹는 · 사는, ㄹ-drop; 있/없-stems too) · adjectives (으)ㄴ (좋은 · 큰 · 그런 · 먼)
  | 'adnominalPast' // verbs only, -(으)ㄴ (먹은 · 간 · 산 · 들은 · 도운); null for adjectives
  | 'nde'; // -는데/-(으)ㄴ데 먹는데 · 좋은데 · 그런데 — the background-context form

export interface NonFiniteConjugation {
  id: NonFiniteId;
  form: string;
  /** Accept-set semantics identical to Conjugation.variants. */
  variants: string[];
  steps: DerivationStep[];
}

/**
 * D0 fixture vocabulary adapter: the original 6-slot names, mapped onto the
 * orthogonal cell space. Test fixtures (golden/adversarial) speak Slot; the
 * engine speaks Cell.
 */
export type Slot = 'present' | 'past' | 'future' | 'question' | 'imperative' | 'propositive';

export const SLOT_TO_CELL: Record<Slot, { tense: Tense; type: SentenceType }> = {
  present: { tense: 'present', type: 'declarative' },
  past: { tense: 'past', type: 'declarative' },
  future: { tense: 'future', type: 'declarative' },
  question: { tense: 'present', type: 'interrogative' },
  imperative: { tense: 'present', type: 'imperative' },
  propositive: { tense: 'present', type: 'propositive' },
};
