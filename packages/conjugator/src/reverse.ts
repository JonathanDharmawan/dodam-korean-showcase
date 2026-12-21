import type { CellRegister, NonFiniteId, Pos, SentenceType, Tense } from './types.js';
import { conjugate } from './conjugate.js';
import { nonFinite } from './nonfinite.js';
import { decompose, replaceLast, withJong } from './jamo.js';
import { LEXICAL_HONORIFICS } from './honorific.js';

/**
 * Reverse de-conjugation: eojeol surface → verified lemma analyses.
 *
 * Clean-room generate-and-match: inverse SHAPE rules propose candidate lemmas
 * from every syllable prefix (들→듣다, 도와→돕다, 그래→그렇다, 써→쓰다…), then each
 * candidate is VERIFIED by forward-generating its complete surface set (every
 * cell × honorific + every non-finite ending, variants included) and matching
 * the input exactly. Nothing is returned that the forward engine cannot
 * produce — precision equals the forward engine's correctness.
 *
 * Honest limits (documented, by design):
 *  - Recall is bounded by the irregular LEXICONS in stem.ts: a rare irregular
 *    the classifier doesn't know forward-conjugates regular, so its irregular
 *    surfaces won't reverse. Additions land in stem.ts.
 *  - A 다-final input always yields an identity analysis ("X다" as its own
 *    dictionary form — correct for real adjectives like 좋다, junk for 먹었다);
 *    callers filter analyses against the real dictionary, which kills the junk.
 *  - Genuine ambiguity is returned, never guessed away: 들어요 → 듣다 AND 들다;
 *    드세요 → 들다 AND 먹다(honorific). The kamus ranks by dictionary presence
 *    and frequency, not here.
 */

export interface ReverseCell {
  register: CellRegister;
  tense: Tense;
  type: SentenceType;
  honorific: boolean;
}

export interface ReverseAnalysis {
  lemma: string;
  pos: Pos;
  kind: 'cell' | 'nonFinite';
  cell?: ReverseCell;
  nonFiniteId?: NonFiniteId;
  /** Canonical form of the matched slot (the input may have been a variant). */
  form: string;
}

const REGISTERS: CellRegister[] = ['hapsyo', 'haeyo', 'banmal', 'plain'];
const TENSES: Tense[] = ['present', 'past', 'future', 'suppositive'];
const TYPES: SentenceType[] = ['declarative', 'interrogative', 'imperative', 'propositive'];
const NF_IDS: NonFiniteId[] = [
  'go', 'myeon', 'eum', 'gi', 'futureAdnominal', 'pastBase',
  'seo', 'ya', 'nikka', 'jiman', 'myeonseo', 'daga', 'ge',
  'reoPurpose', 'ryeogo', 'geona', 'ji', 'deon',
  'adnominalPresent', 'adnominalPast', 'nde',
];
const POSES: Pos[] = ['verb', 'adjective'];

/**
 * Full surface → analyses map for one (lemma, pos), memoized LRU with a hard cap.
 *
 * WHY THIS IS A CACHE AT ALL. Building one entry is 128 `conjugate()` calls (4 registers × 4
 * tenses × 4 sentence types × 2 honorific) plus 21 `nonFinite()` calls, and {@link reverse}
 * needs one per CANDIDATE lemma — measured 40–90 entries for a single 3–10 syllable query. The
 * memo is worth ~100× on a repeat (measured: 갔어요 cold 11.9 ms, warm 0.12 ms), so its hit rate
 * is most of what the caller's latency is made of.
 *
 * WHY LRU AND NOT FIFO. This was a plain `Map` evicted from the FRONT, which is insertion order:
 * `Map.set` on an EXISTING key does not move it, so a re-hit never refreshed an entry and the
 * commonest lemmas in the language (가다, 하다, 되다 — re-derived as candidates by almost every
 * query) aged out on exactly the same schedule as the junk stems the inverse rules propose once
 * and never match. Deleting before re-setting on a hit makes the Map's own iteration order a
 * true recency order, so the hot set survives and the junk is what leaves.
 *
 * WHY 512 AND NOT 4096. The old cap counted ENTRIES and never asked how big one is. Measured on
 * this corpus (600 held entries, weighed after gc): one entry holds ~71 surfaces / ~93 analyses
 * and retains **41.3 KB** when 600 entries are weighed after gc. (A steady-state measurement over a
 * realistic query stream puts it nearer 28 KB/entry — the two methodologies bracket the truth, so
 * budget against the LARGER figure and expect to use less.) 4096 entries is therefore up to
 * ~173 MB of permanently-retained heap — and
 * it was reachable from ORDINARY use, not an attack: 200 realistic inflected queries saturated
 * the cap outright. 512 × 41.3 KB ≈ **22 MB**, an amount a service can afford to hold forever,
 * while still being ~6–12 whole queries of working set.
 *
 * Cutting the cap 8× costs nothing BECAUSE of the LRU change — measured over 40,000 lookups from
 * a hot-lemmas-plus-junk stream: FIFO@4096 hit 19.6%, LRU@512 hit 20.0%, FIFO@512 hit 17.1%.
 * The smaller LRU cache is slightly BETTER than the large FIFO one, because under FIFO most of
 * those 4096 slots were junk that would never be asked for twice.
 *
 * The cap is a MEMORY budget. If the entry shape grows, re-measure and re-derive it rather than
 * nudging the number.
 */
