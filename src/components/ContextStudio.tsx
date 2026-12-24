import {
  Check,
  Copy,
  EyeOff,
  Keyboard,
  ListChecks,
  Plus,
  RotateCcw,
  Sparkles,
  Wand2,
} from 'lucide-react';
import React, {useMemo, useRef, useState} from 'react';
import {SAMPLE_DOCUMENTS} from '../data/defaultRules';
import {
  applySingleMPPKey,
  buildRomanLexiconMap,
  convertAllToUnicode,
} from '../engine/mppAndRoman';
import {analyzeDocument, applyFixToText} from '../engine/spellEngine';
import {
  InputMode,
  Issue,
  IssueKind,
  StandardsProfile,
  WorkspaceState,
} from '../types';

interface ContextStudioProps {
  text: string;
  onTextChange: (val: string) => void;
  state: WorkspaceState;
  onUpdatePrefs: (patch: Partial<WorkspaceState['preferences']>) => void;
  onAddWord: (word: string, roman?: string) => void;
  onIgnoreWord: (word: string) => void;
  onNotify: (msg: string) => void;
}

const INPUT_MODES: Array<{id: InputMode; label: string; hint: string}> = [
  {id: 'auto', label: 'Auto / Mixed', hint: 'Checks Unicode, Phonetic Roman & raw MPP keystrokes together'},
  {id: 'unicode', label: 'Unicode', hint: 'Checks Devanagari Unicode text directly'},
  {id: 'mpp', label: 'MPP Keyboard', hint: 'Intercepts physical QWERTY keys as MPP Nepali Romanized'},
  {id: 'phonetic', label: 'Phonetic Roman', hint: 'Validates everyday Roman Nepali & offers Unicode conversion'},
];

const PROFILE_OPTIONS: Array<{id: StandardsProfile; label: string}> = [
  {id: 'official-2075', label: 'Official 2075 BS'},
  {id: 'academic', label: 'Academic Tatsam'},
  {id: 'relaxed', label: 'Publishing Relaxed'},
];

function kindLabel(kind: IssueKind): string {
  switch (kind) {
    case 'spelling':
      return 'Spelling';
    case 'context':
      return 'Real-Word Context';
    case 'padyog':
      return 'Padyog / Padbiyog';
    case 'grammar':
      return 'Grammar Agreement';
    case 'romanized':
      return 'Phonetic Roman';
    case 'mpp':
      return 'MPP Keystrokes';
    case 'punctuation':
      return 'Punctuation';
    default:
      return 'Unicode Hygiene';
  }
}

function underlineClass(kind: IssueKind): string {
  switch (kind) {
    case 'spelling':
      return 'spell-underline-spelling';
    case 'context':
      return 'spell-underline-context';
    case 'padyog':
      return 'spell-underline-padyog';
    case 'grammar':
      return 'spell-underline-grammar';
    case 'romanized':
      return 'spell-underline-romanized';
    case 'mpp':
      return 'spell-underline-mpp';
    case 'punctuation':
      return 'spell-underline-punctuation';
    default:
      return 'spell-underline-style';
  }
}

function kindTextColor(kind: IssueKind): string {
  switch (kind) {
    case 'spelling':
      return 'text-red-700 dark:text-red-400';
    case 'context':
    case 'padyog':
    case 'grammar':
      return 'text-amber-700 dark:text-amber-400';
    case 'romanized':
    case 'mpp':
      return 'text-indigo-700 dark:text-indigo-400';
    default:
      return 'text-slate-600 dark:text-slate-400';
  }
}

