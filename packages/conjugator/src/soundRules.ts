/**
 * Korean sound change across a syllable boundary — the engine behind Drill Bunyi (F8).
 *
 * Korean is spelled morphophonemically: 학년 is written with the ㄱ that 학 owns and the ㄴ that
 * 년 owns, and then said [항년]. That gap is the single biggest listening problem an Indonesian
 * learner has, because Indonesian orthography has almost none of it — a word is said the way it
 * is written, so the learner's default assumption is that hearing is just reading out loud. It is
 * not, and no amount of vocabulary fixes it: a learner who knows 학년 perfectly still does not
 * recognise [항년] coming out of a speaker.
 *
 * So this module answers one question — GIVEN A SPELLING, WHAT IS ACTUALLY SAID — and answers it
 * as a cascade of the named rules 표준 발음법 states, not as a lookup table. A table would only
 * ever cover the words someone typed into it; a cascade explains a word the learner met today.
 *
 * WHAT IS DELIBERATELY NOT MODELLED. Three well-known changes are conditioned on information a
 * spelling does not carry, and the engine leaves them alone rather than guess:
 *
 *   - COMPOUND TENSIFICATION (사이시옷): 가을바람 [가을빠람] tenses because it is two nouns welded
 *     together, and 가을 alone before a ㅂ would not. Nothing in the letters says which it is.
 *   - ㄴ-INSERTION: 색연필 [생년필], 꽃잎 [꼰닙] — again a compound-boundary effect.
 *   - SINO-KOREAN ㄹ-TENSIFICATION: 갈등 [갈뜽] tenses, 알다 [알다] does not, and the difference is
 *     that one is a Chinese-character word and the other a native verb. The spelling is identical.
 *
 * A guess here would be worse than silence: `pronounce` is the ORACLE the drill generator checks
 * its items against, so a rule that fires where it should not does not merely lower coverage, it
 * ships an item that teaches a learner a pronunciation Korean does not have. Words whose real
 * pronunciation this cascade cannot derive are therefore dropped from the item bank, never
 * approximated — see scripts/build-bunyi-items.ts.
 *
 * Built on the jamo arithmetic in jamo.ts and the seven-final neutralisation table already used by
 * the Hangul course (`finalSound`), so "which finals sound the same" has one definition in this
 * package and the listening course and the sound drill cannot drift apart.
 */
import { compose, decompose, isHangulSyllable, type Syllable } from './jamo.js';
import { finalSound } from './hangulCourse.js';

/**
 * The rules the drill teaches, by their Korean names. Ids are English so the code reads, the
 * label carries the Korean term the learner will see in a textbook.
 */
export type SoundRuleId =
  | 'liaison'
  | 'hDeletion'
  | 'aspiration'
  | 'palatalization'
  | 'nasalization'
  | 'lateralization'
  | 'tensification'
  | 'neutralization';

export interface SoundRule {
  id: SoundRuleId;
  /** One line an Indonesian speaker can learn the rule from. */
  labelId: string;
  /** The same line for the English interface — same Korean rule name before the colon. */
  labelEn: string;
  /** A real word the rule fires on — pinned by the test, so this can never go stale. */
  exampleWord: string;
}

/**
 * The seven canonical rules plus 구개음화, which is not optional in practice: 같이 is one of the
 * first hundred words a learner meets and it is said [가치].
 *
 * Order is pedagogical — how a course would introduce them — not the order the cascade applies
 * them in. The cascade's order is fixed inside `pronounce` and is not a teaching sequence.
 */
