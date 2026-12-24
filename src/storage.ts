import {DEFAULT_AFFIXES} from './data/defaultAffixes';
import {DEFAULT_KEYMAPS} from './data/defaultKeymaps';
import {DEFAULT_LEXICON} from './data/defaultLexicon';
import {DEFAULT_NGRAMS} from './data/defaultNgrams';
import {DEFAULT_CONFUSION_RULES, DEFAULT_PHRASE_RULES} from './data/defaultRules';
import {LexiconEntry, PartOfSpeech, WordOrigin, WorkspaceState} from './types';

const STORAGE_KEY = 'nepspell_offline_workspace_v1';

export function createDefaultWorkspace(): WorkspaceState {
  return {
    lexicon: DEFAULT_LEXICON,
    affixes: DEFAULT_AFFIXES,
    phraseRules: DEFAULT_PHRASE_RULES,
    confusionRules: DEFAULT_CONFUSION_RULES,
    keymaps: DEFAULT_KEYMAPS,
    ngrams: DEFAULT_NGRAMS,
    preferences: {
      inputMode: 'auto',
      activeKeymapId: 'mpp-classic',
      profile: 'official-2075',
      enableContextModel: true,
      enablePhraseRules: true,
      theme: 'light',
      license: 'MPL-2.0',
      ignoredWords: [],
    },
  };
}

export function loadWorkspace(): WorkspaceState {
  if (typeof window === 'undefined') return createDefaultWorkspace();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultWorkspace();
    const parsed = JSON.parse(raw) as Partial<WorkspaceState>;
    const defaults = createDefaultWorkspace();
    return {
      lexicon: Array.isArray(parsed.lexicon) && parsed.lexicon.length > 0 ? parsed.lexicon : defaults.lexicon,
      affixes: Array.isArray(parsed.affixes) && parsed.affixes.length > 0 ? parsed.affixes : defaults.affixes,
      phraseRules:
        Array.isArray(parsed.phraseRules) && parsed.phraseRules.length > 0
          ? parsed.phraseRules
          : defaults.phraseRules,
      confusionRules:
        Array.isArray(parsed.confusionRules) && parsed.confusionRules.length > 0
          ? parsed.confusionRules
          : defaults.confusionRules,
      keymaps: Array.isArray(parsed.keymaps) && parsed.keymaps.length > 0 ? parsed.keymaps : defaults.keymaps,
      ngrams: parsed.ngrams && parsed.ngrams.unigrams ? parsed.ngrams : defaults.ngrams,
      preferences: {
        ...defaults.preferences,
        ...(parsed.preferences ?? {}),
      },
    };
  } catch {
    return createDefaultWorkspace();
  }
}

export function saveWorkspace(state: WorkspaceState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Handle storage quota silently
  }
}

export function clearWorkspace(): WorkspaceState {
  if (typeof window !== 'undefined') {
    window.localStorage.removeItem(STORAGE_KEY);
  }
  return createDefaultWorkspace();
}

export interface ImportedDictionaryResult {
  entries: LexiconEntry[];
  duplicatesSkipped: number;
  invalidLines: number;
}

/**
 * Offline bulk parser supporting Hunspell .dic, plain .txt, .csv, and .json lexicon formats.
 */
export function parseImportedDictionary(
  content: string,
  filename: string,
  existingWords: Set<string>,
): ImportedDictionaryResult {
  const entries: LexiconEntry[] = [];
  const seen = new Set(existingWords);
  let duplicatesSkipped = 0;
  let invalidLines = 0;

  const lowerName = filename.toLowerCase();

  if (lowerName.endsWith('.json')) {
    const parsed = JSON.parse(content);
    const list: unknown[] = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.lexicon)
        ? parsed.lexicon
        : [];
    for (const item of list) {
      if (typeof item === 'string') {
        const w = item.trim().normalize('NFC');
        if (!w) continue;
        if (seen.has(w)) {
          duplicatesSkipped++;
          continue;
        }
        seen.add(w);
        entries.push({
          id: `imp-${Date.now()}-${entries.length}`,
          word: w,
          romanized: [],
          flags: 'K',
          pos: 'NOUN',
          origin: 'custom',
          meaning: 'Imported entry',
        });
      } else if (item && typeof item === 'object' && 'word' in item) {
        const obj = item as Partial<LexiconEntry>;
        const w = String(obj.word ?? '').trim().normalize('NFC');
        if (!w) {
          invalidLines++;
          continue;
        }
        if (seen.has(w)) {
          duplicatesSkipped++;
          continue;
        }
        seen.add(w);
        entries.push({
          id: obj.id || `imp-${Date.now()}-${entries.length}`,
          word: w,
          romanized: Array.isArray(obj.romanized) ? obj.romanized : [],
          flags: typeof obj.flags === 'string' ? obj.flags : 'K',
          pos: (obj.pos as PartOfSpeech) || 'NOUN',
          origin: (obj.origin as WordOrigin) || 'custom',
          meaning: obj.meaning || 'Imported entry',
          officialNote: obj.officialNote,
        });
      }
    }
    return {entries, duplicatesSkipped, invalidLines};
  }

  const lines = content.split(/\r?\n/);
  const isDic = lowerName.endsWith('.dic');

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) return;
    if (isDic && idx === 0 && /^\d+$/.test(line)) return;

    if (lowerName.endsWith('.csv')) {
      if (idx === 0 && /word/i.test(line)) return;
      const cols = line.split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
      const w = (cols[0] ?? '').normalize('NFC');
      if (!w) {
        invalidLines++;
        return;
      }
      if (seen.has(w)) {
        duplicatesSkipped++;
        return;
      }
      seen.add(w);
      entries.push({
        id: `imp-${Date.now()}-${entries.length}`,
        word: w,
        romanized: cols[1] ? cols[1].split(';').map((s) => s.trim()).filter(Boolean) : [],
        flags: cols[2] || 'K',
        pos: (cols[3] as PartOfSpeech) || 'NOUN',
        origin: (cols[4] as WordOrigin) || 'custom',
        meaning: cols[5] || 'Imported CSV entry',
      });
      return;
    }

    // .dic or .txt
    const [wordPart, flagsPart] = line.split('/');
    const w = wordPart.trim().normalize('NFC');
    if (!w || /\s/.test(w)) {
      invalidLines++;
      return;
    }
    if (seen.has(w)) {
      duplicatesSkipped++;
      return;
    }
    seen.add(w);
    entries.push({
      id: `imp-${Date.now()}-${entries.length}`,
      word: w,
      romanized: [],
      flags: (flagsPart ?? 'K').trim(),
      pos: 'NOUN',
      origin: 'custom',
      meaning: isDic ? 'Imported Hunspell entry' : 'Imported word',
    });
  });

  return {entries, duplicatesSkipped, invalidLines};
}
