import {AffixGroup, LexiconEntry, PartOfSpeech} from '../types';

export interface StemAnalysis {
  surface: string;
  root: string;
  pos: PartOfSpeech;
  affixes: string[];
  origin: LexiconEntry['origin'];
}

export interface CompiledMorphology {
  exactWords: Set<string>;
  wordToMeta: Map<string, StemAnalysis>;
  roots: LexiconEntry[];
}

function matchesCondition(word: string, condition: string): boolean {
  if (!condition || condition === '.') return true;
  try {
    return new RegExp(condition, 'u').test(word);
  } catch {
    return true;
  }
}

export function expandRootWithAffixes(
  entry: LexiconEntry,
  affixes: AffixGroup[],
): Array<{surface: string; pos: PartOfSpeech; affixLabel: string}> {
  const results: Array<{surface: string; pos: PartOfSpeech; affixLabel: string}> = [];
  const base = entry.word.normalize('NFC');
  const flagSet = new Set(entry.flags.split(''));

  const appliedGroups = affixes.filter((g) => flagSet.has(g.flag));

  for (const group of appliedGroups) {
    for (const rule of group.rules) {
      if (!matchesCondition(base, rule.condition)) continue;

      if (group.type === 'SFX') {
        let stem = base;
        if (rule.strip && rule.strip !== '0') {
          if (!base.endsWith(rule.strip)) continue;
          stem = base.slice(0, base.length - rule.strip.length);
        }
        const surface = (stem + rule.add).normalize('NFC');
        results.push({
          surface,
          pos: rule.derivedPos ?? entry.pos,
          affixLabel: `${group.flag}: ${rule.label}`,
        });
      } else {
        let stem = base;
        if (rule.strip && rule.strip !== '0') {
          if (!base.startsWith(rule.strip)) continue;
          stem = base.slice(rule.strip.length);
        }
        const surface = (rule.add + stem).normalize('NFC');
        results.push({
          surface,
          pos: rule.derivedPos ?? entry.pos,
          affixLabel: `${group.flag}: ${rule.label}`,
        });
      }
    }
  }

  return results;
}

export function compileMorphology(
  lexicon: LexiconEntry[],
  affixes: AffixGroup[],
): CompiledMorphology {
  const exactWords = new Set<string>();
  const wordToMeta = new Map<string, StemAnalysis>();

  for (const entry of lexicon) {
    const word = entry.word.normalize('NFC');
    exactWords.add(word);
    wordToMeta.set(word, {
      surface: word,
      root: word,
      pos: entry.pos,
      affixes: [],
      origin: entry.origin,
    });

    const forms = expandRootWithAffixes(entry, affixes);
    for (const form of forms) {
      exactWords.add(form.surface);
      if (!wordToMeta.has(form.surface)) {
        wordToMeta.set(form.surface, {
          surface: form.surface,
          root: word,
          pos: form.pos,
          affixes: [form.affixLabel],
          origin: entry.origin,
        });
      }
    }
  }

  return {exactWords, wordToMeta, roots: lexicon};
}

const INVERSE_CASE_SUFFIXES = [
  'हरूसँग',
  'हरूबाट',
  'हरूलाई',
  'हरूले',
  'हरूको',
  'हरूका',
  'हरूकी',
  'हरूमा',
  'हरू',
  'द्वारा',
  'अनुसार',
  'लाई',
  'बाट',
  'देखि',
  'बाहिर',
  'भित्र',
  'माथि',
  'मुनि',
  'सँग',
  'सित',
  'सम्म',
  'तर्फ',
  'तिर',
  'ले',
  'को',
  'का',
  'की',
  'मा',
];

/**
 * Inverse stemmer (inspired by Bal & Shrestha PAN Localization morphological analyzer):
 * Decomposes unknown inflected Nepali surface words into candidate root + case/plural suffix.
 */
export function inverseStem(word: string, morphology: CompiledMorphology): StemAnalysis | null {
  const clean = word.normalize('NFC');
  if (morphology.wordToMeta.has(clean)) {
    return morphology.wordToMeta.get(clean)!;
  }

  for (const suffix of INVERSE_CASE_SUFFIXES) {
    if (clean.endsWith(suffix) && clean.length > suffix.length + 1) {
      const stem = clean.slice(0, clean.length - suffix.length);
      if (morphology.exactWords.has(stem)) {
        const meta = morphology.wordToMeta.get(stem);
        return {
          surface: clean,
          root: meta?.root ?? stem,
          pos: meta?.pos ?? 'NOUN',
          affixes: [`-${suffix}`],
          origin: meta?.origin ?? 'custom',
        };
      }
    }
  }

  return null;
}