export const SOUND_RULES: readonly SoundRule[] = [
  {
    id: 'neutralization',
    labelId: '음절의 끝소리 규칙: 받침 di ujung suku hanya punya 7 bunyi: ㄱ ㄴ ㄷ ㄹ ㅁ ㅂ ㅇ.',
    labelEn: '음절의 끝소리 규칙: a 받침 at the end of a syllable has only 7 sounds: ㄱ ㄴ ㄷ ㄹ ㅁ ㅂ ㅇ.',
    exampleWord: '꽃',
  },
  {
    id: 'liaison',
    labelId: '연음: 받침 pindah jadi bunyi awal suku berikutnya kalau suku itu mulai dengan ㅇ.',
    labelEn: '연음: the 받침 moves over to start the next syllable when that syllable begins with ㅇ.',
    exampleWord: '음악',
  },
  {
    id: 'nasalization',
    labelId: '비음화: 받침 ㄱ/ㄷ/ㅂ bertemu ㄴ/ㅁ berubah jadi sengau ㅇ/ㄴ/ㅁ.',
    labelEn: '비음화: 받침 ㄱ/ㄷ/ㅂ meeting ㄴ/ㅁ turns into the nasal ㅇ/ㄴ/ㅁ.',
    exampleWord: '국물',
  },
  {
    id: 'tensification',
    labelId: '경음화: 받침 ㄱ/ㄷ/ㅂ membuat ㄱㄷㅂㅅㅈ sesudahnya ditekan jadi ㄲㄸㅃㅆㅉ.',
    labelEn: '경음화: 받침 ㄱ/ㄷ/ㅂ make a following ㄱㄷㅂㅅㅈ tense: ㄲㄸㅃㅆㅉ.',
    exampleWord: '학교',
  },
  {
    id: 'aspiration',
    labelId: '격음화: ㅎ bertemu ㄱ/ㄷ/ㅈ, keduanya lebur jadi ㅋ/ㅌ/ㅊ dengan embusan napas.',
    labelEn: '격음화: ㅎ meeting ㄱ/ㄷ/ㅈ, the two fuse into ㅋ/ㅌ/ㅊ with a puff of air.',
    exampleWord: '축하',
  },
  {
    id: 'lateralization',
    labelId: '유음화: ㄴ yang bersebelahan dengan ㄹ ikut jadi ㄹ, terdengar ㄹㄹ.',
    labelEn: '유음화: an ㄴ next to ㄹ becomes ㄹ too, heard as ㄹㄹ.',
    exampleWord: '난로',
  },
  {
    id: 'hDeletion',
    labelId: 'ㅎ 탈락: 받침 ㅎ hilang total kalau suku berikutnya mulai dengan vokal.',
    labelEn: 'ㅎ 탈락: 받침 ㅎ disappears completely when the next syllable starts with a vowel.',
    exampleWord: '좋아하다',
  },
  {
    id: 'palatalization',
    labelId: '구개음화: 받침 ㄷ/ㅌ bertemu 이 atau 히 berubah jadi ㅈ/ㅊ.',
    labelEn: '구개음화: 받침 ㄷ/ㅌ meeting 이 or 히 turns into ㅈ/ㅊ.',
    exampleWord: '같이',
  },
];

/** One rule firing, with the boundary it fired across — what an explanation is written from. */
export interface SoundChange {
  ruleId: SoundRuleId;
  /** Index of the syllable that owns the 받침 at this boundary. */
  at: number;
  /** The 받침 as written, before the rule. `''` for an open syllable. */
  finalBefore: string;
  /** The 받침 after the rule. */
  finalAfter: string;
  /** The next syllable's initial as written. `null` for a word-final change. */
  initialBefore: string | null;
  /** The next syllable's initial after the rule. `null` for a word-final change. */
  initialAfter: string | null;
}

export interface Pronunciation {
  /** How the word is said, written in Hangul — the surface form. */
  surface: string;
  /** Rule ids in the order they first fired, deduplicated. */
  rules: SoundRuleId[];
  /** Every firing, in order. */
  changes: SoundChange[];
}

/**
 * The two letters inside a compound 받침. Korean writes eleven of these, and every rule that
 * touches one touches only ONE of its two letters — 읽어 keeps the ㄹ and hands the ㄱ forward,
 * 많다 keeps the ㄴ and burns the ㅎ into the next initial — so every rule below asks for the
 * split rather than special-casing eleven spellings each time.
 */
const CLUSTER: Record<string, readonly [string, string]> = {
  ㄳ: ['ㄱ', 'ㅅ'],
  ㄵ: ['ㄴ', 'ㅈ'],
  ㄶ: ['ㄴ', 'ㅎ'],
  ㄺ: ['ㄹ', 'ㄱ'],
  ㄻ: ['ㄹ', 'ㅁ'],
  ㄼ: ['ㄹ', 'ㅂ'],
  ㄽ: ['ㄹ', 'ㅅ'],
  ㄾ: ['ㄹ', 'ㅌ'],
  ㄿ: ['ㄹ', 'ㅍ'],
  ㅀ: ['ㄹ', 'ㅎ'],
  ㅄ: ['ㅂ', 'ㅅ'],
};

