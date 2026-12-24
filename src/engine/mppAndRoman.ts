import {LexiconEntry, MPPKeyEntry, MPPKeymapProfile, ScriptKind} from '../types';

const DEVANAGARI_CONSONANTS = /[\u0915-\u0939\u0958-\u095F]$/;

export function isDevanagariChar(ch: string): boolean {
  return /[\u0900-\u097F]/.test(ch);
}

export function isDevanagariWord(word: string): boolean {
  return /[\u0900-\u097F]/.test(word) && !/[a-zA-Z]/.test(word);
}

function buildKeyLookup(keymap: MPPKeymapProfile): Map<string, {entry: MPPKeyEntry; shifted: boolean}> {
  const map = new Map<string, {entry: MPPKeyEntry; shifted: boolean}>();
  for (const entry of keymap.entries) {
    map.set(entry.key, {entry, shifted: false});
    const upper = entry.key.toUpperCase();
    if (upper !== entry.key) {
      map.set(upper, {entry, shifted: true});
    }
  }
  return map;
}

/**
 * Stateful 1-to-1 MPP Nepali Romanized keystroke decoder.
 * Correctly attaches dependent vowel matras after consonants while preserving
 * halanta (/), ZWJ (=), ZWNJ (+), and Purna Biram (.).
 */
export function decodeMPPString(raw: string, keymap: MPPKeymapProfile): string {
  const lookup = buildKeyLookup(keymap);
  let out = '';

  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    const hit = lookup.get(ch);
    if (!hit) {
      out += ch;
      continue;
    }

    const {entry, shifted} = hit;
    const role = shifted ? entry.shiftRole ?? entry.role : entry.role;
    const base = shifted ? entry.shift : entry.normal;
    const matra = shifted ? entry.shiftMatra : entry.matra;

    if (role === 'vowel') {
      const prevConsonant = DEVANAGARI_CONSONANTS.test(out);
      if (prevConsonant) {
        if (matra !== undefined) {
          out += matra;
        } else {
          out += base;
        }
      } else {
        out += base;
      }
    } else {
      out += base;
    }
  }

  return out.normalize('NFC');
}

/**
 * Apply a single MPP key press at the end of a string prefix, returning the inserted output.
 */
export function applySingleMPPKey(
  prefix: string,
  key: string,
  shifted: boolean,
  keymap: MPPKeymapProfile,
): string {
  const entry = keymap.entries.find((e) => e.key.toLowerCase() === key.toLowerCase());
  if (!entry) return shifted ? key.toUpperCase() : key;

  const role = shifted ? entry.shiftRole ?? entry.role : entry.role;
  const base = shifted ? entry.shift : entry.normal;
  const matra = shifted ? entry.shiftMatra : entry.matra;

  if (role === 'vowel' && DEVANAGARI_CONSONANTS.test(prefix)) {
    return matra !== undefined ? matra : base;
  }
  return base;
}

// Multi-character Phonetic Roman → Devanagari syllable transliterator (popular web/SMS typing)
const PHONETIC_CONSONANTS: Array<[string, string]> = [
  ['chh', 'छ'],
  ['ksh', 'क्ष'],
  ['gyn', 'ज्ञ'],
  ['gy', 'ज्ञ'],
  ['kh', 'ख'],
  ['gh', 'घ'],
  ['ng', 'ङ'],
  ['ch', 'च'],
  ['jh', 'झ'],
  ['ny', 'ञ'],
  ['Th', 'ठ'],
  ['Dh', 'ढ'],
  ['th', 'थ'],
  ['dh', 'ध'],
  ['ph', 'फ'],
  ['bh', 'भ'],
  ['sh', 'श'],
  ['Sh', 'ष'],
  ['S', 'ष'],
  ['T', 'ट'],
  ['D', 'ड'],
  ['N', 'ण'],
  ['k', 'क'],
  ['g', 'ग'],
  ['c', 'च'],
  ['j', 'ज'],
  ['t', 'त'],
  ['d', 'द'],
  ['n', 'न'],
  ['p', 'प'],
  ['f', 'फ'],
  ['b', 'ब'],
  ['m', 'म'],
  ['y', 'य'],
  ['r', 'र'],
  ['l', 'ल'],
  ['v', 'व'],
  ['w', 'व'],
  ['s', 'स'],
  ['h', 'ह'],
  ['x', 'क्ष'],
  ['q', 'क'],
  ['z', 'ज'],
];

