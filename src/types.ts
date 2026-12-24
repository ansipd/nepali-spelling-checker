export type PartOfSpeech =
  | 'PRON'
  | 'NOUN'
  | 'PROPN'
  | 'VERB'
  | 'ADJ'
  | 'ADV'
  | 'POSTP'
  | 'PART';

export type WordOrigin = 'tatsam' | 'tadbhav' | 'deshaj' | 'agantuk' | 'custom';

export type StandardsProfile = 'official-2075' | 'academic' | 'relaxed';

export type InputMode = 'auto' | 'unicode' | 'mpp' | 'phonetic';

export type LicenseType = 'MIT' | 'MPL-2.0' | 'GPL-3.0';

export type IssueKind =
  | 'spelling'
  | 'context'
  | 'padyog'
  | 'grammar'
  | 'romanized'
  | 'mpp'
  | 'punctuation'
  | 'style';

export type ErrorChannel =
  | 'orthographic'
  | 'mpp-shift'
  | 'phonetic-roman'
  | 'real-word'
  | 'official-rule'
  | 'grammar'
  | 'hygiene';

export type PhraseRuleCategory =
  | 'padyog'
  | 'padbiyog'
  | 'honorific'
  | 'agreement'
  | 'real-word'
  | 'panchama'
  | 'conjunct'
  | 'agantuk'
  | 'punctuation'
  | 'unicode';

export type KeyRole =
  | 'vowel'
  | 'consonant'
  | 'halanta'
  | 'purna-biram'
  | 'zwj'
  | 'zwnj'
  | 'digit'
  | 'symbol'
  | 'modifier';

export interface LexiconEntry {
  id: string;
  word: string;
  romanized: string[];
  flags: string;
  pos: PartOfSpeech;
  origin: WordOrigin;
  meaning: string;
  officialNote?: string;
}

export interface AffixRuleItem {
  strip: string;
  add: string;
  condition: string;
  label: string;
  derivedPos?: PartOfSpeech;
}

export interface AffixGroup {
  flag: string;
  type: 'SFX' | 'PFX';
  crossProduct: boolean;
  label: string;
  rules: AffixRuleItem[];
}

export interface PhraseRule {
  id: string;
  name: string;
  category: PhraseRuleCategory;
  profiles: StandardsProfile[];
  /** Literal phrase match OR regex pattern when isRegex is true */
  pattern: string;
  isRegex?: boolean;
  replacement: string;
  explanation: string;
  nepaliNote: string;
  enabled: boolean;
  issueKind: IssueKind;
  channel: ErrorChannel;
  standardRef: string;
}

export interface ConfusionRule {
  id: string;
  wrong: string;
  correct: string;
  channel: ErrorChannel;
  weight: number;
  category: string;
  explanation: string;
  profiles?: StandardsProfile[];
}

export interface NGramModel {
  unigrams: Record<string, number>;
  bigrams: Record<string, number>;
  trigrams: Record<string, number>;
  totalTokens: number;
  corpusLabel: string;
  updatedAt: string;
}

export interface MPPKeyEntry {
  key: string;
  normal: string;
  shift: string;
  matra?: string;
  shiftMatra?: string;
  role: KeyRole;
  shiftRole?: KeyRole;
  note?: string;
}

export interface MPPKeymapProfile {
  id: string;
  name: string;
  description: string;
  entries: MPPKeyEntry[];
}

export interface Suggestion {
  text: string;
  reason: string;
  confidence: number;
  channel: ErrorChannel;
  romanizedEquivalent?: string;
}

export interface Issue {
  id: string;
  start: number;
  end: number;
  text: string;
  kind: IssueKind;
  channel: ErrorChannel;
  title: string;
  explanation: string;
  standardRef?: string;
  suggestions: Suggestion[];
  canAddToDictionary: boolean;
  ruleId?: string;
}

export interface WorkspacePreferences {
  inputMode: InputMode;
  activeKeymapId: string;
  profile: StandardsProfile;
  enableContextModel: boolean;
  enablePhraseRules: boolean;
  theme: 'light' | 'dark';
  license: LicenseType;
  ignoredWords: string[];
}

export interface WorkspaceState {
  lexicon: LexiconEntry[];
  affixes: AffixGroup[];
  phraseRules: PhraseRule[];
  confusionRules: ConfusionRule[];
  keymaps: MPPKeymapProfile[];
  ngrams: NGramModel;
  preferences: WorkspacePreferences;
}

export type ScriptKind = 'devanagari' | 'mpp-raw' | 'phonetic-roman' | 'english' | 'punct' | 'space';

export interface DocumentAudit {
  wordCount: number;
  devanagariCount: number;
  romanizedCount: number;
  mppRawCount: number;
  spellingIssues: number;
  contextIssues: number;
  padyogIssues: number;
  grammarIssues: number;
  conversionIssues: number;
  hygieneIssues: number;
}
