/**
 * The 받아쓰기 diff grader (§F7) — what the learner got wrong, syllable by syllable.
 *
 * Dictation is graded on TWO independent axes, and conflating them is the mistake this module
 * exists to avoid. Spelling is "did you hear the right syllable"; spacing is "do you know where
 * Korean words end", which is a genuinely separate skill and one of the hardest parts of writing
 * Korean. A learner who wrote every syllable correctly but joined two words has made one spacing
 * error, not four spelling ones — so the alignment runs with spaces REMOVED, and spacing is
 * re-projected onto that alignment afterwards as its own class.
 *
 * ALIGNMENT. Needleman–Wunsch over the syllable sequence, with substitution costs derived from
 * jamo decomposition: identical 0, jongseong-only 0.3, any other single-jamo difference 0.5,
 * otherwise 1; gap 0.7. Those numbers exist ONLY to choose the best alignment — they are not
 * partial credit and never become a score. Per-syllable verdicts stay binary, exactly as the spec
 * requires: the jamo-level detail on a wrong pair IS the partial credit, shown rather than summed.
 *
 * Why costs at all, if the verdict is binary: without them the aligner would happily pair 학 with
 * 년 and report two wrong syllables plus two gaps, when what actually happened was one dropped
 * syllable. The learner's mistake and the report of it should be the same shape.
 */
import { decompose, isHangulSyllable } from './jamo.js';

/** One position in the aligned sequence. `missing` = expected but not typed; `extra` = the reverse. */
export interface SyllableVerdict {
  kind: 'match' | 'wrong' | 'missing' | 'extra';
  expected: string | null;
  typed: string | null;
  /** Jamo of both sides on a `wrong` pair — the detail a DiffText renders. */
  jamo: { expected: string[]; typed: string[] } | null;
}

export interface SpacingVerdict {
  /** Spaces the sentence has and the learner did not type. */
  missing: number;
  /** Spaces the learner typed where the sentence has none. */
  extra: number;
}

export interface DikteResult {
  syllables: SyllableVerdict[];
  spacing: SpacingVerdict;
  /** Syllables matched exactly. */
  correctCount: number;
  /** Syllables in the target. The denominator for any score a caller wants to build. */
  totalExpected: number;
  /** Every syllable right AND every space right. */
  perfect: boolean;
}

const GAP = 0.7;

/** Jamo of a syllable, or the bare character itself when it is not one. */
function jamoOf(ch: string): string[] {
  const syl = isHangulSyllable(ch) ? decompose(ch) : null;
  if (syl === null) return [ch];
  return syl.jong === '' ? [syl.cho, syl.jung] : [syl.cho, syl.jung, syl.jong];
}

/**
 * Cost of pairing two characters.
 *
 * The bare-jamo case (a dangling ㅅ where a syllable belongs, which happens when a learner is
 * interrupted mid-composition) is priced as a single-jamo difference when the stray jamo is one
 * the target syllable actually contains, and as a full substitution otherwise. That keeps a
 * half-typed syllable aligned with the syllable it was becoming rather than being pushed into a
 * gap, which is what makes the report say "you started this one" instead of "you missed it and
 * typed something else".
 */
export function substitutionCost(a: string, b: string): number {
  if (a === b) return 0;
  const A = isHangulSyllable(a) ? decompose(a) : null;
  const B = isHangulSyllable(b) ? decompose(b) : null;

  if (A !== null && B !== null) {
    // Jongseong-only is the commonest real mishearing (밥 for 밤) and the cheapest to align.
    if (A.cho === B.cho && A.jung === B.jung) return 0.3;
    let differing = 0;
    if (A.cho !== B.cho) differing += 1;
    if (A.jung !== B.jung) differing += 1;
    if (A.jong !== B.jong) differing += 1;
    return differing === 1 ? 0.5 : 1;
  }

  if (A === null && B !== null) return jamoOf(b).includes(a) ? 0.5 : 1;
  if (B === null && A !== null) return jamoOf(a).includes(b) ? 0.5 : 1;
  return 1;
}

/** Characters with the spaces taken out, plus where the spaces were. */
function strip(text: string): { chars: string[]; spaceAfter: Set<number> } {
  const chars: string[] = [];
  const spaceAfter = new Set<number>();
  for (const ch of text.normalize('NFC')) {
    if (ch === ' ') {
      // A space before anything, or a doubled space, carries no information about word boundaries.
      if (chars.length > 0) spaceAfter.add(chars.length - 1);
      continue;
    }
    chars.push(ch);
  }
  return { chars, spaceAfter };
}

type Step = 'diag' | 'up' | 'left';

