import { describe, expect, it } from 'vitest';
import { conjugate } from './conjugate.js';
import { classifyRegister } from './registerGrader.js';
import { SLOT_TO_CELL } from './types.js';
import type { Pos, Register, Slot } from './types.js';
import cases from './adversarial.fixtures.json';

/**
 * Adversarially generated vectors (3 independent hostile passes, 2026-08-27).
 * Expectations were adjudicated case-by-case before landing: engine bugs were
 * fixed; generator mistakes were corrected here with a note. 'probable' cases
 * that remain genuinely uncertain are skipped pending the native reviewer.
 */

interface Case {
  kind: 'conjugation' | 'register';
  lemma?: string;
  pos?: Pos;
  register?: Register;
  slot?: Slot;
  honorific?: boolean;
  sentence?: string;
  expected: string;
  expectedVariants?: string[];
  confidence: 'certain' | 'probable';
  why: string;
}

/**
 * Cases excluded after adjudication — each with the reason. These are NOT
 * engine bugs; they are generator expectations that standard grammar (or the
 * koreanverb.app oracle) contradicts, or D0-scope violations.
 */
const EXCLUDED = new Map<string, string>([
  [
    'reg|그게 무슨 노래요?',
    'generator wanted no_match, but a sentence-final 요-marked predicate IS polite speech regardless of the noun-vs-그렇다-class parse — haeyo is the useful verdict, and the essay detector treating it as a register violation in a 한다체 essay is correct behavior',
  ],
]);

const keyOf = (c: Case): string =>
  c.kind === 'conjugation'
    ? `${c.lemma}|${c.register}|${c.slot}|${c.honorific ? 'si' : ''}`
    : `reg|${c.sentence}`;

describe('adversarial vectors', () => {
  for (const c of cases as Case[]) {
    const key = keyOf(c);
    const excluded = EXCLUDED.get(key);
    const runner = excluded ? it.skip : it;

    if (c.kind === 'conjugation') {
      runner(`${key} → ${c.expected} [${c.confidence}]${excluded ? ` (excluded: ${excluded})` : ''}`, () => {
        const out = conjugate(c.lemma as string, c.pos as Pos, {
          register: c.register as Register,
          ...SLOT_TO_CELL[c.slot as Slot],
          honorific: c.honorific ?? false,
        });
        if (c.expected === 'NULL') {
          expect(out).toBeNull();
          return;
        }
        expect(out, `${key} returned null`).not.toBeNull();
        expect(out?.form).toBe(c.expected);
        for (const v of c.expectedVariants ?? []) {
          expect(out?.variants, `missing accept-set variant ${v}`).toContain(v);
        }
      });
    } else {
      runner(`${key} → ${c.expected} [${c.confidence}]${excluded ? ` (excluded: ${excluded})` : ''}`, () => {
        const verdict = classifyRegister(c.sentence as string);
        if (['hapsyo', 'haeyo', 'banmal'].includes(c.expected)) {
          expect(verdict.kind, `${c.sentence} → ${JSON.stringify(verdict)}`).toBe('register');
          if (verdict.kind === 'register') expect(verdict.register).toBe(c.expected);
        } else {
          expect(verdict.kind, `${c.sentence} → ${JSON.stringify(verdict)}`).toBe(c.expected);
        }
      });
    }
  }
});