export const ContextStudio: React.FC<ContextStudioProps> = ({
  text,
  onTextChange,
  state,
  onUpdatePrefs,
  onAddWord,
  onIgnoreWord,
  onNotify,
}) => {
  const [selectedIssueId, setSelectedIssueId] = useState<string | null>(null);
  const [rightTab, setRightTab] = useState<'queue' | 'keymap'>('queue');
  const [shiftActive, setShiftActive] = useState(false);
  const [editorMode, setEditorMode] = useState<'write' | 'review'>('write');
  const [queueFilter, setQueueFilter] = useState<'all' | IssueKind>('all');
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const activeKeymap = useMemo(
    () => state.keymaps.find((k) => k.id === state.preferences.activeKeymapId) ?? state.keymaps[0],
    [state.keymaps, state.preferences.activeKeymapId],
  );

  const romanLexiconMap = useMemo(() => buildRomanLexiconMap(state.lexicon), [state.lexicon]);

  const {issues, audit} = useMemo(() => analyzeDocument(text, state), [text, state]);

  const filteredIssues = useMemo(
    () => (queueFilter === 'all' ? issues : issues.filter((it) => it.kind === queueFilter)),
    [issues, queueFilter],
  );

  const selectedIssue = useMemo(
    () => issues.find((it) => it.id === selectedIssueId) ?? null,
    [issues, selectedIssueId],
  );

  // Build interactive highlighted segments for Review view
  const highlightedSegments = useMemo(() => {
    const segs: Array<{key: string; text: string; issue?: Issue}> = [];
    let cursor = 0;
    for (const issue of issues) {
      if (issue.start > cursor) {
        segs.push({key: `t-${cursor}`, text: text.slice(cursor, issue.start)});
      }
      if (issue.start >= cursor) {
        segs.push({key: issue.id, text: text.slice(issue.start, issue.end), issue});
        cursor = issue.end;
      }
    }
    if (cursor < text.length) {
      segs.push({key: `t-end-${cursor}`, text: text.slice(cursor)});
    }
    return segs;
  }, [text, issues]);

  const handleTextareaKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (state.preferences.inputMode !== 'mpp') return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key.length !== 1) return;

    const el = e.currentTarget;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const entry = activeKeymap.entries.find((k) => k.key.toLowerCase() === e.key.toLowerCase());
    if (!entry) return;

    e.preventDefault();
    const isShifted = e.shiftKey || shiftActive || (e.key !== e.key.toLowerCase());
    const prefix = text.slice(0, start);
    const inserted = applySingleMPPKey(prefix, e.key, isShifted, activeKeymap);
    const next = text.slice(0, start) + inserted + text.slice(end);
    onTextChange(next);
    if (shiftActive) setShiftActive(false);

    requestAnimationFrame(() => {
      if (textareaRef.current) {
        const pos = start + inserted.length;
        textareaRef.current.setSelectionRange(pos, pos);
      }
    });
  };

  const insertKeymapChar = (key: string) => {
    const el = textareaRef.current;
    const start = el ? el.selectionStart : text.length;
    const end = el ? el.selectionEnd : text.length;
    const prefix = text.slice(0, start);
    const inserted = applySingleMPPKey(prefix, key, shiftActive, activeKeymap);
    onTextChange(text.slice(0, start) + inserted + text.slice(end));
    if (shiftActive) setShiftActive(false);
    requestAnimationFrame(() => {
      if (textareaRef.current) {
        const pos = start + inserted.length;
        textareaRef.current.focus();
        textareaRef.current.setSelectionRange(pos, pos);
      }
    });
  };

  const handleApplyFix = (issue: Issue, replacement: string) => {
    const next = applyFixToText(text, issue, replacement);
    onTextChange(next);
    setSelectedIssueId(null);
    onNotify(`Applied fix: "${replacement}"`);
  };

  const handleFixAllHighConfidence = () => {
    if (issues.length === 0) return;
    // Apply from end to start so character offsets stay valid
    const actionable = issues
      .filter((it) => it.suggestions.length > 0 && it.suggestions[0].confidence >= 0.85)
      .sort((a, b) => b.start - a.start);
    if (actionable.length === 0) {
      onNotify('No high-confidence automatic fixes available.');
      return;
    }
    let next = text;
    let applied = 0;
    let lastStart = Infinity;
    for (const issue of actionable) {
      if (issue.end > lastStart) continue;
      next = applyFixToText(next, issue, issue.suggestions[0].text);
      lastStart = issue.start;
      applied++;
    }
    onTextChange(next);
    setSelectedIssueId(null);
    onNotify(`Applied ${applied} high-confidence fixes.`);
  };

  const handleConvertAllToUnicode = () => {
    const mode = state.preferences.inputMode === 'mpp' ? 'mpp' : state.preferences.inputMode === 'phonetic' ? 'phonetic' : 'auto';
    const next = convertAllToUnicode(text, mode, activeKeymap, romanLexiconMap);
    if (next === text) {
      onNotify('Text is already Devanagari Unicode.');
      return;
    }
    onTextChange(next);
    onNotify('Converted Romanized / MPP text to Devanagari Unicode.');
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      onNotify('Copied document text to clipboard.');
    } catch {
      onNotify('Clipboard unavailable in this browser context.');
    }
  };

  const loadSample = (sampleId: string) => {
    const sample = SAMPLE_DOCUMENTS.find((s) => s.id === sampleId);
    if (!sample) return;
    onTextChange(sample.text);
    onUpdatePrefs({inputMode: sample.mode});
    setEditorMode('review');
    setSelectedIssueId(null);
    onNotify(`Loaded "${sample.label}" sample.`);
  };

  const totalIssues = issues.length;

  return (
    <div className="space-y-5">
      {/* Toolbar: Input Mode, Standards Profile & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-md border border-slate-200 dark:border-slate-800 bg-slate-100/80 dark:bg-slate-900 p-0.5">
            {INPUT_MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                title={m.hint}
                onClick={() => onUpdatePrefs({inputMode: m.id})}
                className={`px-2.5 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  state.preferences.inputMode === m.id
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <select
            aria-label="Standards profile"
            value={state.preferences.profile}
            onChange={(e) => onUpdatePrefs({profile: e.target.value as StandardsProfile})}
            className="rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-red-700/30 cursor-pointer"
          >
            {PROFILE_OPTIONS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(audit.romanizedCount > 0 || audit.mppRawCount > 0 || state.preferences.inputMode === 'mpp' || state.preferences.inputMode === 'phonetic') && (
            <button
              type="button"
              onClick={handleConvertAllToUnicode}
              className="inline-flex items-center gap-1.5 rounded-md border border-indigo-200 dark:border-indigo-900/70 bg-indigo-50/70 dark:bg-indigo-950/40 px-3 py-1.5 text-xs font-semibold text-indigo-800 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-950 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Wand2 className="h-3.5 w-3.5" />
              Convert → Unicode
            </button>
          )}
          <button
            type="button"
            onClick={handleFixAllHighConfidence}
            disabled={totalIssues === 0}
            className="inline-flex items-center gap-1.5 rounded-md bg-red-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-800 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
          >
            <Check className="h-3.5 w-3.5" />
            Fix All ({totalIssues})
          </button>
        </div>
      </div>

      {/* Main Split Grid: Editor + Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left: Editor / Review Surface */}
        <div className="xl:col-span-8 flex flex-col rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 px-4 py-2.5 bg-slate-50/70 dark:bg-slate-900/80">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setEditorMode('write')}
                className={`px-2.5 py-1 text-xs font-semibold rounded transition-colors cursor-pointer whitespace-nowrap ${
                  editorMode === 'write'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700'
                    : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                Write
              </button>
              <button
                type="button"
                onClick={() => setEditorMode('review')}
                className={`px-2.5 py-1 text-xs font-semibold rounded transition-colors cursor-pointer whitespace-nowrap ${
                  editorMode === 'review'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700'
                    : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                Interactive Review ({totalIssues})
              </button>
            </div>

            <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
              <span className="hidden sm:inline whitespace-nowrap">
                {state.preferences.inputMode === 'mpp'
                  ? `Active layout: ${activeKeymap.name}`
                  : 'NFC normalized'}
              </span>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer whitespace-nowrap"
              >
                <Copy className="h-3.5 w-3.5" />
                Copy
              </button>
              <button
                type="button"
                onClick={() => {
                  onTextChange('');
                  setSelectedIssueId(null);
                }}
                className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 hover:text-red-700 dark:hover:text-red-400 cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Clear
              </button>
            </div>
          </div>

          {editorMode === 'write' ? (
            <textarea
              ref={textareaRef}
              value={text}
              onChange={(e) => onTextChange(e.target.value)}
              onKeyDown={handleTextareaKeyDown}
              placeholder={
                state.preferences.inputMode === 'mpp'
                  ? 'Start typing using MPP Nepali Romanized keys (e.g., nepAl, srkAr, BAsA, / for halanta, . for ।)...'
                  : 'Type or paste Nepali Unicode, Phonetic Roman Nepali (e.g., namaste nepal sarkar le), or mistyped MPP keystrokes...'
              }
              spellCheck={false}
              className="font-devanagari min-h-[340px] w-full resize-y bg-transparent p-5 text-[18px] leading-[1.9] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none"
            />
          ) : (
            <div className="font-devanagari min-h-[340px] p-5 text-[18px] leading-[1.95] text-slate-900 dark:text-slate-100 whitespace-pre-wrap break-words">
              {text.length === 0 ? (
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Nothing to review yet. Switch to Write or load a sample document below.
                </p>
              ) : (
                highlightedSegments.map((seg) =>
                  seg.issue ? (
                    <button
                      key={seg.key}
                      type="button"
                      onClick={() => {
                        setSelectedIssueId(seg.issue!.id);
                        setRightTab('queue');
                      }}
                      className={`inline cursor-pointer px-0.5 text-left transition-opacity hover:opacity-80 ${underlineClass(seg.issue.kind)} ${
                        selectedIssueId === seg.issue.id ? 'ring-2 ring-red-700/40 dark:ring-red-400/50 rounded-xs' : ''
                      }`}
                      title={`${kindLabel(seg.issue.kind)}: ${seg.issue.title}`}
                    >
                      {seg.text}
                    </button>
                  ) : (
                    <span key={seg.key}>{seg.text}</span>
                  ),
                )
              )}
            </div>
          )}

          {/* Selected Issue Action Bar */}
          {selectedIssue && (
            <div className="border-t border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-950/60 px-5 py-3.5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1 max-w-2xl">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className={`font-semibold ${kindTextColor(selectedIssue.kind)}`}>
                      {kindLabel(selectedIssue.kind)}
                    </span>
                    <span className="text-slate-300 dark:text-slate-700">·</span>
                    <span className="text-slate-700 dark:text-slate-300 font-medium">
                      {selectedIssue.title}
                    </span>
                    {selectedIssue.standardRef && (
                      <>
                        <span className="text-slate-300 dark:text-slate-700">·</span>
                        <span className="text-slate-500 dark:text-slate-400">
                          {selectedIssue.standardRef}
                        </span>
                      </>
                    )}
                  </div>
                  <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    {selectedIssue.explanation}
                  </p>
                </div>

                <div className="flex items-center gap-2 text-xs shrink-0">
                  {selectedIssue.canAddToDictionary && (
                    <button
                      type="button"
                      onClick={() => {
                        onAddWord(selectedIssue.text);
                        setSelectedIssueId(null);
                      }}
                      className="inline-flex items-center gap-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add to Dictionary
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      onIgnoreWord(selectedIssue.text);
                      setSelectedIssueId(null);
                    }}
                    className="inline-flex items-center gap-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                  >
                    <EyeOff className="h-3.5 w-3.5" />
                    Ignore
                  </button>
                </div>
              </div>

              {selectedIssue.suggestions.length > 0 && (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {selectedIssue.suggestions.map((sug, idx) => (
                    <button
                      key={`${sug.text}-${idx}`}
                      type="button"
                      onClick={() => handleApplyFix(selectedIssue, sug.text)}
                      className="inline-flex items-center gap-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-sm font-devanagari font-semibold text-slate-900 dark:text-slate-100 hover:border-red-700 dark:hover:border-red-500 hover:text-red-700 dark:hover:text-red-400 transition-colors cursor-pointer"
                    >
                      <span>{sug.text}</span>
                      <span className="font-mono-tabular text-[11px] font-normal text-slate-500 dark:text-slate-400">
                        {Math.round(sug.confidence * 100)}%
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Footer Bar: Samples + Live Audit Metadata */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 dark:border-slate-800 px-4 py-2.5 text-xs text-slate-500 dark:text-slate-400 bg-slate-50/50 dark:bg-slate-950/30">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium text-slate-600 dark:text-slate-300">Samples:</span>
              {SAMPLE_DOCUMENTS.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => loadSample(s.id)}
                  className="underline decoration-slate-300 dark:decoration-slate-700 underline-offset-2 hover:text-red-700 dark:hover:text-red-400 cursor-pointer whitespace-nowrap"
                >
                  {s.label}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2 tabular-nums">
              <span>{audit.wordCount} words</span>
              <span aria-hidden="true">·</span>
              <span>{audit.spellingIssues} spelling</span>
              <span aria-hidden="true">·</span>
              <span>{audit.padyogIssues + audit.grammarIssues} grammar/padyog</span>
              <span aria-hidden="true">·</span>
              <span>{audit.conversionIssues} roman/MPP</span>
            </div>
          </div>
        </div>

        {/* Right: Review Queue / Interactive MPP Keymap */}
        <div className="xl:col-span-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="flex items-center border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/80">
            <button
              type="button"
              onClick={() => setRightTab('queue')}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                rightTab === 'queue'
                  ? 'border-red-700 dark:border-red-500 text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-900'
                  : 'border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <ListChecks className="h-3.5 w-3.5" />
              Review Queue ({issues.length})
            </button>
            <button
              type="button"
              onClick={() => setRightTab('keymap')}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                rightTab === 'keymap'
                  ? 'border-red-700 dark:border-red-500 text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-900'
                  : 'border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Keyboard className="h-3.5 w-3.5" />
              MPP Keymap
            </button>
          </div>

          {rightTab === 'queue' ? (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[490px] overflow-y-auto">
              {/* Filter strip */}
              <div className="flex items-center gap-2 px-4 py-2.5 bg-white dark:bg-slate-900 sticky top-0 z-10 border-b border-slate-100 dark:border-slate-800">
                <select
                  aria-label="Filter issues by type"
                  value={queueFilter}
                  onChange={(e) => setQueueFilter(e.target.value as 'all' | IssueKind)}
                  className="w-full rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none cursor-pointer"
                >
                  <option value="all">All issue types ({issues.length})</option>
                  <option value="spelling">Spelling &amp; Official Rules ({audit.spellingIssues})</option>
                  <option value="context">Real-Word Context ({audit.contextIssues})</option>
                  <option value="padyog">Padyog / Padbiyog ({audit.padyogIssues})</option>
                  <option value="grammar">Grammar Agreement ({audit.grammarIssues})</option>
                  <option value="mpp">MPP Raw Keystrokes ({audit.mppRawCount > 0 ? issues.filter(i => i.kind === 'mpp').length : 0})</option>
                  <option value="romanized">Phonetic Roman ({issues.filter(i => i.kind === 'romanized').length})</option>
                  <option value="punctuation">Punctuation &amp; Hygiene ({audit.hygieneIssues})</option>
                </select>
              </div>

              {filteredIssues.length === 0 ? (
                <div className="px-5 py-12 text-center space-y-2">
                  <Sparkles className="h-5 w-5 mx-auto text-emerald-600 dark:text-emerald-400" />
                  <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                    {issues.length === 0 ? 'No spelling or grammar issues found' : 'No matching issues'}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Checked offline against {state.lexicon.length} root words, {state.phraseRules.filter(r => r.enabled).length} phrase/sentence rules, and {Object.keys(state.ngrams.bigrams).length} bigrams.
                  </p>
                </div>
              ) : (
                filteredIssues.map((issue) => (
                  <div
                    key={issue.id}
                    onClick={() => {
                      setSelectedIssueId(issue.id);
                      setEditorMode('review');
                    }}
                    className={`px-4 py-3 cursor-pointer transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50 ${
                      selectedIssueId === issue.id ? 'bg-slate-50 dark:bg-slate-800/70' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className={`font-semibold ${kindTextColor(issue.kind)}`}>
                        {kindLabel(issue.kind)}
                      </span>
                      <span className="text-slate-400 dark:text-slate-500 truncate">
                        {issue.standardRef ?? ''}
                      </span>
                    </div>

                    <div className="mt-1 flex flex-wrap items-baseline gap-2 font-devanagari">
                      <span className="text-sm line-through decoration-slate-400 text-slate-500 dark:text-slate-400">
                        {issue.text}
                      </span>
                      {issue.suggestions[0] && (
                        <>
                          <span className="text-xs text-slate-400">→</span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleApplyFix(issue, issue.suggestions[0].text);
                            }}
                            className="text-sm font-semibold text-slate-900 dark:text-slate-100 hover:text-red-700 dark:hover:text-red-400 underline decoration-slate-300 dark:decoration-slate-600 underline-offset-2 cursor-pointer"
                          >
                            {issue.suggestions[0].text}
                          </button>
                        </>
                      )}
                    </div>

                    <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400 line-clamp-2">
                      {issue.explanation}
                    </p>
                  </div>
                ))
              )}
            </div>
          ) : (
            <div className="p-4 space-y-3 max-h-[490px] overflow-y-auto">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs text-slate-600 dark:text-slate-300 truncate font-medium">
                  {activeKeymap.name}
                </p>
                <button
                  type="button"
                  onClick={() => setShiftActive((s) => !s)}
                  className={`px-2.5 py-1 text-xs font-semibold rounded border transition-colors cursor-pointer whitespace-nowrap ${
                    shiftActive
                      ? 'bg-red-700 text-white border-red-700'
                      : 'bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700'
                  }`}
                >
                  {shiftActive ? 'Shift: ON' : 'Shift: OFF'}
                </button>
              </div>
              <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                Click any key tile to insert into the editor. Press <strong>/</strong> for halanta (्), <strong>.</strong> for Purna Biram (।), <strong>=</strong> for ZWJ, and <strong>+</strong> for ZWNJ.
              </p>

              <div className="grid grid-cols-5 gap-1.5">
                {activeKeymap.entries.slice(0, 32).map((entry) => {
                  const displayChar = shiftActive ? entry.shift : entry.normal;
                  const matraHint = shiftActive ? entry.shiftMatra : entry.matra;
                  return (
                    <button
                      key={entry.key}
                      type="button"
                      onClick={() => insertKeymapChar(entry.key)}
                      title={entry.note || `${entry.key} → ${entry.normal} | Shift+${entry.key} → ${entry.shift}`}
                      className="flex flex-col items-center justify-center rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 py-2 px-1 hover:border-red-700 dark:hover:border-red-500 hover:bg-white dark:hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                      <span className="font-mono text-[10px] text-slate-400 dark:text-slate-500">
                        {shiftActive ? entry.key.toUpperCase() : entry.key}
                      </span>
                      <span className="font-devanagari text-base font-semibold text-slate-900 dark:text-slate-100 leading-tight">
                        {displayChar === '\u200D' ? 'ZWJ' : displayChar === '\u200C' ? 'ZWNJ' : displayChar}
                      </span>
                      {matraHint && (
                        <span className="font-devanagari text-[10px] text-red-700 dark:text-red-400">
                          क{matraHint}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
