/**
 * Jamo budgeting for the Kursus Hangul course (F1).
 *
 * The course teaches ~40 letters across 10 units, and every word a unit asks the learner to READ
 * must be spellable with the letters taught so far. That constraint is easy to state and easy to
 * violate by hand — 나무 is fine after U3 but 낮 is not, because the final ㅈ is a position no unit
 * has opened yet. So it is mechanised here and enforced by the content gate, which is what lets
 * the word lists be generated rather than hand-picked, and lets a writer edit the teaching copy
 * without having to re-derive spelling legality.
 *
 * **A letter is not a position.** This is the part a naive "set of taught jamo" model gets wrong.
 * ㅇ is taught in U1 as the silent frame of 아어오우 and is legal as an initial from that moment,
 * but ㅇ as a FINAL is the ŋ sound, which U4 introduces separately. ㄱ is an initial from U3, but
 * 각 is unreadable until U9 opens the batchim position. A budget therefore tracks three sets, not
 * one, and a syllable is legal only if each of its three slots is separately in budget.
 */
import { CHOSEONG, JUNGSEONG, compose, decompose, isHangulSyllable } from './jamo.js';

export interface JamoBudget {
  /** Jamo legal in the initial (choseong) slot. */
  initials: ReadonlySet<string>;
  /** Jamo legal in the medial (jungseong) slot. */
  vowels: ReadonlySet<string>;
  /** Jamo legal in the final (jongseong) slot. Empty until the first batchim unit. */
  finals: ReadonlySet<string>;
}

export type JamoSlot = 'initial' | 'vowel' | 'final';

export interface JamoMiss {
  /** The syllable that failed, e.g. '낮'. */
  syllable: string;
  /** Which slot was out of budget, or 'script' when the character is not a Hangul syllable. */
  slot: JamoSlot | 'script';
  /** The offending jamo, or the raw character for a 'script' miss. */
  jamo: string;
}

/**
 * Every reason `word` is not yet readable under `budget`, in reading order. Empty means legal.
 *
 * Returns the full list rather than a boolean-with-first-cause because the generator reports these
 * when a unit cannot fill its word quota, and "needs ㅈ as a final" is a useful thing to see next
 * to "needs ㅐ" when deciding whether the inventory or the quota is wrong.
 *
 * Spaces are skipped: a multi-word headword like '감사 합니다' is budgeted on its letters. Anything
 * else that is not a Hangul syllable — Latin, hanja, a digit, a hyphen from a Krdict affix entry —
 * is a 'script' miss, because the course cannot ask a learner to read it either.
 */
export function jamoMisses(word: string, budget: JamoBudget): JamoMiss[] {
  const misses: JamoMiss[] = [];
  for (const ch of word.normalize('NFC')) {
    if (ch === ' ') continue;
    if (!isHangulSyllable(ch)) {
      misses.push({ syllable: ch, slot: 'script', jamo: ch });
      continue;
    }
    const syl = decompose(ch);
    if (syl === null) {
      misses.push({ syllable: ch, slot: 'script', jamo: ch });
      continue;
    }
    if (!budget.initials.has(syl.cho)) misses.push({ syllable: ch, slot: 'initial', jamo: syl.cho });
    if (!budget.vowels.has(syl.jung)) misses.push({ syllable: ch, slot: 'vowel', jamo: syl.jung });
    // An open syllable has jong '' and needs no final budget — that is the pre-batchim world.
    if (syl.jong !== '' && !budget.finals.has(syl.jong)) {
      misses.push({ syllable: ch, slot: 'final', jamo: syl.jong });
    }
  }
  return misses;
}

/** True when every letter of `word`, in every slot it occupies, is within `budget`. */
export function fitsBudget(word: string, budget: JamoBudget): boolean {
  return jamoMisses(word, budget).length === 0;
}

/** What one unit adds to the running budget. Any slot may be empty (U9 teaches no new letters). */
export interface JamoUnlocks {
  initials?: readonly string[];
  vowels?: readonly string[];
  finals?: readonly string[];
}

/**
 * Fold a unit inventory into the cumulative budget after each unit.
 *
 * Returns one budget per unit, where index `i` is what a learner can read having finished units
 * 1…i+1 — so a unit's own word list is checked against its own entry, never a later one.
 */
export function cumulativeBudgets(units: readonly JamoUnlocks[]): JamoBudget[] {
  const initials = new Set<string>();
  const vowels = new Set<string>();
  const finals = new Set<string>();
  return units.map((u) => {
    for (const j of u.initials ?? []) initials.add(j);
    for (const j of u.vowels ?? []) vowels.add(j);
    for (const j of u.finals ?? []) finals.add(j);
    return { initials: new Set(initials), vowels: new Set(vowels), finals: new Set(finals) };
  });
}

/**
 * The syllable a listening drill actually PLAYS for a given answer token.
 *
 * A discrimination item's answer is usually a bare letter — ㄱ, ㅏ — and a bare letter cannot be
 * spoken. Hand a consonant to a TTS voice and it reads the letter's NAME (ㄱ → "기역"), which
 * turns an ear exercise into a recall-the-alphabet-song exercise: the learner hears "giyeok" and
 * picks ㄱ without ever having heard /k/. Hand it a vowel and the result is better but still
 * unspecified — a lone ㅏ is not a word in Korean orthography.
 *
 * So every letter is spoken inside the frame Korean itself uses to name sounds:
 *
 *   - a VOWEL rides the silent initial ㅇ — ㅏ → 아. This is simply how a vowel-initial syllable
 *     is written, so nothing is added to what the learner hears.
 *   - a CONSONANT takes the neutral vowel ㅏ — ㄱ → 가. This is the 가나다 order every Korean
 *     primer uses, and ㅏ is the one vowel taught in U1, so the frame is never newer than the
 *     letter inside it.
 *   - a SYLLABLE (the U9/U10 batchim items — 람, 있) is already speakable and passes through.
 *
 * Slot membership decides which branch applies, so this cannot drift from the letter inventory:
 * a vowel is exactly a jamo that can fill the medial slot.
 */
