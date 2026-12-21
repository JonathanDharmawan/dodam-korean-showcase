/**
 * Card content types — mirror the `cards` table (Postgres).
 * Content is global (not per-user); per-user scheduling lives in {@link ReviewState}.
 */

/**
 * Dodam levels. Six bands aligned to the KSI (King Sejong Institute) curriculum ladder;
 * see {@link KSI_TOPIK_LABEL} for how each band maps onto TOPIK for display.
 */
export type Level = '1' | '2' | '3' | '4' | '5' | '6';

export const LEVELS: readonly Level[] = ['1', '2', '3', '4', '5', '6'];

/** Default level for new users. */
export const DEFAULT_LEVEL: Level = '1';

/**
 * Curriculum (vocabulary track). 'ksi' is the general KSI-aligned track; 'eps' is the
 * EPS-TOPIK (worker exam) track. A learner studies one curriculum at a time; the two
 * vocabularies coexist as separate `cards` rows discriminated by this.
 */
export type Curriculum = 'ksi' | 'eps';

export const CURRICULUMS: readonly Curriculum[] = ['ksi', 'eps'];

/** Default curriculum for new + existing users (the general KSI-aligned track). */
export const DEFAULT_CURRICULUM: Curriculum = 'ksi';

/**
 * Display label mapping each Dodam level onto the KSI ladder and the TOPIK bands.
 * Exhaustive `Record` (§18) — adding a level fails `tsc` here until its label is listed.
 */
export const KSI_TOPIK_LABEL: Record<Level, string> = {
  '1': '≈ KSI 1',
  '2': '≈ KSI 2 / TOPIK I (1)',
  '3': '≈ KSI 3 / TOPIK I (2)',
  '4': '≈ KSI 4 / TOPIK II (3)',
  '5': '≈ KSI 5 / TOPIK II (4)',
  '6': '≈ KSI 6 / TOPIK II (5–6)',
};

/**
 * The levels a learner at `level` may read — their own band plus every easier one — for
 * filtering graded content to at-or-below the learner's level. Pure; shared so app + server
 * agree. Accepts a plain `string` (the stores type `level` loosely): a valid level slices
 * {@link LEVELS} up to and including itself; an unknown value maps to the ceiling (all levels).
 */
export function levelsUpTo(level: string): readonly Level[] {
  const idx = (LEVELS as readonly string[]).indexOf(level);
  // Unknown value → highest valid ceiling (every level), mirroring the loose-store normalisation.
  return idx >= 0 ? LEVELS.slice(0, idx + 1) : LEVELS.slice();
}

/** The kind of study a card drives. Recognition ships first (Phase 1); 'grammar' is a
 *  recognition-style review of a sentence PATTERN (plain romanization, no pronunciation). */
export type CardType = 'recognition' | 'production' | 'grammar';

export const CARD_TYPES: readonly CardType[] = ['recognition', 'production', 'grammar'];

export interface Card {
  id: string;
  level: Level;
  /** Which vocabulary track this card belongs to (see {@link Curriculum}). */
  curriculum: Curriculum;
  /** The Korean headword (Hangul). On a grammar card, its pattern ("-(으)ㄴ (kata sifat + N)"). */
  headword: string;
  /**
   * The headword for an English-language learner; the server writes it over `headword` on an English request
   * (contentLang.ts). A grammar card's pattern with its grammar terms in English ("-(으)ㄴ (adjective + N)", derived:
   * services/api src/grammar/patternEn.ts), or a Produksi answer's neutral variant where the original casts the
   * learner as Indonesian (cards.headword_en, migration 0062). Absent otherwise. The card's identity is its `id`,
   * never the headword shown.
   */
  headwordEn?: string;
  /** The romanization of a Produksi answer's variant (cards.reading_en, 0062); written over `reading` on English. */
  readingEn?: string;
  /** A Tata bahasa example's neutral variant (cards.example_hangul_en, 0062); written over `exampleHangul` on English. */
  exampleHangulEn?: string;
  /** Its romanization (cards.example_reading_en, 0062); written over `exampleReading` on English. */
  exampleReadingEn?: string;
  /**
   * Homograph discriminator (Krdict 어깨번호 superscript number); 0 for the default/only
   * sense entry. Part of the natural key — two cards may share a headword.
   */
  supNo: number;
  /** Hanja origin form for display (e.g. "學校" for 학교), or null for native/loan words. */
  hanja: string | null;
  /** Revised Romanization of the headword, e.g. "hakgyo". */
  reading: string;
  /** Part of speech (Krdict category), or null when not classified. */
  pos: string | null;
  /**
   * Short gloss shown on the answer side — in the REQUEST's language: the server swaps in
   * {@link glossEn} on an English request when there is one (services/api src/contentLang.ts), so
   * a screen always renders `gloss` and never picks a language itself.
   */
  gloss: string;
  /**
   * Krdict's English gloss line (cards.gloss_en, migration 0025), or null/absent when there is
   * none (a user-authored card, a pattern card, a seed run before 0025). Optional on the wire.
   */
  glossEn?: string | null;
  /**
   * Audio filename, e.g. "kor-학교.mp3". Homographs are homophones and share one file.
   * Resolved to a CDN/Storage URL at serve time.
   */
  audioRef: string | null;
  cardType: CardType;
  /**
   * Position of the word within its level in the source frequency order
   * (0 = most frequent), or null when unranked. Drives new-card introduction ordering — §7.
   */
  freqRank: number | null;
  /**
   * Owning account for a user-authored card, or null for global seeded content (§6).
   */
  ownerId: string | null;
  /**
   * Production-deck prompt (the Indonesian instruction shown as the card front for production
   * cards). Null for recognition cards. User-authored (design §6).
   */
  prompt: string | null;
  /** Optional example sentence shown on the answer side; null when not provided. */
  exampleHangul: string | null;
  exampleReading: string | null;
  exampleGloss: string | null;
}
