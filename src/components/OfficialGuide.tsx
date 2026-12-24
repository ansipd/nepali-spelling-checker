import {Search} from 'lucide-react';
import React, {useMemo, useState} from 'react';
import {THREE_WAY_COMPARISONS} from '../data/defaultKeymaps';
import {
  buildRomanLexiconMap,
  decodeMPPString,
  transliteratePhoneticRoman,
} from '../engine/mppAndRoman';
import {WorkspaceState} from '../types';

interface OfficialGuideProps {
  state: WorkspaceState;
}

const OFFICIAL_RULES_REFERENCE = [
  {
    category: 'पदयोग र पदवियोग (Padyog / Padbiyog)',
    standard: 'Nepal Academy Brihat Shabdakosh (2075 BS+)',
    wrong: 'नेपाल सरकार ले · प्रधान मन्त्री · खाँदैछ · कालोघर',
    right: 'नेपाल सरकारले · प्रधानमन्त्री · खाँदै छ · कालो घर',
    note: 'Join case markers (ले, लाई, बाट, को, मा), plural हरू, and single-concept titles. Split independent adjectives + nouns and progressive auxiliaries (खाँदै छ, गएको थियो).',
  },
  {
    category: 'ह्रस्व र दीर्घ (Hraswa / Dirgha)',
    standard: 'Nepal Academy & CDC Curriculum',
    wrong: 'नेपालि · परिक्षा · पृथ्वि · इश्वर · कानून · पुलीस',
    right: 'नेपाली · परीक्षा · पृथ्वी · ईश्वर · कानुन · पुलिस',
    note: 'Tatsam Sanskrit words keep original vowel length (परीक्षा, पृथ्वी, ईश्वर). Agantuk loanwords (पुलिस, अफिस, कम्प्युटर) and Kanun (2075 BS) take short इ/उ.',
  },
  {
    category: 'ब र व (Ba / Va)',
    standard: 'Tatsam Retention Guideline',
    wrong: 'बिकास · बिश्व · बिद्यालय · ब्याकरण · संबिधान · धन्यबाद',
    right: 'विकास · विश्व · विद्यालय · व्याकरण · संविधान · धन्यवाद',
    note: 'Preserve व in Tatsam roots and institutional vocabulary. Native Tadbhav/Deshaj forms and weekday suffixes (आइतबार, सोमबार) use ब.',
  },
  {
    category: 'श, ष र स (Sibilants)',
    standard: 'Etymological Distinction',
    wrong: 'भासा · बिसय · सक्ति · आकास · सिक्षा · शुरू',
    right: 'भाषा · विषय · शक्ति · आकाश · शिक्षा · सुरु',
    note: 'Palatal श and retroflex ष appear primarily in Tatsam Sanskrit words (शक्ति, भाषा, विषय). Everyday loanwords like सुरु use dental स.',
  },
  {
    category: 'पञ्चम वर्ण र शिरबिन्दु (Nasals)',
    standard: '2075 BS Varga-Based Nasal Rule',
    wrong: 'अंक · संभव · संतोष · चंचल · झण्डा · अण्डा',
    right: 'अङ्क · सम्भव · सन्तोष · चञ्चल · झन्डा · अन्डा',
    note: 'Tatsam words use the varga fifth consonant (ङ्क, ञ्च, ण्ठ, न्त, म्भ). Before semivowels/sibilants (संयोग, संरक्षण, संसार), use शिरबिन्दु (ं). Tadbhav words prefer न्ड (झन्डा, अन्डा).',
  },
  {
    category: 'संयुक्त अक्षर (Restored Conjuncts)',
    standard: 'Post-2075 BS Restoration',
    wrong: 'विद‌्या · बुद‌्ध · युद‌्ध · द‌्वन‌्द‌्व',
    right: 'विद्या · बुद्ध · युद्ध · द्वन्द्व',
    note: 'Standard printed conjunct glyphs are restored instead of breaking clusters with visible halantas or stray ZWNJ characters.',
  },
  {
    category: 'आदरार्थी र वचन संगति (SOV Agreement)',
    standard: 'Nepali Grammar Standard',
    wrong: 'तपाईं गयो · म जान्छन् · हामी जान्छु · विद्यार्थीहरू आयो',
    right: 'तपाईं जानुभयो · म जान्छु · हामी जान्छौं · विद्यार्थीहरू आए',
    note: 'Match subject honorific grade and grammatical number to the finite clause-final verb.',
  },
  {
    category: 'पूर्णविराम र युनिकोड (Punctuation & NFC)',
    standard: 'Devanagari Standard',
    wrong: 'नेपाल सरकारको निर्णय.',
    right: 'नेपाल सरकारको निर्णय।',
    note: 'Always end Nepali sentences with Purna Biram (।) instead of a Latin period (.) and normalize text to canonical Unicode NFC.',
  },
];

