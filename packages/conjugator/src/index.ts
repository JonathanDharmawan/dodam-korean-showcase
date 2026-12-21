/**
 * @dodam/conjugator — the single authority for every Korean form Dodam grades,
 * displays, or teaches. Clean-room build; dongsa/koreanverb.app is AGPL and is
 * used ONLY as a black-box test oracle (never read, embedded, or ported).
 */

export { conjugate } from './conjugate.js';
export { nonFinite } from './nonfinite.js';
export { reverse } from './reverse.js';
export type { ReverseAnalysis, ReverseCell } from './reverse.js';
export { compose } from './compose.js';
export type { AuxConstructionId, ComposeCell, ComposedConjugation } from './compose.js';
export {
  cumulativeBudgets,
  drillAudioRef,
  drillPrompt,
  finalSound,
  finalsSoundAlike,
  fitsBudget,
  jamoMisses,
  soundAlike,
  vowelsSoundAlike,
} from './hangulCourse.js';
export type { JamoBudget, JamoMiss, JamoSlot, JamoUnlocks } from './hangulCourse.js';
export { isSpelledAsSaid, pronounce, soundStream, SOUND_RULES } from './soundRules.js';
export type { Pronunciation, SoundChange, SoundRule, SoundRuleId } from './soundRules.js';
export { classifyRegister } from './registerGrader.js';
export { classifyMiss } from './missClassifier.js';
export { gradeDictation, substitutionCost } from './dikteDiff.js';
export type { DikteResult, SpacingVerdict, SyllableVerdict } from './dikteDiff.js';
export type { MissClass, MissVerdict } from './missClassifier.js';
export type { RegisterVerdict } from './registerGrader.js';
export { parseLemma } from './stem.js';
export { LEXICAL_HONORIFICS } from './honorific.js';
export { SLOT_TO_CELL } from './types.js';
export type {
  Cell,
  CellRegister,
  Conjugation,
  DerivationStep,
  IrregularClass,
  NonFiniteConjugation,
  NonFiniteId,
  Pos,
  Register,
  SentenceType,
  Slot,
  Tense,
} from './types.js';