/** Needleman–Wunsch traceback: the pairs and gaps of the cheapest alignment. */
function align(a: readonly string[], b: readonly string[]): Array<[number | null, number | null]> {
  const n = a.length;
  const m = b.length;
  const cost: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  const from: Step[][] = Array.from({ length: n + 1 }, () => new Array<Step>(m + 1).fill('diag'));

  for (let i = 1; i <= n; i += 1) {
    cost[i]![0] = i * GAP;
    from[i]![0] = 'up';
  }
  for (let j = 1; j <= m; j += 1) {
    cost[0]![j] = j * GAP;
    from[0]![j] = 'left';
  }

  for (let i = 1; i <= n; i += 1) {
    for (let j = 1; j <= m; j += 1) {
      const diag = cost[i - 1]![j - 1]! + substitutionCost(a[i - 1]!, b[j - 1]!);
      const up = cost[i - 1]![j]! + GAP;
      const left = cost[i]![j - 1]! + GAP;
      let best = diag;
      let step: Step = 'diag';
      if (up < best) {
        best = up;
        step = 'up';
      }
      if (left < best) {
        best = left;
        step = 'left';
      }
      cost[i]![j] = best;
      from[i]![j] = step;
    }
  }

  const pairs: Array<[number | null, number | null]> = [];
  let i = n;
  let j = m;
  while (i > 0 || j > 0) {
    const step = i === 0 ? 'left' : j === 0 ? 'up' : from[i]![j]!;
    if (step === 'diag') {
      pairs.push([i - 1, j - 1]);
      i -= 1;
      j -= 1;
    } else if (step === 'up') {
      pairs.push([i - 1, null]);
      i -= 1;
    } else {
      pairs.push([null, j - 1]);
      j -= 1;
    }
  }
  return pairs.reverse();
}

export function gradeDictation(expected: string, typed: string): DikteResult {
  const want = strip(expected);
  const said = strip(typed);
  const pairs = align(want.chars, said.chars);

  const syllables: SyllableVerdict[] = [];
  /** typed index → the expected index it aligned to, for re-projecting spaces. */
  const projection = new Map<number, number>();
  let correctCount = 0;

  for (const [wi, si] of pairs) {
    if (wi !== null && si !== null) {
      projection.set(si, wi);
      const e = want.chars[wi]!;
      const t = said.chars[si]!;
      if (e === t) {
        correctCount += 1;
        syllables.push({ kind: 'match', expected: e, typed: t, jamo: null });
      } else {
        syllables.push({
          kind: 'wrong',
          expected: e,
          typed: t,
          jamo: { expected: jamoOf(e), typed: jamoOf(t) },
        });
      }
    } else if (wi !== null) {
      syllables.push({ kind: 'missing', expected: want.chars[wi]!, typed: null, jamo: null });
    } else if (si !== null) {
      syllables.push({ kind: 'extra', expected: null, typed: said.chars[si]!, jamo: null });
    }
  }

  // Re-project the learner's spaces. A space is a BOUNDARY between two syllables, not a position
  // after one — which is the whole difference between counting spacing honestly and double-counting
  // it. Someone who typed 한 사람 for 한국 사람 dropped a syllable; their word boundary is still in
  // the right place, and a positional comparison would charge them a missing space AND an extra
  // one for the single mistake they actually made.
  //
  // So each typed space is projected to the SPAN of target boundaries it could be: from the target
  // syllable its left neighbour aligned to, up to the one its right neighbour aligned to. A target
  // space inside that span is satisfied; a typed boundary spanning no target space is an extra.
  const alignedAt = (from: number, dir: 1 | -1): number | undefined => {
    for (let j = from; j >= 0 && j < said.chars.length; j += dir) {
      const wi = projection.get(j);
      if (wi !== undefined) return wi;
    }
    return undefined;
  };

  const spans: Array<[number, number]> = [];
  for (const si of said.spaceAfter) {
    const left = alignedAt(si, -1) ?? -1;
    const right = alignedAt(si + 1, 1) ?? want.chars.length;
    spans.push([left, right - 1]);
  }

  let missing = 0;
  let extra = 0;
  const satisfied = new Set<number>();
  for (const [lo, hi] of spans) {
    const hit = [...want.spaceAfter].filter((k) => k >= lo && k <= hi);
    if (hit.length === 0) extra += 1;
    for (const k of hit) satisfied.add(k);
  }
  for (const k of want.spaceAfter) if (!satisfied.has(k)) missing += 1;

  return {
    syllables,
    spacing: { missing, extra },
    correctCount,
    totalExpected: want.chars.length,
    perfect: correctCount === want.chars.length && said.chars.length === want.chars.length && missing === 0 && extra === 0,
  };
}
