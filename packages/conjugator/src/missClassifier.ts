/**
 * Why an answer was wrong — the F6 drill's teaching half.
 *
 * Marking a typed form wrong is easy and nearly useless. A learner who wrote 갔어요 when the
 * scenario wanted 갔습니다 did not make a spelling mistake, did not fail to conjugate, and does not
 * need to see the answer: they need to be told they spoke to their 사장님 the way they speak to a
 * friend. A learner who wrote 갑니다 for a past-tense prompt has the register right and the tense
 * wrong. Those are different lessons and the drill is worthless if it cannot tell them apart.
 *
 * So a miss is classified against the PARADIGM, not against the string: the answer is looked up
 * across the whole grid of cells this lemma can produce, and the cell it actually lands in is
 * compared with the cell that was asked for. What differs IS the lesson — and it is checked in the
 * order that matters, register first, because that is the error with social consequences.
 *
 * A form that lands in no cell at all is either a near-miss (jamo distance ≤ 1 — a slip of the
 * thumb, worth naming as spelling) or genuinely something else, which is reported honestly rather
 * than forced into a category.
 */
import { conjugate } from './conjugate.js';
import { decompose, isHangulSyllable } from './jamo.js';
import type { Cell, CellRegister, Pos, SentenceType, Tense } from './types.js';

/** The spec's miss classes (§F6). `other` is a real answer, not a fallback for laziness. */
export type MissClass = 'correct' | 'register' | 'tense' | 'honorific' | 'spelling' | 'other';

export interface MissVerdict {
  miss: MissClass;
  /** The canonical form that was wanted. */
  target: string;
  /** The cell the learner actually produced, when the answer landed in one. */
  produced: Cell | null;
}

const REGISTERS: readonly CellRegister[] = ['hapsyo', 'haeyo', 'banmal', 'plain'];
const TENSES: readonly Tense[] = ['present', 'past', 'future', 'suppositive'];
const TYPES: readonly SentenceType[] = ['declarative', 'interrogative', 'imperative', 'propositive'];

/** Normalize before any comparison: composed form, no stray spaces. */
function norm(s: string): string {
  return s.normalize('NFC').trim();
}

/** A word as a flat jamo sequence, for the near-miss test. */
function toJamo(word: string): string[] {
  const out: string[] = [];
  for (const ch of word) {
    const syl = isHangulSyllable(ch) ? decompose(ch) : null;
    if (syl === null) {
      out.push(ch);
      continue;
    }
    out.push(syl.cho, syl.jung);
    if (syl.jong !== '') out.push(syl.jong);
  }
  return out;
}

/** Levenshtein, capped: we only ever care whether it is 0, 1, or more. */
function withinOne(a: readonly string[], b: readonly string[]): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i += 1;
      j += 1;
      continue;
    }
    edits += 1;
    if (edits > 1) return false;
    if (a.length === b.length) {
      i += 1;
      j += 1;
    } else if (a.length > b.length) {
      i += 1;
    } else {
      j += 1;
    }
  }
  return edits + (a.length - i) + (b.length - j) <= 1;
}

/** Every cell of this lemma's grid, with its accept-set. */
function paradigm(lemma: string, pos: Pos): Array<{ cell: Cell; variants: string[] }> {
  const out: Array<{ cell: Cell; variants: string[] }> = [];
  for (const register of REGISTERS) {
    for (const tense of TENSES) {
      for (const type of TYPES) {
        for (const honorific of [false, true]) {
          const cell: Cell = { register, tense, type, honorific };
          const conj = conjugate(lemma, pos, cell);
          if (conj !== null) out.push({ cell, variants: conj.variants.map(norm) });
        }
      }
    }
  }
  return out;
}

/** Fill a cell's defaults so two cells can be compared field by field. */
function full(cell: Cell): Required<Cell> {
  return {
    register: cell.register,
    tense: cell.tense ?? 'present',
    type: cell.type ?? 'declarative',
    honorific: cell.honorific ?? false,
  };
}

export function classifyMiss(answer: string, lemma: string, pos: Pos, target: Cell): MissVerdict {
  const wanted = conjugate(lemma, pos, target);
  const targetForm = wanted?.form ?? '';
  const said = norm(answer);
  const want = full(target);

  if (wanted !== null && wanted.variants.map(norm).includes(said)) {
    return { miss: 'correct', target: targetForm, produced: target };
  }

  // Which cell did they actually produce? Scanned in grid order; the first match wins, and cells
  // are distinct enough that a collision would mean the two really are the same form.
  const landed = paradigm(lemma, pos).find((entry) => entry.variants.includes(said));
  if (landed !== undefined) {
    const got = full(landed.cell);
    // Register first: it is the error that costs a learner something outside the app.
    if (got.register !== want.register) {
      return { miss: 'register', target: targetForm, produced: landed.cell };
    }
    if (got.honorific !== want.honorific) {
      return { miss: 'honorific', target: targetForm, produced: landed.cell };
    }
    if (got.tense !== want.tense) {
      return { miss: 'tense', target: targetForm, produced: landed.cell };
    }
    // A different sentence type is a real miss, but not one of the named lessons.
    return { miss: 'other', target: targetForm, produced: landed.cell };
  }

  // No cell at all. One jamo out is a thumb, not a misunderstanding.
  if (wanted !== null) {
    const saidJamo = toJamo(said);
    if (wanted.variants.some((v) => withinOne(saidJamo, toJamo(norm(v))))) {
      return { miss: 'spelling', target: targetForm, produced: null };
    }
  }
  return { miss: 'other', target: targetForm, produced: null };
}