const PHONETIC_VOWELS: Array<[string, string, string]> = [
  ['aa', 'आ', 'ा'],
  ['A', 'आ', 'ा'],
  ['ai', 'ऐ', 'ै'],
  ['au', 'औ', 'ौ'],
  ['ee', 'ई', 'ी'],
  ['ii', 'ई', 'ी'],
  ['I', 'ई', 'ी'],
  ['oo', 'ऊ', 'ू'],
  ['uu', 'ऊ', 'ू'],
  ['U', 'ऊ', 'ू'],
  ['ri', 'ऋ', 'ृ'],
  ['a', 'अ', ''],
  ['i', 'इ', 'ि'],
  ['u', 'उ', 'ु'],
  ['e', 'ए', 'े'],
  ['o', 'ओ', 'ो'],
];

function matchTable<T extends [string, ...unknown[]]>(input: string, pos: number, table: T[]): T | null {
  for (const row of table) {
    const token = row[0];
    if (input.startsWith(token, pos)) {
      return row;
    }
  }
  return null;
}

export function transliteratePhoneticRoman(raw: string, lexiconLookup?: Map<string, string>): string {
  const lower = raw.toLowerCase();
  if (lexiconLookup && lexiconLookup.has(lower)) {
    return lexiconLookup.get(lower)!;
  }

  let out = '';
  let i = 0;

  while (i < raw.length) {
    const ch = raw[i];
    if (ch === '\\') {
      out += '्';
      i++;
      continue;
    }
    if (ch === '*') {
      out += 'ँ';
      i++;
      continue;
    }
    if (ch === 'M') {
      out += 'ं';
      i++;
      continue;
    }
    if (ch === '.') {
      out += '।';
      i++;
      continue;
    }

    const cons = matchTable(raw, i, PHONETIC_CONSONANTS) || matchTable(lower, i, PHONETIC_CONSONANTS);
    if (cons) {
      out += cons[1];
      i += cons[0].length;

      // Peek for vowel following consonant
      const vow = matchTable(raw, i, PHONETIC_VOWELS) || matchTable(lower, i, PHONETIC_VOWELS);
      if (vow) {
        out += vow[2];
        i += vow[0].length;
      } else {
        // Peek for another consonant → join with halanta (unless end of word)
        const nextCons = matchTable(raw, i, PHONETIC_CONSONANTS) || matchTable(lower, i, PHONETIC_CONSONANTS);
        if (nextCons && i < raw.length) {
          out += '्';
        }
      }
      continue;
    }

    const vow = matchTable(raw, i, PHONETIC_VOWELS) || matchTable(lower, i, PHONETIC_VOWELS);
    if (vow) {
      out += vow[1];
      i += vow[0].length;
      continue;
    }

    out += ch;
    i++;
  }

  return out.normalize('NFC');
}

export function buildRomanLexiconMap(lexicon: LexiconEntry[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const entry of lexicon) {
    for (const r of entry.romanized) {
      const key = r.trim().toLowerCase();
      if (key && !map.has(key)) {
        map.set(key, entry.word.normalize('NFC'));
      }
    }
  }
  return map;
}

const COMMON_ENGLISH_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'have', 'are', 'was',
  'were', 'not', 'but', 'you', 'your', 'can', 'will', 'all', 'about', 'http',
  'https', 'www', 'com', 'org', 'pdf', 'zip', 'json', 'xml', 'csv', 'txt',
  'app', 'api', 'cli', 'os', 'windows', 'macos', 'linux', 'android', 'ios',
  'chrome', 'edge', 'firefox', 'vscode', 'hunspell', 'nepspell', 'unicode',
]);

/**
 * Heuristic detector separating Devanagari Unicode, mistyped MPP raw keystrokes,
 * everyday Phonetic Roman Nepali, and genuine English words.
 */
