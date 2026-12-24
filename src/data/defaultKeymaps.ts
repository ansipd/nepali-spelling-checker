import {MPPKeymapProfile} from '../types';

export const DEFAULT_KEYMAPS: MPPKeymapProfile[] = [
  {
    id: 'mpp-classic',
    name: 'MPP Nepali Romanized (Classic)',
    description:
      'Standard 1-to-1 physical QWERTY mapping modeled on Madan Puraskar Pustakalaya (MPP) Nepali Romanized layouts. Editable below to match your exact Windows/macOS/Linux installer.',
    entries: [
      // Vowels & Matras
      {key: 'a', normal: 'अ', shift: 'आ', matra: '', shiftMatra: 'ा', role: 'vowel', shiftRole: 'vowel', note: 'Inherent vowel / aa matra (ा)'},
      {key: 'i', normal: 'इ', shift: 'ई', matra: 'ि', shiftMatra: 'ी', role: 'vowel', shiftRole: 'vowel', note: 'Hraswa इ (ि) / Dirgha ई (ी)'},
      {key: 'u', normal: 'उ', shift: 'ऊ', matra: 'ु', shiftMatra: 'ू', role: 'vowel', shiftRole: 'vowel', note: 'Hraswa उ (ु) / Dirgha ऊ (ू)'},
      {key: 'e', normal: 'ए', shift: 'ऐ', matra: 'े', shiftMatra: 'ै', role: 'vowel', shiftRole: 'vowel', note: 'ए (े) / ऐ (ै)'},
      {key: 'o', normal: 'ओ', shift: 'औ', matra: 'ो', shiftMatra: 'ौ', role: 'vowel', shiftRole: 'vowel', note: 'ओ (ो) / औ (ौ)'},
      {key: 'f', normal: 'ऊ', shift: 'उ', matra: 'ू', shiftMatra: 'ु', role: 'vowel', shiftRole: 'vowel', note: 'Long/short u quick key in MPP'},
      {key: 'w', normal: 'ौ', shift: 'औ', matra: 'ौ', shiftMatra: 'ौ', role: 'vowel', shiftRole: 'vowel', note: 'au matra / independent औ'},

      // Consonants
      {key: 'k', normal: 'क', shift: 'ख', role: 'consonant', shiftRole: 'consonant'},
      {key: 'g', normal: 'ग', shift: 'घ', role: 'consonant', shiftRole: 'consonant'},
      {key: 'z', normal: 'ङ', shift: 'श', role: 'consonant', shiftRole: 'consonant', note: 'Velar nasal / palatal sha'},
      {key: 'c', normal: 'च', shift: 'छ', role: 'consonant', shiftRole: 'consonant'},
      {key: 'j', normal: 'ज', shift: 'झ', role: 'consonant', shiftRole: 'consonant'},
      {key: 'y', normal: 'य', shift: 'ञ', role: 'consonant', shiftRole: 'consonant'},
      {key: 'q', normal: 'ट', shift: 'ठ', role: 'consonant', shiftRole: 'consonant', note: 'Retroflex Ta / Tha'},
      {key: 'x', normal: 'ड', shift: 'ढ', role: 'consonant', shiftRole: 'consonant', note: 'Retroflex Da / Dha'},
      {key: 't', normal: 'त', shift: 'थ', role: 'consonant', shiftRole: 'consonant', note: 'Dental Ta / Tha'},
      {key: 'd', normal: 'द', shift: 'ध', role: 'consonant', shiftRole: 'consonant', note: 'Dental Da / Dha'},
      {key: 'n', normal: 'न', shift: 'ण', role: 'consonant', shiftRole: 'consonant', note: 'Dental न / Retroflex ण'},
      {key: 'p', normal: 'प', shift: 'फ', role: 'consonant', shiftRole: 'consonant'},
      {key: 'b', normal: 'ब', shift: 'भ', role: 'consonant', shiftRole: 'consonant'},
      {key: 'm', normal: 'म', shift: 'ं', role: 'consonant', shiftRole: 'modifier', note: 'म / Anusvara (ं)'},
      {key: 'r', normal: 'र', shift: 'ऋ', shiftMatra: 'ृ', role: 'consonant', shiftRole: 'vowel', note: 'र / vocalic ऋ (ृ)'},
      {key: 'l', normal: 'ल', shift: 'ळ', role: 'consonant', shiftRole: 'consonant'},
      {key: 'v', normal: 'व', shift: 'ॐ', role: 'consonant', shiftRole: 'symbol', note: 'व / Om'},
      {key: 's', normal: 'स', shift: 'ष', role: 'consonant', shiftRole: 'consonant', note: 'Dental स / Murdhanya ष'},
      {key: 'h', normal: 'ह', shift: 'ः', role: 'consonant', shiftRole: 'modifier', note: 'ह / Visarga (ः)'},

      // Controls & Punctuation
      {key: '/', normal: '्', shift: '?', role: 'halanta', shiftRole: 'symbol', note: 'Halanta (virama) ्'},
      {key: '.', normal: '।', shift: '॥', role: 'purna-biram', shiftRole: 'symbol', note: 'Purna Biram । / Double Danda ॥'},
      {key: '=', normal: '\u200D', shift: '+', role: 'zwj', shiftRole: 'zwnj', note: 'ZWJ (=) forces conjunct / half-form'},
      {key: '+', normal: '\u200C', shift: '\u200C', role: 'zwnj', shiftRole: 'zwnj', note: 'ZWNJ breaks ligature'},
      {key: '\\', normal: 'ँ', shift: '|', role: 'modifier', shiftRole: 'purna-biram', note: 'Chandrabindu ँ'},
      {key: '`', normal: 'ँ', shift: '~', role: 'modifier', shiftRole: 'symbol', note: 'Alternate Chandrabindu ँ'},

      // Nepali Digits
      {key: '0', normal: '०', shift: ')', role: 'digit', shiftRole: 'symbol'},
      {key: '1', normal: '१', shift: '!', role: 'digit', shiftRole: 'symbol'},
      {key: '2', normal: '२', shift: '@', role: 'digit', shiftRole: 'symbol'},
      {key: '3', normal: '३', shift: '#', role: 'digit', shiftRole: 'symbol'},
      {key: '4', normal: '४', shift: '$', role: 'digit', shiftRole: 'symbol'},
      {key: '5', normal: '५', shift: '%', role: 'digit', shiftRole: 'symbol'},
      {key: '6', normal: '६', shift: '^', role: 'digit', shiftRole: 'symbol'},
      {key: '7', normal: '७', shift: '&', role: 'digit', shiftRole: 'symbol'},
      {key: '8', normal: '८', shift: '*', role: 'digit', shiftRole: 'symbol'},
      {key: '9', normal: '९', shift: '(', role: 'digit', shiftRole: 'symbol'},
    ],
  },
  {
    id: 'mpp-keyman-pro',
    name: 'MPP Romanized Pro / Keyman Variant',
    description:
      'Community Keyman / macOS Romanized Pro variant mapping Shift+T/D to retroflex ट/ड, w to व, S to श, and Shifted vowels directly.',
    entries: [
      {key: 'a', normal: 'अ', shift: 'आ', matra: '', shiftMatra: 'ा', role: 'vowel', shiftRole: 'vowel', note: 'Inherent / आ (ा)'},
      {key: 'i', normal: 'इ', shift: 'ई', matra: 'ि', shiftMatra: 'ी', role: 'vowel', shiftRole: 'vowel'},
      {key: 'u', normal: 'उ', shift: 'ऊ', matra: 'ु', shiftMatra: 'ू', role: 'vowel', shiftRole: 'vowel'},
      {key: 'e', normal: 'ए', shift: 'ऐ', matra: 'े', shiftMatra: 'ै', role: 'vowel', shiftRole: 'vowel'},
      {key: 'o', normal: 'ओ', shift: 'औ', matra: 'ो', shiftMatra: 'ौ', role: 'vowel', shiftRole: 'vowel'},
      {key: 'k', normal: 'क', shift: 'ख', role: 'consonant', shiftRole: 'consonant'},
      {key: 'g', normal: 'ग', shift: 'घ', role: 'consonant', shiftRole: 'consonant'},
      {key: 'c', normal: 'च', shift: 'छ', role: 'consonant', shiftRole: 'consonant'},
      {key: 'j', normal: 'ज', shift: 'झ', role: 'consonant', shiftRole: 'consonant'},
      {key: 't', normal: 'त', shift: 'ट', role: 'consonant', shiftRole: 'consonant', note: 'Shift+t → retroflex ट'},
      {key: 'd', normal: 'द', shift: 'ड', role: 'consonant', shiftRole: 'consonant', note: 'Shift+d → retroflex ड'},
      {key: 'q', normal: 'थ', shift: 'ठ', role: 'consonant', shiftRole: 'consonant'},
      {key: 'x', normal: 'ध', shift: 'ढ', role: 'consonant', shiftRole: 'consonant'},
      {key: 'n', normal: 'न', shift: 'ण', role: 'consonant', shiftRole: 'consonant'},
      {key: 'p', normal: 'प', shift: 'फ', role: 'consonant', shiftRole: 'consonant'},
      {key: 'f', normal: 'फ', shift: 'ऊ', shiftMatra: 'ू', role: 'consonant', shiftRole: 'vowel'},
      {key: 'b', normal: 'ब', shift: 'भ', role: 'consonant', shiftRole: 'consonant'},
      {key: 'm', normal: 'म', shift: 'ं', role: 'consonant', shiftRole: 'modifier'},
      {key: 'y', normal: 'य', shift: 'ञ', role: 'consonant', shiftRole: 'consonant'},
      {key: 'r', normal: 'र', shift: 'ऋ', shiftMatra: 'ृ', role: 'consonant', shiftRole: 'vowel'},
      {key: 'l', normal: 'ल', shift: 'ळ', role: 'consonant', shiftRole: 'consonant'},
      {key: 'v', normal: 'व', shift: 'ॐ', role: 'consonant', shiftRole: 'symbol'},
      {key: 'w', normal: 'व', shift: 'औ', shiftMatra: 'ौ', role: 'consonant', shiftRole: 'vowel'},
      {key: 's', normal: 'स', shift: 'श', role: 'consonant', shiftRole: 'consonant', note: 'Shift+s → श'},
      {key: 'z', normal: 'ष', shift: 'ङ', role: 'consonant', shiftRole: 'consonant', note: 'z → ष / Z → ङ'},
      {key: 'h', normal: 'ह', shift: 'ः', role: 'consonant', shiftRole: 'modifier'},
      {key: '/', normal: '्', shift: '?', role: 'halanta', shiftRole: 'symbol', note: 'Halanta ्'},
      {key: '.', normal: '।', shift: '॥', role: 'purna-biram', shiftRole: 'symbol', note: 'Purna Biram ।'},
      {key: '=', normal: '\u200D', shift: '+', role: 'zwj', shiftRole: 'zwnj'},
      {key: '+', normal: '\u200C', shift: '\u200C', role: 'zwnj', shiftRole: 'zwnj'},
      {key: '\\', normal: 'ँ', shift: '|', role: 'modifier', shiftRole: 'purna-biram'},
      {key: '0', normal: '०', shift: ')', role: 'digit', shiftRole: 'symbol'},
      {key: '1', normal: '१', shift: '!', role: 'digit', shiftRole: 'symbol'},
      {key: '2', normal: '२', shift: '@', role: 'digit', shiftRole: 'symbol'},
      {key: '3', normal: '३', shift: '#', role: 'digit', shiftRole: 'symbol'},
      {key: '4', normal: '४', shift: '$', role: 'digit', shiftRole: 'symbol'},
      {key: '5', normal: '५', shift: '%', role: 'digit', shiftRole: 'symbol'},
      {key: '6', normal: '६', shift: '^', role: 'digit', shiftRole: 'symbol'},
      {key: '7', normal: '७', shift: '&', role: 'digit', shiftRole: 'symbol'},
      {key: '8', normal: '८', shift: '*', role: 'digit', shiftRole: 'symbol'},
      {key: '9', normal: '९', shift: '(', role: 'digit', shiftRole: 'symbol'},
    ],
  },
];

