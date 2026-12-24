import {Plus, RotateCcw, Search, Trash2, Upload} from 'lucide-react';
import React, {useMemo, useRef, useState} from 'react';
import {DEFAULT_KEYMAPS} from '../data/defaultKeymaps';
import {buildNgramModelFromSentences, SEED_CORPUS_SENTENCES, trainNgramModel} from '../data/defaultNgrams';
import {expandRootWithAffixes} from '../engine/morphology';
import {decodeMPPString} from '../engine/mppAndRoman';
import {scoreContextProbability} from '../engine/spellEngine';
import {parseImportedDictionary} from '../storage';
import {
  LexiconEntry,
  MPPKeyEntry,
  PartOfSpeech,
  WordOrigin,
  WorkspaceState,
} from '../types';

interface DictionaryLabProps {
  state: WorkspaceState;
  onUpdateState: (updater: (prev: WorkspaceState) => WorkspaceState) => void;
  onNotify: (msg: string) => void;
}

type LabTab = 'lexicon' | 'affixes' | 'rules' | 'keymap' | 'corpus';

export const DictionaryLab: React.FC<DictionaryLabProps> = ({
  state,
  onUpdateState,
  onNotify,
}) => {
  const [tab, setTab] = useState<LabTab>('lexicon');
  const [search, setSearch] = useState('');
  const [originFilter, setOriginFilter] = useState<'all' | WordOrigin>('all');
  const [showAddForm, setShowAddForm] = useState(false);

  // Add entry form
  const [newWord, setNewWord] = useState('');
  const [newRoman, setNewRoman] = useState('');
  const [newFlags, setNewFlags] = useState('PK');
  const [newPos, setNewPos] = useState<PartOfSpeech>('NOUN');
  const [newOrigin, setNewOrigin] = useState<WordOrigin>('custom');
  const [newMeaning, setNewMeaning] = useState('');

  // Affix tester
  const [testRootWord, setTestRootWord] = useState('नेपाल');

  // MPP keymap tester
  const [mppTestRaw, setMppTestRaw] = useState('nepAl srkArle BASA.');

  // N-Gram trainer
  const [corpusDraft, setCorpusDraft] = useState('');
  const [cmpPrev, setCmpPrev] = useState('हरेक');
  const [cmpA, setCmpA] = useState('दिन');
  const [cmpB, setCmpB] = useState('दीन');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const corpusInputRef = useRef<HTMLInputElement | null>(null);

  const filteredLexicon = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.lexicon.filter((entry) => {
      if (originFilter !== 'all' && entry.origin !== originFilter) return false;
      if (!q) return true;
      return (
        entry.word.toLowerCase().includes(q) ||
        entry.meaning.toLowerCase().includes(q) ||
        entry.romanized.some((r) => r.toLowerCase().includes(q))
      );
    });
  }, [state.lexicon, search, originFilter]);

  const activeKeymap = useMemo(
    () => state.keymaps.find((k) => k.id === state.preferences.activeKeymapId) ?? state.keymaps[0],
    [state.keymaps, state.preferences.activeKeymapId],
  );

  const expandedPreview = useMemo(() => {
    const match =
      state.lexicon.find((e) => e.word === testRootWord.trim()) ?? {
        id: 'tmp',
        word: testRootWord.trim() || 'घर',
        romanized: [],
        flags: 'PK',
        pos: 'NOUN' as PartOfSpeech,
        origin: 'custom' as WordOrigin,
        meaning: 'Preview root',
      };
    return expandRootWithAffixes(match, state.affixes);
  }, [testRootWord, state.lexicon, state.affixes]);

  const topBigrams = useMemo(
    () =>
      Object.entries(state.ngrams.bigrams)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 12),
    [state.ngrams.bigrams],
  );

  const scoreA = scoreContextProbability(cmpA.trim(), cmpPrev.trim() || null, null, null, state.ngrams);
  const scoreB = scoreContextProbability(cmpB.trim(), cmpPrev.trim() || null, null, null, state.ngrams);

  const handleAddEntry = (e: React.FormEvent) => {
    e.preventDefault();
    const w = newWord.trim().normalize('NFC');
    if (!w) return;
    if (state.lexicon.some((it) => it.word.normalize('NFC') === w)) {
      onNotify(`"${w}" already exists in the lexicon.`);
      return;
    }
    const entry: LexiconEntry = {
      id: `usr-${Date.now()}`,
      word: w,
      romanized: newRoman
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean),
      flags: newFlags.trim().toUpperCase(),
      pos: newPos,
      origin: newOrigin,
      meaning: newMeaning.trim() || 'Custom entry',
    };
    onUpdateState((prev) => ({...prev, lexicon: [entry, ...prev.lexicon]}));
    setNewWord('');
    setNewRoman('');
    setNewMeaning('');
    setShowAddForm(false);
    onNotify(`Added "${w}" to offline dictionary.`);
  };

  const handleDeleteEntry = (id: string, word: string) => {
    onUpdateState((prev) => ({...prev, lexicon: prev.lexicon.filter((e) => e.id !== id)}));
    onNotify(`Removed "${word}".`);
  };

  const handleImportDictFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const existing = new Set(state.lexicon.map((it) => it.word.normalize('NFC')));
      const result = parseImportedDictionary(text, file.name, existing);
      if (result.entries.length > 0) {
        onUpdateState((prev) => ({...prev, lexicon: [...result.entries, ...prev.lexicon]}));
      }
      onNotify(
        `Imported ${result.entries.length} entries (${result.duplicatesSkipped} duplicates skipped).`,
      );
    } catch {
      onNotify('Could not parse dictionary file. Supported: .dic, .txt, .csv, .json.');
    } finally {
      e.target.value = '';
    }
  };

  const handleTrainCorpus = (raw: string, sourceLabel: string) => {
    if (!raw.trim()) return;
    const trained = trainNgramModel(state.ngrams, raw, sourceLabel);
    if (trained.addedTokens === 0) {
      onNotify('No Devanagari words detected in the provided corpus.');
      return;
    }
    onUpdateState((prev) => ({...prev, ngrams: trained.model}));
    setCorpusDraft('');
    onNotify(
      `Trained locally: +${trained.addedTokens} tokens, +${trained.addedBigrams} new bigrams, +${trained.addedTrigrams} new trigrams.`,
    );
  };

  const handleCorpusFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    handleTrainCorpus(text, file.name);
    e.target.value = '';
  };

  const handleUpdateKeymapEntry = (
    keyChar: string,
    field: keyof MPPKeyEntry,
    value: string,
  ) => {
    onUpdateState((prev) => ({
      ...prev,
      keymaps: prev.keymaps.map((km) =>
        km.id !== activeKeymap.id
          ? km
          : {
              ...km,
              entries: km.entries.map((entry) =>
                entry.key === keyChar ? {...entry, [field]: value} : entry,
              ),
            },
      ),
    }));
  };

  const tabs: Array<{id: LabTab; label: string}> = [
    {id: 'lexicon', label: `Lexicon (${state.lexicon.length})`},
    {id: 'affixes', label: `Affixes (${state.affixes.length})`},
    {id: 'rules', label: `Phrase Rules (${state.phraseRules.length})`},
    {id: 'keymap', label: 'MPP Keymap Editor'},
    {id: 'corpus', label: 'Local N-Gram Trainer'},
  ];

  return (
    <div className="space-y-5">
      {/* Sub-navigation tabs */}
      <div className="flex flex-wrap items-center gap-1 border-b border-slate-200 dark:border-slate-800 pb-0">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3.5 py-2.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === t.id
                ? 'border-red-700 dark:border-red-500 text-slate-900 dark:text-slate-100'
                : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: LEXICON */}
      {tab === 'lexicon' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
              <div className="relative flex-1 max-w-sm">
                <Search className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search Nepali, Romanized, or meaning..."
                  className="w-full rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-red-700/30"
                />
              </div>
              <select
                aria-label="Filter by origin"
                value={originFilter}
                onChange={(e) => setOriginFilter(e.target.value as 'all' | WordOrigin)}
                className="rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <option value="all">All origins</option>
                <option value="tatsam">Tatsam (तत्सम)</option>
                <option value="tadbhav">Tadbhav (तद्भव)</option>
                <option value="deshaj">Deshaj (देशज)</option>
                <option value="agantuk">Agantuk (आगन्तुक)</option>
                <option value="custom">Custom</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept=".dic,.txt,.csv,.json"
                onChange={handleImportDictFile}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
              >
                <Upload className="h-3.5 w-3.5" />
                Import .dic/.txt/.csv
              </button>
              <button
                type="button"
                onClick={() => setShowAddForm((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-md bg-red-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-800 cursor-pointer whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Word
              </button>
            </div>
          </div>

          {showAddForm && (
            <form
              onSubmit={handleAddEntry}
              className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3"
            >
              <input
                required
                value={newWord}
                onChange={(e) => setNewWord(e.target.value)}
                placeholder="Word (नेपाली)"
                className="font-devanagari rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-sm text-slate-900 dark:text-slate-100"
              />
              <input
                value={newRoman}
                onChange={(e) => setNewRoman(e.target.value)}
                placeholder="Roman aliases (comma)"
                className="rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
              />
              <input
                value={newFlags}
                onChange={(e) => setNewFlags(e.target.value)}
                placeholder="Flags (e.g. PK)"
                className="font-mono rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
              />
              <select
                value={newPos}
                onChange={(e) => setNewPos(e.target.value as PartOfSpeech)}
                className="rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
              >
                <option value="NOUN">NOUN</option>
                <option value="PROPN">PROPN</option>
                <option value="VERB">VERB</option>
                <option value="ADJ">ADJ</option>
                <option value="ADV">ADV</option>
                <option value="PRON">PRON</option>
                <option value="POSTP">POSTP</option>
                <option value="PART">PART</option>
              </select>
              <select
                value={newOrigin}
                onChange={(e) => setNewOrigin(e.target.value as WordOrigin)}
                className="rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
              >
                <option value="custom">Custom</option>
                <option value="tatsam">Tatsam</option>
                <option value="tadbhav">Tadbhav</option>
                <option value="deshaj">Deshaj</option>
                <option value="agantuk">Agantuk</option>
              </select>
              <div className="flex items-center gap-2">
                <input
                  value={newMeaning}
                  onChange={(e) => setNewMeaning(e.target.value)}
                  placeholder="English meaning"
                  className="w-full rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
                />
                <button
                  type="submit"
                  className="rounded bg-red-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-800 cursor-pointer shrink-0"
                >
                  Save
                </button>
              </div>
            </form>
          )}

          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 px-4">Word</th>
                  <th className="py-2.5 px-4">Phonetic Roman</th>
                  <th className="py-2.5 px-4">POS · Origin</th>
                  <th className="py-2.5 px-4">Flags</th>
                  <th className="py-2.5 px-4">Meaning / Official Note</th>
                  <th className="py-2.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {filteredLexicon.slice(0, 80).map((entry) => (
                  <tr key={entry.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 px-4 font-devanagari text-sm font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {entry.word}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-slate-600 dark:text-slate-400">
                      {entry.romanized.join(', ') || '—'}
                    </td>
                    <td className="py-2.5 px-4 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {entry.pos} · {entry.origin}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-slate-700 dark:text-slate-300 tabular-nums">
                      {entry.flags || '—'}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300">
                      <span>{entry.meaning}</span>
                      {entry.officialNote && (
                        <span className="block text-[11px] text-amber-700 dark:text-amber-400 mt-0.5">
                          {entry.officialNote}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <button
                        type="button"
                        aria-label={`Delete ${entry.word}`}
                        onClick={() => handleDeleteEntry(entry.id, entry.word)}
                        className="text-slate-400 hover:text-red-700 dark:hover:text-red-400 cursor-pointer p-1"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
                {filteredLexicon.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-500 dark:text-slate-400">
                      No lexicon entries match "{search}".
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
            {filteredLexicon.length > 80 && (
              <div className="border-t border-slate-100 dark:border-slate-800 px-4 py-2 text-xs text-slate-500 dark:text-slate-400">
                Showing first 80 of {filteredLexicon.length} entries. Use search to narrow results.
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: AFFIX RULES */}
      {tab === 'affixes' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-7 space-y-3">
            {state.affixes.map((group) => (
              <div
                key={group.flag}
                className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"
              >
                <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100 dark:border-slate-800">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Flag {group.flag} · {group.label}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {group.type} · Cross-product: {group.crossProduct ? 'Yes' : 'No'} · {group.rules.length} rules
                    </p>
                  </div>
                </div>
                <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
                  {group.rules.map((r, idx) => (
                    <div key={idx} className="flex items-center justify-between py-1 border-b border-slate-100/70 dark:border-slate-800/50">
                      <span className="font-devanagari font-semibold text-slate-800 dark:text-slate-200">
                        {r.strip !== '0' ? `−${r.strip} ` : ''}+{r.add}
                      </span>
                      <span className="text-slate-500 dark:text-slate-400 truncate ml-2">
                        {r.label}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <div className="lg:col-span-5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Live Morphological Expander
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Enter a Nepali root lemma to preview every surface form generated by Hunspell SFX/PFX rules.
            </p>
            <input
              type="text"
              value={testRootWord}
              onChange={(e) => setTestRootWord(e.target.value)}
              className="font-devanagari w-full rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-base text-slate-900 dark:text-slate-100"
            />
            <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              Generated {expandedPreview.length} valid inflected forms:
            </div>
            <div className="max-h-[340px] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {expandedPreview.map((form, i) => (
                <div key={i} className="flex items-center justify-between py-2">
                  <span className="font-devanagari text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {form.surface}
                  </span>
                  <span className="text-slate-500 dark:text-slate-400">{form.affixLabel}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: PHRASE & SENTENCE RULES */}
      {tab === 'rules' && (
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
          {state.phraseRules.map((rule) => (
            <div key={rule.id} className="p-4 flex items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-semibold text-slate-900 dark:text-slate-100">{rule.name}</span>
                  <span className="text-slate-300 dark:text-slate-700">·</span>
                  <span className="text-slate-500 dark:text-slate-400">{rule.category}</span>
                  <span className="text-slate-300 dark:text-slate-700">·</span>
                  <span className="text-slate-500 dark:text-slate-400">{rule.standardRef}</span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300">{rule.explanation}</p>
                <p className="font-devanagari text-xs text-amber-700 dark:text-amber-400">{rule.nepaliNote}</p>
                <p className="font-mono text-[11px] text-slate-400 dark:text-slate-500 pt-0.5 break-all">
                  Pattern: {rule.pattern} → {rule.replacement}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onUpdateState((prev) => ({
                    ...prev,
                    phraseRules: prev.phraseRules.map((r) =>
                      r.id === rule.id ? {...r, enabled: !r.enabled} : r,
                    ),
                  }));
                }}
                className={`px-3 py-1 rounded text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  rule.enabled
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-900'
                    : 'bg-slate-50 dark:bg-slate-950 text-slate-500 border-slate-200 dark:border-slate-700'
                }`}
              >
                {rule.enabled ? 'Active' : 'Disabled'}
              </button>
            </div>
          ))}
        </div>
      )}

      {/* TAB 4: MPP KEYMAP EDITOR */}
      {tab === 'keymap' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                {state.keymaps.map((km) => (
                  <button
                    key={km.id}
                    type="button"
                    onClick={() =>
                      onUpdateState((prev) => ({
                        ...prev,
                        preferences: {...prev.preferences, activeKeymapId: km.id},
                      }))
                    }
                    className={`px-3 py-1.5 text-xs font-semibold rounded border transition-colors cursor-pointer whitespace-nowrap ${
                      activeKeymap.id === km.id
                        ? 'bg-red-700 text-white border-red-700'
                        : 'bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {km.name}
                  </button>
                ))}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">{activeKeymap.description}</p>
            </div>

            <button
              type="button"
              onClick={() => {
                onUpdateState((prev) => ({...prev, keymaps: DEFAULT_KEYMAPS}));
                onNotify('Reset MPP keymap presets to defaults.');
              }}
              className="inline-flex items-center gap-1.5 rounded border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Keymaps
            </button>
          </div>

          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Raw MPP Keystroke Input
              </label>
              <input
                type="text"
                value={mppTestRaw}
                onChange={(e) => setMppTestRaw(e.target.value)}
                className="font-mono w-full rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Decoded Devanagari Unicode Output
              </label>
              <div className="font-devanagari w-full rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-base font-semibold text-slate-900 dark:text-slate-100 min-h-[38px]">
                {decodeMPPString(mppTestRaw, activeKeymap)}
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  <th className="py-2 px-4">Key</th>
                  <th className="py-2 px-4">Normal Output</th>
                  <th className="py-2 px-4">Shift Output</th>
                  <th className="py-2 px-4">Matra</th>
                  <th className="py-2 px-4">Role</th>
                  <th className="py-2 px-4">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {activeKeymap.entries.map((entry) => (
                  <tr key={entry.key}>
                    <td className="py-2 px-4 font-mono font-semibold text-slate-900 dark:text-slate-100">
                      {entry.key}
                    </td>
                    <td className="py-1.5 px-4">
                      <input
                        value={entry.normal}
                        onChange={(e) => handleUpdateKeymapEntry(entry.key, 'normal', e.target.value)}
                        className="font-devanagari w-16 rounded border border-slate-200 dark:border-slate-700 bg-transparent px-2 py-1 text-sm text-slate-900 dark:text-slate-100"
                      />
                    </td>
                    <td className="py-1.5 px-4">
                      <input
                        value={entry.shift}
                        onChange={(e) => handleUpdateKeymapEntry(entry.key, 'shift', e.target.value)}
                        className="font-devanagari w-16 rounded border border-slate-200 dark:border-slate-700 bg-transparent px-2 py-1 text-sm text-slate-900 dark:text-slate-100"
                      />
                    </td>
                    <td className="py-1.5 px-4">
                      <input
                        value={entry.matra ?? ''}
                        onChange={(e) => handleUpdateKeymapEntry(entry.key, 'matra', e.target.value)}
                        className="font-devanagari w-14 rounded border border-slate-200 dark:border-slate-700 bg-transparent px-2 py-1 text-sm text-slate-900 dark:text-slate-100"
                      />
                    </td>
                    <td className="py-2 px-4 text-slate-500 dark:text-slate-400">{entry.role}</td>
                    <td className="py-2 px-4 text-slate-500 dark:text-slate-400">{entry.note || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 5: LOCAL N-GRAM TRAINER */}
      {tab === 'corpus' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-7 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Train Local Bigram / Trigram Model Offline
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Paste Nepali articles, official circulars, or upload a .txt file to update noisy-channel contextual probabilities directly inside your browser (zero uploads).
              </p>
            </div>

            <textarea
              value={corpusDraft}
              onChange={(e) => setCorpusDraft(e.target.value)}
              placeholder="Paste clean Nepali Unicode sentences here..."
              className="font-devanagari w-full min-h-[160px] rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 text-sm leading-relaxed text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-red-700/30"
            />

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <input
                  ref={corpusInputRef}
                  type="file"
                  accept=".txt,.md"
                  onChange={handleCorpusFile}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => corpusInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Upload .txt Corpus
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onUpdateState((prev) => ({
                      ...prev,
                      ngrams: buildNgramModelFromSentences(SEED_CORPUS_SENTENCES),
                    }));
                    onNotify('Reset n-gram language model to default seed.');
                  }}
                  className="rounded border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Reset Model
                </button>
              </div>
              <button
                type="button"
                onClick={() => handleTrainCorpus(corpusDraft, 'Pasted Text')}
                className="rounded bg-red-700 px-4 py-1.5 text-xs font-semibold text-white hover:bg-red-800 cursor-pointer"
              >
                Train Locally
              </button>
            </div>

            <div className="border-t border-slate-200 dark:border-slate-800 pt-4 space-y-3">
              <h4 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Real-Word Context Probability Comparator
              </h4>
              <div className="grid grid-cols-3 gap-2">
                <input
                  value={cmpPrev}
                  onChange={(e) => setCmpPrev(e.target.value)}
                  placeholder="Previous word"
                  className="font-devanagari rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-sm text-slate-900 dark:text-slate-100"
                />
                <input
                  value={cmpA}
                  onChange={(e) => setCmpA(e.target.value)}
                  placeholder="Candidate A"
                  className="font-devanagari rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-sm text-slate-900 dark:text-slate-100"
                />
                <input
                  value={cmpB}
                  onChange={(e) => setCmpB(e.target.value)}
                  placeholder="Candidate B"
                  className="font-devanagari rounded border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className={`rounded border p-3 ${scoreA >= scoreB ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/20' : 'border-slate-200 dark:border-slate-800'}`}>
                  <div className="font-devanagari text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {cmpPrev} {cmpA}
                  </div>
                  <div className="font-mono-tabular mt-1 text-slate-600 dark:text-slate-400">
                    log P = {scoreA.toFixed(3)} · bigram count {state.ngrams.bigrams[`${cmpPrev.trim()} ${cmpA.trim()}`] || 0}
                  </div>
                </div>
                <div className={`rounded border p-3 ${scoreB > scoreA ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/20' : 'border-slate-200 dark:border-slate-800'}`}>
                  <div className="font-devanagari text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {cmpPrev} {cmpB}
                  </div>
                  <div className="font-mono-tabular mt-1 text-slate-600 dark:text-slate-400">
                    log P = {scoreB.toFixed(3)} · bigram count {state.ngrams.bigrams[`${cmpPrev.trim()} ${cmpB.trim()}`] || 0}
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Model Summary &amp; Top Bigrams
            </h3>
            <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums space-x-2">
              <span>{state.ngrams.totalTokens} tokens</span>
              <span>·</span>
              <span>{Object.keys(state.ngrams.unigrams).length} unigrams</span>
              <span>·</span>
              <span>{Object.keys(state.ngrams.bigrams).length} bigrams</span>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {topBigrams.map(([bg, count]) => (
                <div key={bg} className="flex items-center justify-between py-2">
                  <span className="font-devanagari text-sm text-slate-800 dark:text-slate-200">{bg}</span>
                  <span className="font-mono-tabular text-slate-500 dark:text-slate-400">{count}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