/** `[what stays behind, the letter a rule acts on]`. A simple 받침 keeps nothing behind. */
function splitFinal(jong: string): readonly [string, string] {
  return CLUSTER[jong] ?? ['', jong];
}

/** ㅎ + ㄱ/ㄷ/ㅈ — the 격음화 that runs forwards off a 받침 ㅎ (좋다 → 조타). */
const ASPIRATE_AFTER_H: Record<string, string> = { ㄱ: 'ㅋ', ㄷ: 'ㅌ', ㅈ: 'ㅊ' };

/** ㄱ/ㄷ/ㅂ + ㅎ — the same merger running backwards into an initial ㅎ (축하 → 추카). */
const ASPIRATE_BEFORE_H: Record<string, string> = { ㄱ: 'ㅋ', ㄷ: 'ㅌ', ㅂ: 'ㅍ' };

/** The five initials that have a tense twin. */
const TENSE: Record<string, string> = { ㄱ: 'ㄲ', ㄷ: 'ㄸ', ㅂ: 'ㅃ', ㅅ: 'ㅆ', ㅈ: 'ㅉ' };

/** The nasal each stop turns into before ㄴ/ㅁ. */
const NASAL_OF: Record<string, string> = { ㄱ: 'ㅇ', ㄷ: 'ㄴ', ㅂ: 'ㅁ' };

/**
 * The compound 받침 that tense a following ㄱㄷㅅㅈ even though they do not SOUND like ㄱ/ㄷ/ㅂ.
 *
 * 넓다 is [널따], not [널다] — the ㅂ inside ㄼ is silent but it still hardens the ending. All four
 * of these spellings occur only in verb and adjective stems (앉-, 삶-, 넓-, 핥-), which is why the
 * rule can be stated on the spelling alone: there is no noun where it would misfire.
 */
const TENSING_CLUSTERS = new Set(['ㄵ', 'ㄻ', 'ㄼ', 'ㄾ']);

/** A working syllable — `Syllable` with the mutation the cascade does in place. */
type Cell = { cho: string; jung: string; jong: string };

function record(
  changes: SoundChange[],
  ruleId: SoundRuleId,
  at: number,
  before: { final: string; initial: string | null },
  after: { final: string; initial: string | null },
): void {
  changes.push({
    ruleId,
    at,
    finalBefore: before.final,
    finalAfter: after.final,
    initialBefore: before.initial,
    initialAfter: after.initial,
  });
}

/**
 * Everything that happens where one syllable's 받침 meets the next syllable's initial.
 *
 * The branches are ordered, and the order is the linguistics, not a preference: a ㅎ merges with a
 * following stop BEFORE anyone asks whether that stop should tense (좋다 is [조타], never [조따]),
 * 구개음화 needs the 받침 still in place, and every nasal/liquid/tense rule reads the 받침's
 * NEUTRALISED sound, because it is the sound that conditions them — 있는 nasalises for the same
 * reason 받는 does, once ㅆ has become [ㄷ].
 */