export const OfficialGuide: React.FC<OfficialGuideProps> = ({state}) => {
  const [query, setQuery] = useState('');
  const [sandboxPhonetic, setSandboxPhonetic] = useState('bhasha vidyalaya');
  const [sandboxMpp, setSandboxMpp] = useState('BASA vid/yAly');

  const activeKeymap = useMemo(
    () => state.keymaps.find((k) => k.id === state.preferences.activeKeymapId) ?? state.keymaps[0],
    [state.keymaps, state.preferences.activeKeymapId],
  );
  const romanLexiconMap = useMemo(() => buildRomanLexiconMap(state.lexicon), [state.lexicon]);

  const filteredRules = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return OFFICIAL_RULES_REFERENCE;
    return OFFICIAL_RULES_REFERENCE.filter(
      (r) =>
        r.category.toLowerCase().includes(q) ||
        r.wrong.toLowerCase().includes(q) ||
        r.right.toLowerCase().includes(q) ||
        r.note.toLowerCase().includes(q),
    );
  }, [query]);

  return (
    <div className="space-y-6">
      {/* Live 3-Way Comparison Sandbox */}
      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            MPP Romanized vs. Phonetic Roman Live Sandbox
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
            Compare how everyday Roman Nepali differs from Madan Puraskar Pustakalaya (MPP) 1-to-1 physical keystrokes.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-indigo-700 dark:text-indigo-400">
              Everyday Phonetic Roman Nepali
            </label>
            <input
              type="text"
              value={sandboxPhonetic}
              onChange={(e) => setSandboxPhonetic(e.target.value)}
              className="font-mono w-full rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
            />
            <div className="font-devanagari text-lg font-semibold text-slate-900 dark:text-slate-100 px-1 min-h-[30px]">
              {sandboxPhonetic
                .split(/\s+/)
                .map((w) => transliteratePhoneticRoman(w, romanLexiconMap))
                .join(' ')}
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-semibold text-red-700 dark:text-red-400">
              MPP Nepali Romanized Keystrokes ({activeKeymap.name})
            </label>
            <input
              type="text"
              value={sandboxMpp}
              onChange={(e) => setSandboxMpp(e.target.value)}
              className="font-mono w-full rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
            />
            <div className="font-devanagari text-lg font-semibold text-slate-900 dark:text-slate-100 px-1 min-h-[30px]">
              {decodeMPPString(sandboxMpp, activeKeymap)}
            </div>
          </div>
        </div>
      </div>

      {/* 3-Way Comparison Matrix */}
      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            3-Way Representation Comparison
          </h3>
        </div>
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              <th className="py-2.5 px-4">Unicode</th>
              <th className="py-2.5 px-4">MPP Classic Keys</th>
              <th className="py-2.5 px-4">Popular Phonetic Roman</th>
              <th className="py-2.5 px-4">Key Difference</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {THREE_WAY_COMPARISONS.map((row) => (
              <tr key={row.unicode}>
                <td className="py-2.5 px-4 font-devanagari text-base font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                  {row.unicode}
                </td>
                <td className="py-2.5 px-4 font-mono text-red-700 dark:text-red-400 whitespace-nowrap">
                  {row.mppClassic}
                </td>
                <td className="py-2.5 px-4 font-mono text-indigo-700 dark:text-indigo-400 whitespace-nowrap">
                  {row.phoneticRoman}
                </td>
                <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300">
                  {row.divergenceNote}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Official Nepal Academy 2075 BS+ Rules Reference */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            Official Nepal Academy Orthography Reference (2075 BS+)
          </h3>
          <div className="relative w-full sm:w-64">
            <Search className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search rules or examples..."
              className="w-full rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
          {filteredRules.map((rule) => (
            <div key={rule.category} className="p-4 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {rule.category}
                </h4>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  {rule.standard}
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs font-devanagari pt-1">
                <div className="rounded bg-red-50/60 dark:bg-red-950/25 px-3 py-2 text-red-900 dark:text-red-300">
                  <span className="font-sans font-semibold mr-1.5">Avoid:</span>
                  {rule.wrong}
                </div>
                <div className="rounded bg-emerald-50/60 dark:bg-emerald-950/25 px-3 py-2 text-emerald-900 dark:text-emerald-300">
                  <span className="font-sans font-semibold mr-1.5">Official:</span>
                  {rule.right}
                </div>
              </div>
              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400 pt-0.5">
                {rule.note}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