const MEMO = new Map<string, Map<string, ReverseAnalysis[]>>();

/** Entries retained. ≤41.3 KB each (measured two ways: 28 KB steady state, 41.3 KB weighed held).
 *  ⇒ ≤22 MB steady state; the observed figure is ~14.5 MB. See {@link MEMO}. */
const MEMO_CAP = 512;

function surfaceMap(lemma: string, pos: Pos): Map<string, ReverseAnalysis[]> {
  const key = `${lemma}|${pos}`;
  const hit = MEMO.get(key);
  if (hit) {
    // Touch: delete + re-set moves the key to the END of the Map's iteration order, which is
    // what makes eviction from the front LRU rather than FIFO.
    MEMO.delete(key);
    MEMO.set(key, hit);
    return hit;
  }

  const map = new Map<string, ReverseAnalysis[]>();
  const add = (surface: string, analysis: ReverseAnalysis) => {
    const list = map.get(surface) ?? [];
    list.push(analysis);
    map.set(surface, list);
  };

  for (const register of REGISTERS) {
    for (const tense of TENSES) {
      for (const type of TYPES) {
        for (const honorific of [false, true]) {
          const c = conjugate(lemma, pos, { register, tense, type, honorific });
          if (!c) continue;
          for (const v of c.variants) {
            add(v, { lemma, pos, kind: 'cell', cell: { register, tense, type, honorific }, form: c.form });
          }
        }
      }
    }
  }
  for (const id of NF_IDS) {
    const n = nonFinite(lemma, pos, id);
    if (!n) continue;
    for (const v of n.variants) {
      add(v, { lemma, pos, kind: 'nonFinite', nonFiniteId: id, form: n.form });
    }
  }

  // Evict from the FRONT — with the touch above, that is the LEAST-RECENTLY-USED entry. `while`
  // rather than `if` so lowering MEMO_CAP takes effect on the next miss instead of leaving an
  // over-full map to drain one entry per insert.
  while (MEMO.size >= MEMO_CAP) {
    const coldest = MEMO.keys().next().value;
    if (coldest === undefined) break;
    MEMO.delete(coldest);
  }
  MEMO.set(key, map);
  return map;
}

/** Open-syllable inverse rules (the last syllable of `p` carries no jong). */
function openRules(p: string): string[] {
  const last = p[p.length - 1];
  if (!last) return [];
  const d = decompose(last);
  if (!d || d.jong !== '') return [];
  const out: string[] = [];
  const body = p.slice(0, -1);

  out.push(withJong(p, 'ㄹ')); // 사 → 살 (dropped-ㄹ restore; 드 → 들)
  out.push(withJong(p, 'ㅅ')); // 지 → 짓 (s-restore)
  out.push(withJong(p, 'ㅎ')); // 그러 → 그렇 (h-restore before (으)/ㄴ)

  if (d.jung === 'ㅕ') out.push(replaceLast(p, { ...d, jung: 'ㅣ' })); // 마셔 → 마시
  if (d.jung === 'ㅘ') {
    out.push(replaceLast(p, { ...d, jung: 'ㅗ' })); // 와 → 오
    out.push(replaceLast(p, { cho: d.cho, jung: 'ㅗ', jong: 'ㅎ' })); // 놔 → 놓 (준말 inverse)
  }
  if (d.jung === 'ㅝ') out.push(replaceLast(p, { ...d, jung: 'ㅜ' })); // 배워 → 배우
  if (d.jung === 'ㅙ') out.push(replaceLast(p, { ...d, jung: 'ㅚ' })); // 돼 → 되
  if (d.jung === 'ㅏ' || d.jung === 'ㅓ') {
    out.push(replaceLast(p, { ...d, jung: 'ㅡ' })); // 써 → 쓰 · 빠 → 쁘 (eu-inverse)
  }
  if (d.jung === 'ㅓ') out.push(replaceLast(p, { ...d, jung: 'ㅜ' })); // 퍼 → 푸 (u-inverse)
  if (d.jung === 'ㅐ') {
    // ㅎ-irregular fusion flattens the stem vowel to ㅐ from both ㅓ and ㅏ:
    out.push(replaceLast(p, { cho: d.cho, jung: 'ㅓ', jong: 'ㅎ' })); // 그래 → 그렇
    out.push(replaceLast(p, { cho: d.cho, jung: 'ㅏ', jong: 'ㅎ' })); // 노래 → 노랗
    if (last === '해') out.push(body + '하'); // 해 → 하 (여-inverse)
  }
  if (d.jung === 'ㅒ') out.push(replaceLast(p, { cho: d.cho, jung: 'ㅑ', jong: 'ㅎ' })); // 하얘 → 하얗
  if (d.jung === 'ㅖ') out.push(replaceLast(p, { cho: d.cho, jung: 'ㅕ', jong: 'ㅎ' })); // 허예 → 허옇

  if (body.length >= 1) {
    // ㅂ-inverse: 도우/도와/추워 → the body syllable regains ㅂ.
    if (last === '우' || d.jung === 'ㅘ' || d.jung === 'ㅝ') {
      const bodyLast = decompose(body[body.length - 1] ?? '');
      if (bodyLast && bodyLast.jong === '') out.push(withJong(body, 'ㅂ')); // 도 → 돕
    }
    // 르-doubling inverse: 달라/불러 → 다르/부르.
    if (d.cho === 'ㄹ' && (d.jung === 'ㅏ' || d.jung === 'ㅓ')) {
      const bodyLast = decompose(body[body.length - 1] ?? '');
      if (bodyLast && bodyLast.jong === 'ㄹ') {
        out.push(replaceLast(body, { ...bodyLast, jong: '' }) + '르');
      }
    }
    // 러-attach inverse: 이르러 → 이르.
    if (last === '러') out.push(body);
  }
  return out;
}