function applyBoundary(cells: Cell[], i: number, changes: SoundChange[]): void {
  const left = cells[i];
  const right = cells[i + 1];
  if (left === undefined || right === undefined) return;
  const F = left.jong;
  if (F === '') return;
  const [keep, active] = splitFinal(F);
  const I = right.cho;
  const V = right.jung;
  const before = { final: F, initial: I };

  // 격음화, forwards: a 받침 ㅎ (alone, or inside ㄶ/ㅀ) burns into the next stop.
  if (active === 'ㅎ') {
    const aspirated = ASPIRATE_AFTER_H[I];
    if (aspirated !== undefined) {
      left.jong = keep;
      right.cho = aspirated;
      record(changes, 'aspiration', i, before, { final: keep, initial: aspirated });
      return;
    }
    // 좋소 [조쏘]. Written as tensification because that is what the learner hears: the ㅅ comes
    // out doubled, not breathy.
    if (I === 'ㅅ') {
      left.jong = keep;
      right.cho = 'ㅆ';
      record(changes, 'tensification', i, before, { final: keep, initial: 'ㅆ' });
      return;
    }
  }

  // 격음화, backwards: a stop 받침 burns into an initial ㅎ.
  if (I === 'ㅎ') {
    // ㅈ and ㅊ merge to ㅊ rather than to the ㅌ their neutralised [ㄷ] would predict — 꽂히다 is
    // [꼬치다]. 표준 발음법 §12 names ㅈ(ㄵ) separately for exactly this reason.
    const merged = active === 'ㅈ' || active === 'ㅊ' ? 'ㅊ' : ASPIRATE_BEFORE_H[finalSound(active)];
    if (merged !== undefined) {
      left.jong = keep;
      // ㄷ + 히 lands on 티 and then palatalises the rest of the way: 갇히다 [가치다]. The ㅌ never
      // surfaces, so this is recorded as ONE 구개음화 firing rather than an aspiration the learner
      // can neither hear nor be shown — 표준 발음법 §17 붙임 states it as a palatalisation too.
      if (merged === 'ㅌ' && V === 'ㅣ' && (active === 'ㄷ' || active === 'ㅌ')) {
        right.cho = 'ㅊ';
        record(changes, 'palatalization', i, before, { final: keep, initial: 'ㅊ' });
        return;
      }
      right.cho = merged;
      record(changes, 'aspiration', i, before, { final: keep, initial: merged });
      return;
    }
  }

  if (I === 'ㅇ') {
    // ㅎ before a vowel is simply gone — 좋아 [조아], 많아 [마나]. What is left of a cluster then
    // liaises like any other 받침, which is why 많아 loses the ㅎ AND moves the ㄴ.
    if (active === 'ㅎ') {
      left.jong = keep;
      record(changes, 'hDeletion', i, before, { final: keep, initial: 'ㅇ' });
      if (keep === '') return;
      left.jong = '';
      right.cho = keep;
      record(changes, 'liaison', i, { final: keep, initial: 'ㅇ' }, { final: '', initial: keep });
      return;
    }
    // 구개음화 — 굳이 [구지], 같이 [가치], 훑이 [훌치].
    if (V === 'ㅣ' && (active === 'ㄷ' || active === 'ㅌ')) {
      const moved = active === 'ㄷ' ? 'ㅈ' : 'ㅊ';
      left.jong = keep;
      right.cho = moved;
      record(changes, 'palatalization', i, before, { final: keep, initial: moved });
      return;
    }
    // A 받침 ㅇ is the ŋ sound and stays where it is — 강아지 is [강아지], never [가아지].
    if (active === 'ㅇ') return;
    // 연음. A cluster hands over only its second letter (읽어 [일거]); a lone ㅅ out of a cluster
    // comes out tense (값이 [갑씨]), which is 표준 발음법 §14 and is what the ear actually gets.
    const moved = keep !== '' && active === 'ㅅ' ? 'ㅆ' : active;
    left.jong = keep;
    right.cho = moved;
    record(changes, 'liaison', i, before, { final: keep, initial: moved });
    return;
  }

  const fs = finalSound(F);

  if (I === 'ㄹ') {
    // 유음화 — ㄴ next to ㄹ gives ㄹㄹ (난로 [날로]).
    if (fs === 'ㄴ') {
      left.jong = 'ㄹ';
      record(changes, 'lateralization', i, before, { final: 'ㄹ', initial: 'ㄹ' });
      return;
    }
    if (fs === 'ㄹ') return;
    // Everything else turns the ㄹ into ㄴ, and a stop 받침 then nasalises in front of that new ㄴ:
    // 종로 [종노], 독립 [동닙]. Both halves are 비음화, so it is one firing.
    const nasal = NASAL_OF[fs];
    left.jong = nasal ?? left.jong;
    right.cho = 'ㄴ';
    record(changes, 'nasalization', i, before, { final: left.jong, initial: 'ㄴ' });
    return;
  }

  if (I === 'ㄴ' || I === 'ㅁ') {
    const nasal = NASAL_OF[fs];
    if (nasal !== undefined) {
      left.jong = nasal;
      record(changes, 'nasalization', i, before, { final: nasal, initial: I });
      return;
    }
    // 설날 [설랄] — the mirror of 난로, with the ㄹ on the left this time.
    if (fs === 'ㄹ' && I === 'ㄴ') {
      right.cho = 'ㄹ';
      record(changes, 'lateralization', i, before, { final: F, initial: 'ㄹ' });
      return;
    }
    return;
  }

  const tense = TENSE[I];
  if (tense === undefined) return;
  // 읽고 [일꼬]: before a ㄱ, ㄺ gives up its ㄱ and keeps the ㄹ — the one place a cluster does not
  // simply neutralise. 읽다 [익따] takes the ordinary path below, which is why this is a branch and
  // not a change to the neutralisation table.
  if (F === 'ㄺ' && I === 'ㄱ') {
    left.jong = 'ㄹ';
    right.cho = tense;
    record(changes, 'tensification', i, before, { final: 'ㄹ', initial: tense });
    return;
  }
  if (fs === 'ㄱ' || fs === 'ㄷ' || fs === 'ㅂ' || TENSING_CLUSTERS.has(F)) {
    right.cho = tense;
    record(changes, 'tensification', i, before, { final: F, initial: tense });
  }
}