export function detectTokenScript(
  token: string,
  romanLexiconMap: Map<string, string>,
  keymap: MPPKeymapProfile,
): ScriptKind {
  if (!token.trim()) return 'space';
  if (/^[।॥?!,;:"'()\[\]{}–—\-]+$/.test(token)) return 'punct';
  if (isDevanagariWord(token)) return 'devanagari';
  if (!/[a-zA-Z]/.test(token)) return 'punct';

  const lower = token.toLowerCase();
  if (COMMON_ENGLISH_WORDS.has(lower)) return 'english';

  // Strong MPP raw-keystroke signals:
  // Contains '/' or '\\' inside a Latin token, or mid-word uppercase vowels/consonants
  // typical of Shift+A/I/U/B/S/Z/M in MPP Nepali Romanized (e.g., nepAl, srkArle, BAsA, vid/yAly, tpAI\)
  const hasMPPSymbol = /[a-zA-Z][\/\\][a-zA-Z]|[a-zA-Z]\\$/.test(token);
  const hasInternalMPPCaps =
    /[a-z][AIUEOBGCTDJNPZSM]/.test(token) ||
    /^[BZSM][a-z]*[A-Z]/.test(token) ||
    /^[a-zA-Z]+[M\\]$/.test(token);
  const hasClusterWithoutVowels =
    token.length >= 4 && !/[aeiouAEIOU]/.test(token) && /^[a-zA-Z\/\\]+$/.test(token);
  const startsWithMPPCluster =
    !romanLexiconMap.has(lower) &&
    /^(nm|sr|gr|pr|kr|br|tr|dr|kl|gl|pl|bl|kS|Z)/.test(token) &&
    /^[bcdfghjklmnpqrstvwxzBCDFGHJKLMNPQRSTVWXZ]{3}/.test(token) &&
    /^[a-zA-Z\/\\]+$/.test(token);

  if (hasMPPSymbol || hasInternalMPPCaps || hasClusterWithoutVowels || startsWithMPPCluster) {
    // Confirm decoding actually yields Devanagari characters
    const decoded = decodeMPPString(token, keymap);
    if (/[\u0900-\u097F]/.test(decoded)) {
      return 'mpp-raw';
    }
  }

  // Exact or near phonetic Nepali word
  if (romanLexiconMap.has(lower)) return 'phonetic-roman';

  // Nepali phonetic suffix heuristics
  if (
    /(garnu|parcha|parchha|hunchha|huncha|thiyo|bhaeko|gareko|gayo|aayo|ko|le|lai|bata|haru|sarkar|nepal|bhasha|shiksha|vidya|bidya|tapai|hamro|desh|kanun|samvidhan)$/.test(
      lower,
    ) &&
    token.length >= 3
  ) {
    return 'phonetic-roman';
  }

  return 'english';
}

export function convertAllToUnicode(
  text: string,
  mode: 'auto' | 'mpp' | 'phonetic',
  keymap: MPPKeymapProfile,
  romanLexiconMap: Map<string, string>,
): string {
  const parts = text.split(/(\s+)/);
  let prevWasNepali = false;
  return parts
    .map((part) => {
      if (!part || /^\s+$/.test(part)) return part;
      // Preserve trailing punctuation cleanly
      const match = part.match(/^([("'\[{]*)([\s\S]*?)([।॥?!,;:"')\]}\.]*)$/);
      if (!match) return part;
      const [, lead, core, trail] = match;
      if (!core) return part;
      if (isDevanagariWord(core)) {
        prevWasNepali = true;
        return lead + core.normalize('NFC') + (trail === '.' ? '।' : trail);
      }

      if (mode === 'mpp') {
        const decoded = decodeMPPString(core, keymap);
        const mappedTrail = trail === '.' ? '।' : trail;
        prevWasNepali = true;
        return lead + decoded + mappedTrail;
      }

      if (mode === 'phonetic') {
        const script = detectTokenScript(core, romanLexiconMap, keymap);
        if (script === 'english' && !romanLexiconMap.has(core.toLowerCase())) {
          prevWasNepali = false;
          return part;
        }
        const conv = transliteratePhoneticRoman(core, romanLexiconMap);
        prevWasNepali = true;
        return lead + conv + (trail === '.' ? '।' : trail);
      }

      // auto mode
      const script = detectTokenScript(core, romanLexiconMap, keymap);
      if (script === 'mpp-raw' || (core === 'r' && prevWasNepali)) {
        prevWasNepali = true;
        return lead + decodeMPPString(core, keymap) + (trail === '.' ? '।' : trail);
      }
      if (script === 'phonetic-roman') {
        prevWasNepali = true;
        return lead + transliteratePhoneticRoman(core, romanLexiconMap) + (trail === '.' ? '।' : trail);
      }
      prevWasNepali = false;
      return part;
    })
    .join('')
    .normalize('NFC');
}