export interface ComparisonExample {
  unicode: string;
  mppClassic: string;
  phoneticRoman: string;
  meaning: string;
  divergenceNote: string;
}

export const THREE_WAY_COMPARISONS: ComparisonExample[] = [
  {
    unicode: 'नमस्ते',
    mppClassic: 'nmS/te → nmst/e',
    phoneticRoman: 'namaste',
    meaning: 'Hello / Greetings',
    divergenceNote: 'MPP drops inherent "a" and uses "/" for halanta (स् + त = स्त).',
  },
  {
    unicode: 'नेपाल',
    mppClassic: 'nepAl',
    phoneticRoman: 'nepal',
    meaning: 'Nepal',
    divergenceNote: 'MPP uses Shift+A for आ matra (ा); phonetic typing uses plain "a".',
  },
  {
    unicode: 'सरकारले',
    mppClassic: 'srkArle',
    phoneticRoman: 'sarkarle / sarkar le',
    meaning: 'by the government',
    divergenceNote: 'Official 2075 BS joins case marker -ले (पदयोग) to सरकार.',
  },
  {
    unicode: 'भाषा',
    mppClassic: 'BASA',
    phoneticRoman: 'bhasha / bhasa',
    meaning: 'language',
    divergenceNote: 'MPP maps Shift+B→भ and Shift+S→ष; phonetic uses "bh" and "sh".',
  },
  {
    unicode: 'विद्यालय',
    mppClassic: 'vid/yAly',
    phoneticRoman: 'bidyalaya / vidyalaya',
    meaning: 'school',
    divergenceNote: 'Tatsam root keeps व; MPP uses "/" between द and य for द्य conjunct.',
  },
  {
    unicode: 'काठमाडौं',
    mppClassic: 'kAQmAxwM',
    phoneticRoman: 'kathmandu / kathmadau',
    meaning: 'Kathmandu',
    divergenceNote: 'Classic MPP uses Shift+Q→ठ, x→ड, w→ौ, Shift+M→ं (anusvara).',
  },
  {
    unicode: 'शिक्षा',
    mppClassic: 'Zik/SA',
    phoneticRoman: 'shiksha / sikshya',
    meaning: 'education',
    divergenceNote: 'MPP Shift+Z→श; क्ष is composed with क + / + ष (Shift+S).',
  },
  {
    unicode: 'तपाईं',
    mppClassic: 'tpAIM',
    phoneticRoman: 'tapai / tapaai',
    meaning: 'you (honorific)',
    divergenceNote: 'MPP uses Shift+I for ई and Shift+M for anusvara (ं).',
  },
  {
    unicode: 'राष्ट्र',
    mppClassic: 'rAS/q/r',
    phoneticRoman: 'rastra / rashtra',
    meaning: 'nation',
    divergenceNote: 'Multiple "/" halantas chain ष + ट + र into ष्ट्र.',
  },
  {
    unicode: 'नेपाल।',
    mppClassic: 'nepAl.',
    phoneticRoman: 'nepal.',
    meaning: 'Nepal. (Purna Biram)',
    divergenceNote: 'MPP period key "." emits Devanagari Purna Biram (।) directly.',
  },
];