/**
 * Candidate STEMS derivable from one prefix: first strip/swap the final jong
 * where an ending could have deposited it (갔→가, 갑→가/살, 간→가/살, 감→가,
 * 들→듣, 삶→살), then run the open-syllable rules on every open result —
 * fused pasts need both levels (됐→돼→되, 그랬→그래→그렇, 도왔→도와→돕).
 */
function candidateStems(prefix: string): string[] {
  const last = prefix[prefix.length - 1];
  if (!last) return [];
  const d = decompose(last);
  if (!d) return [];

  const firsts = new Set<string>([prefix]); // identity (가→가다, 먹→먹다, 살→살다)
  const strip = replaceLast(prefix, { ...d, jong: '' });
  switch (d.jong) {
    case '':
      break;
    case 'ㄹ':
      firsts.add(replaceLast(prefix, { ...d, jong: 'ㄷ' })); // 들 → 듣 (t-inverse)
      firsts.add(strip); // 갈 → 가 (future-marker strip)
      break;
    case 'ㄴ':
    case 'ㅁ':
      firsts.add(strip); // 간/감 → 가 (adnominal/nominal strip)
      firsts.add(replaceLast(prefix, { ...d, jong: 'ㄹ' })); // 산 → 살
      break;
    case 'ㄻ':
      firsts.add(replaceLast(prefix, { ...d, jong: 'ㄹ' })); // 삶 → 살
      break;
    case 'ㅂ':
      firsts.add(strip); // 갑 → 가 (ㅂ니다/ㅂ시다 strip)
      firsts.add(replaceLast(prefix, { ...d, jong: 'ㄹ' })); // 삽 → 살
      break;
    case 'ㅆ':
      firsts.add(strip); // 갔 → 가 (past-marker strip)
      break;
    default:
      break;
  }

  const out = new Set<string>(firsts);
  for (const f of firsts) {
    for (const c of openRules(f)) out.add(c);
  }
  return [...out];
}

function stripTrailing(text: string): string {
  return text.replace(/[\s.?!…〜~„"”'’)\]]+$/gu, '').replace(/\s+/g, ' ').trim();
}

/**
 * Analyze one eojeol. Returns every verified analysis, deduplicated; empty
 * array when nothing in the engine's inventory produces the surface.
 */
export function reverse(surface: string): ReverseAnalysis[] {
  const text = stripTrailing(surface);
  if (text.length === 0) return [];

  const lemmas = new Set<string>();
  for (let i = 1; i <= text.length; i++) {
    const prefix = text.slice(0, i);
    for (const stem of candidateStems(prefix)) {
      if (stem.length >= 1) lemmas.add(stem + '다');
    }
  }
  // Lexical honorifics reverse through their base lemma (드세요 → 먹다): the
  // shape rules can never bridge 드→먹, so the bases are always candidates.
  for (const base of Object.keys(LEXICAL_HONORIFICS)) lemmas.add(base);

  const out: ReverseAnalysis[] = [];
  const seen = new Set<string>();
  for (const lemma of lemmas) {
    for (const pos of POSES) {
      const matches = surfaceMap(lemma, pos).get(text);
      if (!matches) continue;
      for (const m of matches) {
        const key = m.kind === 'cell'
          ? `${m.lemma}|${m.pos}|c|${m.cell?.register}|${m.cell?.tense}|${m.cell?.type}|${m.cell?.honorific}`
          : `${m.lemma}|${m.pos}|n|${m.nonFiniteId}`;
        if (seen.has(key)) continue;
        seen.add(key);
        out.push(m);
      }
    }
  }
  return out;
}
