import {Download, RotateCcw, Upload, X} from 'lucide-react';
import React, {useRef} from 'react';
import {triggerBlobDownload} from '../engine/exporters';
import {WorkspaceState} from '../types';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  state: WorkspaceState;
  onUpdatePrefs: (patch: Partial<WorkspaceState['preferences']>) => void;
  onReplaceWorkspace: (next: WorkspaceState) => void;
  onResetAll: () => void;
  onNotify: (msg: string) => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  onClose,
  state,
  onUpdatePrefs,
  onReplaceWorkspace,
  onResetAll,
  onNotify,
}) => {
  const fileRef = useRef<HTMLInputElement | null>(null);

  if (!open) return null;

  const handleExportSnapshot = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], {type: 'application/json'});
    triggerBlobDownload(blob, 'nepspell-workspace-backup.json');
    onNotify('Exported offline workspace backup.');
  };

  const handleImportSnapshot = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text()) as WorkspaceState;
      if (!parsed.lexicon || !parsed.affixes || !parsed.keymaps) {
        onNotify('Invalid NepSpell backup JSON.');
        return;
      }
      onReplaceWorkspace(parsed);
      onNotify('Restored workspace snapshot offline.');
      onClose();
    } catch {
      onNotify('Failed to read backup JSON file.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
      <div className="w-full max-w-lg rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-5 py-3.5">
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            Offline Workspace Settings
          </h2>
          <button
            type="button"
            aria-label="Close settings"
            onClick={onClose}
            className="text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-5 text-xs">
          <div className="space-y-3">
            <label className="flex items-center justify-between gap-4 cursor-pointer">
              <div>
                <div className="font-semibold text-slate-900 dark:text-slate-100">
                  Noisy Channel Real-Word Context Model
                </div>
                <div className="text-slate-500 dark:text-slate-400">
                  Use local bigram/trigram probabilities to flag context mismatches (e.g. दिन/दीन).
                </div>
              </div>
              <input
                type="checkbox"
                checked={state.preferences.enableContextModel}
                onChange={(e) => onUpdatePrefs({enableContextModel: e.target.checked})}
                className="h-4 w-4 accent-red-700"
              />
            </label>

            <label className="flex items-center justify-between gap-4 cursor-pointer">
              <div>
                <div className="font-semibold text-slate-900 dark:text-slate-100">
                  Phrase &amp; Sentence Rules (Padyog / Agreement)
                </div>
                <div className="text-slate-500 dark:text-slate-400">
                  Evaluate official 2075 BS joining/splitting, honorifics, and Purna Biram.
                </div>
              </div>
              <input
                type="checkbox"
                checked={state.preferences.enablePhraseRules}
                onChange={(e) => onUpdatePrefs({enablePhraseRules: e.target.checked})}
                className="h-4 w-4 accent-red-700"
              />
            </label>
          </div>

          <div className="border-t border-slate-200 dark:border-slate-800 pt-4 space-y-2.5">
            <div className="font-semibold text-slate-900 dark:text-slate-100">
              Local Backup &amp; Restore
            </div>
            <p className="text-slate-500 dark:text-slate-400">
              All data lives strictly inside your browser storage. Export a JSON snapshot to move your custom words, MPP keymap edits, rules, and trained n-grams to another computer offline.
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={handleExportSnapshot}
                className="inline-flex items-center gap-1.5 rounded border border-slate-300 dark:border-slate-700 px-3 py-1.5 font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                Export Snapshot
              </button>
              <input
                ref={fileRef}
                type="file"
                accept=".json"
                onChange={handleImportSnapshot}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded border border-slate-300 dark:border-slate-700 px-3 py-1.5 font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" />
                Import Snapshot
              </button>
              <button
                type="button"
                onClick={() => {
                  onResetAll();
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 rounded border border-red-200 dark:border-red-900 px-3 py-1.5 font-semibold text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Defaults
              </button>
            </div>
          </div>

          <div className="border-t border-slate-200 dark:border-slate-800 pt-3 text-slate-500 dark:text-slate-400 flex items-center justify-between">
            <span>Ignored words: {state.preferences.ignoredWords.length}</span>
            {state.preferences.ignoredWords.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  onUpdatePrefs({ignoredWords: []});
                  onNotify('Cleared ignored words list.');
                }}
                className="text-red-700 dark:text-red-400 hover:underline cursor-pointer"
              >
                Clear ignored
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
