import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { conjugate } from './conjugate.js';
import { nonFinite } from './nonfinite.js';
import { compose } from './compose.js';
import type { AuxConstructionId } from './compose.js';
import type { CellRegister, NonFiniteId, Pos, SentenceType, Tense } from './types.js';

/**
 * The 439-form verification corpus — the D2a gate for every engine surface the
 * dongsa oracle cannot see (trainer endings, honorific overlay, aux
 * compositions). Provenance: 18 independent blind generators produced each
 * form from a Korean grammatical description alone (never the engine output);
 * agreement was 438/439, the one mismatch adjudicated as the documented
 * -자-propositive design difference (fixture carries the note). This test
 * REPLAYS every item's spec against the live engine — a regression trips it.
 */

interface CorpusItem {
  idx: number;
  lemma: string;
  pos: Pos;
  description: string;
  spec:
    | { api: 'nonFinite'; id: NonFiniteId }
    | { api: 'cell'; register: CellRegister; tense?: Tense; type?: SentenceType; honorific?: boolean }
    | { api: 'compose'; construction: AuxConstructionId; register: CellRegister; tense?: Tense; type?: SentenceType };
  form: string;
  variants: string[];
  verification: string;
}

const FIXTURE = fileURLToPath(new URL('../fixtures/corpus439.json', import.meta.url));
const run = existsSync(FIXTURE) ? describe : describe.skip;

run('verification corpus (439 blind-verified forms)', () => {
  const items = (JSON.parse(readFileSync(FIXTURE, 'utf8')) as { items: CorpusItem[] }).items;
  expect(items.length).toBe(439);

  for (const item of items) {
    it(`#${item.idx} ${item.description} → ${item.form}`, () => {
      const s = item.spec;
      const out =
        s.api === 'nonFinite'
          ? nonFinite(item.lemma, item.pos, s.id)
          : s.api === 'cell'
            ? conjugate(item.lemma, item.pos, { register: s.register, tense: s.tense, type: s.type, honorific: s.honorific })
            : compose(item.lemma, item.pos, s.construction, { register: s.register, tense: s.tense, type: s.type });
      expect(out, `#${item.idx} engine returned null`).not.toBeNull();
      expect(out?.form).toBe(item.form);
      expect(out?.variants).toEqual(item.variants);
    });
  }
});