/** Everything a run of syllables does, in one left-to-right pass plus the closing neutralisation. */
function pronounceRun(syllables: readonly Syllable[], offset: number, changes: SoundChange[]): string {
  const cells: Cell[] = syllables.map((s) => ({ cho: s.cho, jung: s.jung, jong: s.jong }));
  for (let i = 0; i + 1 < cells.length; i += 1) applyBoundary(cells, i, changes);
  // Whatever 받침 survived the boundary rules now has to be one of the seven sounds a Korean
  // syllable can end on. This runs last because the boundary rules read the WRITTEN 받침 (읽어
  // needs the ㄱ that neutralisation would have thrown away).
  for (let i = 0; i < cells.length; i += 1) {
    const cell = cells[i];
    if (cell === undefined) continue;
    const reduced = finalSound(cell.jong);
    if (reduced === cell.jong) continue;
    const next = cells[i + 1];
    record(
      changes,
      'neutralization',
      offset + i,
      { final: cell.jong, initial: next?.cho ?? null },
      { final: reduced, initial: next?.cho ?? null },
    );
    cell.jong = reduced;
  }
  return cells.map((c) => compose(c.cho, c.jung, c.jong)).join('');
}

/**
 * How `word` is said, and which rules got it there.
 *
 * Anything that is not a Hangul syllable — a space, a hyphen from a Krdict affix entry, a Latin
 * letter — passes through untouched AND breaks the cascade, so no rule ever fires across it. That
 * is conservative: Korean does apply these rules across a space inside a phrase (옷 한 벌
 * [오탄벌]). Being conservative is the right side to err on here, because a wrong firing produces
 * a confidently wrong pronunciation while a missed one produces a word the drill simply skips.
 */
export function pronounce(word: string): Pronunciation {
  const src = word.normalize('NFC');
  const changes: SoundChange[] = [];
  let out = '';
  let run: Syllable[] = [];
  let runStart = 0;

  const flush = (): void => {
    if (run.length > 0) out += pronounceRun(run, runStart, changes);
    run = [];
  };

  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i] as string;
    const syl = isHangulSyllable(ch) ? decompose(ch) : null;
    if (syl === null) {
      flush();
      out += ch;
      runStart = i + 1;
      continue;
    }
    if (run.length === 0) runStart = i;
    run.push(syl);
  }
  flush();

  const rules: SoundRuleId[] = [];
  for (const c of changes) if (!rules.includes(c.ruleId)) rules.push(c.ruleId);
  return { surface: out, rules, changes };
}

/** True when the word is said exactly as it is written — nothing for a sound drill to teach. */
export function isSpelledAsSaid(word: string): boolean {
  return pronounce(word).surface === word.normalize('NFC');
}

/**
 * The stream of SOUNDS a written form stands for, ignoring how they are packed into syllables.
 *
 * Two spellings can be one sound: 각오 and 가고 are both [k a g o] — the ㄱ is a 받침 in one and an
 * initial in the other, and no ear can tell which. A listening item that offered both would have
 * two right answers, so the item generator compares options on THIS rather than on their letters.
 * Silent ㅇ initials and empty 받침 contribute nothing; every 받침 contributes its neutralised
 * sound, so 낫 and 낟 collapse together as they should.
 */
export function soundStream(word: string): string {
  const out: string[] = [];
  for (const ch of word.normalize('NFC')) {
    const syl = decompose(ch);
    if (syl === null) {
      out.push(ch);
      continue;
    }
    if (syl.cho !== 'ㅇ') out.push(syl.cho);
    out.push(syl.jung);
    if (syl.jong !== '') out.push(finalSound(syl.jong));
  }
  return out.join('');
}