export function drillPrompt(token: string): string {
  if (isHangulSyllable(token)) return token;
  if ((JUNGSEONG as readonly string[]).includes(token)) return compose('ㅇ', token);
  if ((CHOSEONG as readonly string[]).includes(token)) return compose(token, 'ㅏ');
  throw new Error(`drillPrompt: ${token} is neither a syllable nor a jamo the course can speak`);
}

/** Object name in the audio bucket for a drill prompt. Flat at the root, like every other prefix. */
export function drillAudioRef(prompt: string): string {
  return `hgl-${prompt}.mp3`;
}

/**
 * The sound a final (batchim) actually makes at the end of a syllable — one of seven, or '' for
 * an open syllable.
 *
 * Korean neutralises every final to one of 대표음 ㄱ ㄴ ㄷ ㄹ ㅁ ㅂ ㅇ. Twenty-seven spellings, seven
 * sounds: ㅅ ㅆ ㅈ ㅊ ㅌ ㅎ all land on [t̚], and a cluster sounds only one of its two letters.
 *
 * This is not a detail — it is what U10 exists to teach, and it is load-bearing for any exercise
 * that asks the learner to LISTEN. 않 and 안 are spelled differently and sound identical; so do
 * 많 and 만. A listening drill that offers both as options has no correct answer, and the learner
 * who gets it wrong was not wrong. `finalSound` is what lets the generator tell a real contrast
 * from a spelling one.
 *
 * ㄼ is given its regular [l] (넓 -> 널); the handful of [p] exceptions (밟) are lexical, and a
 * drill generator that only ever needs "do these two differ" does not need to carry them.
 */
const FINAL_SOUND: Record<string, string> = {
  '': '',
  ㄱ: 'ㄱ', ㄲ: 'ㄱ', ㅋ: 'ㄱ', ㄳ: 'ㄱ', ㄺ: 'ㄱ',
  ㄴ: 'ㄴ', ㄵ: 'ㄴ', ㄶ: 'ㄴ',
  ㄷ: 'ㄷ', ㅅ: 'ㄷ', ㅆ: 'ㄷ', ㅈ: 'ㄷ', ㅊ: 'ㄷ', ㅌ: 'ㄷ', ㅎ: 'ㄷ',
  ㄹ: 'ㄹ', ㄼ: 'ㄹ', ㄽ: 'ㄹ', ㄾ: 'ㄹ', ㅀ: 'ㄹ',
  ㅁ: 'ㅁ', ㄻ: 'ㅁ',
  ㅂ: 'ㅂ', ㅍ: 'ㅂ', ㅄ: 'ㅂ', ㄿ: 'ㅂ',
  ㅇ: 'ㅇ',
};

export function finalSound(jong: string): string {
  const sound = FINAL_SOUND[jong];
  if (sound === undefined) throw new Error(`finalSound: ${jong} is not a final`);
  return sound;
}

/** Whether two finals are told apart by ear — the only distractors a listening drill may use. */
export function finalsSoundAlike(a: string, b: string): boolean {
  return finalSound(a) === finalSound(b);
}

/**
 * Vowels that modern standard Korean no longer tells apart, so a LISTENING drill must not ask.
 *
 * ㅐ/ㅔ merged for most speakers decades ago, and ㅙ/ㅞ/ㅚ have all fallen together on [we]. They
 * remain different letters, spelling different words — 개 and 게 are not the same word — so they
 * belong in a reading or spelling exercise, and `CONFUSION_FAMILIES` is right to pair them there.
 * What they cannot be is options in the same hear-and-pick item, where the learner is asked to
 * choose between two spellings of one sound.
 *
 * Measured, not assumed: across the 210 vowel pairs the course can synthesise, the three CLOSEST
 * by MFCC distance are exactly ㅒ/ㅖ, ㅙ/ㅞ and ㅐ/ㅔ (ranks 1, 2, 3), with ㅙ/ㅚ and ㅞ/ㅚ at 8 and
 * 12 — while the voice keeps every other contrast an order of magnitude wider. The TTS is not
 * failing here; it is reproducing the language.
 */
const MERGED_VOWEL_SETS: readonly (readonly string[])[] = [
  ['ㅐ', 'ㅔ'],
  ['ㅒ', 'ㅖ'],
  ['ㅙ', 'ㅞ', 'ㅚ'],
];

/** Whether two vowels are the same sound to a modern ear — the mirror of `finalsSoundAlike`. */
export function vowelsSoundAlike(a: string, b: string): boolean {
  if (a === b) return true;
  return MERGED_VOWEL_SETS.some((set) => set.includes(a) && set.includes(b));
}

/**
 * Whether two drill ANSWERS are indistinguishable by ear, and so may never be options in the same
 * listening item — whether they are bare letters or whole syllables.
 */
export function soundAlike(a: string, b: string): boolean {
  const sa = decompose(a);
  const sb = decompose(b);
  if (sa !== null && sb !== null) {
    return sa.cho === sb.cho && vowelsSoundAlike(sa.jung, sb.jung) && finalsSoundAlike(sa.jong, sb.jong);
  }
  if (sa !== null || sb !== null) return false; // a letter and a syllable are never confusable
  return vowelsSoundAlike(a, b) || a === b;
}
