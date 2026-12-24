import {Copy, Download, Package} from 'lucide-react';
import React, {useMemo, useState} from 'react';
import {
  buildExportBundle,
  downloadBundleZip,
  downloadSingleFile,
  ExportTargetId,
} from '../engine/exporters';
import {LicenseType, WorkspaceState} from '../types';

interface ExportHubProps {
  state: WorkspaceState;
  onUpdateLicense: (license: LicenseType) => void;
  onNotify: (msg: string) => void;
}

const TARGETS: Array<{id: ExportTargetId; label: string; short: string}> = [
  {id: 'hunspell', label: 'Hunspell (.aff / .dic)', short: 'Linux · LibreOffice · Firefox · VS Code'},
  {id: 'languagetool', label: 'LanguageTool grammar.xml', short: 'Phrase & sentence rules'},
  {id: 'ngram', label: 'N-Gram Context Model', short: 'Noisy channel JSON + scorer'},
  {id: 'mpp-keymap', label: 'MPP Keymap Profile', short: 'Editable layout JSON'},
  {id: 'desktop-os', label: 'Windows, macOS & Linux', short: 'UTF-16LE BOM + OS scripts'},
  {id: 'extension', label: 'Browser Extension (MV3)', short: 'Chrome · Edge · Firefox .zip'},
  {id: 'mobile-keyboard', label: 'Android & iOS Keyboards', short: 'Gboard TSV + iOS .plist'},
  {id: 'offline-api', label: 'Offline Local API & CLI', short: 'OpenAPI 3.1 + Node server'},
];

export const ExportHub: React.FC<ExportHubProps> = ({
  state,
  onUpdateLicense,
  onNotify,
}) => {
  const [selectedTarget, setSelectedTarget] = useState<ExportTargetId>('hunspell');
  const [selectedFileIndex, setSelectedFileIndex] = useState(0);
  const [zipping, setZipping] = useState(false);

  const bundle = useMemo(
    () => buildExportBundle(selectedTarget, state),
    [selectedTarget, state],
  );

  const activeFile = bundle.files[Math.min(selectedFileIndex, bundle.files.length - 1)];

  const handleCopyPreview = async () => {
    try {
      await navigator.clipboard.writeText(activeFile.previewText);
      onNotify(`Copied ${activeFile.filename} preview.`);
    } catch {
      onNotify('Clipboard unavailable in this browser context.');
    }
  };

  const handleDownloadZip = async () => {
    setZipping(true);
    try {
      await downloadBundleZip(bundle);
      onNotify(`Downloaded ${bundle.zipFilename}`);
    } finally {
      setZipping(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
        <p className="text-xs text-slate-600 dark:text-slate-400">
          Every export compiles synchronously from your current offline lexicon ({state.lexicon.length} roots), affix rules, phrase rules, keymap, and trained n-grams.
        </p>
        <div className="flex items-center gap-2">
          <label htmlFor="export-license" className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
            License header
          </label>
          <select
            id="export-license"
            value={state.preferences.license}
            onChange={(e) => onUpdateLicense(e.target.value as LicenseType)}
            className="rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer"
          >
            <option value="MPL-2.0">MPL-2.0</option>
            <option value="MIT">MIT</option>
            <option value="GPL-3.0">GPL-3.0</option>
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Target Selector */}
        <div className="lg:col-span-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
          {TARGETS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setSelectedTarget(t.id);
                setSelectedFileIndex(0);
              }}
              className={`w-full text-left px-4 py-3 transition-colors cursor-pointer ${
                selectedTarget === t.id
                  ? 'bg-slate-100/90 dark:bg-slate-800/80'
                  : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
              }`}
            >
              <div
                className={`text-sm font-semibold ${
                  selectedTarget === t.id
                    ? 'text-red-700 dark:text-red-400'
                    : 'text-slate-900 dark:text-slate-100'
                }`}
              >
                {t.label}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{t.short}</div>
            </button>
          ))}
        </div>

        {/* Right Preview & Download */}
        <div className="lg:col-span-8 space-y-4">
          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {bundle.title}
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                  {bundle.subtitle}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-500 mt-1">
                  {bundle.compatibility}
                </p>
              </div>
              <button
                type="button"
                disabled={zipping}
                onClick={handleDownloadZip}
                className="inline-flex items-center gap-1.5 rounded-md bg-red-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-800 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Package className="h-3.5 w-3.5" />
                {zipping ? 'Bundling…' : `Download .zip`}
              </button>
            </div>

            {/* File tabs */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-0">
              <div className="flex flex-wrap items-center gap-1">
                {bundle.files.map((file, idx) => (
                  <button
                    key={file.filename}
                    type="button"
                    onClick={() => setSelectedFileIndex(idx)}
                    className={`px-3 py-2 font-mono text-xs border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                      idx === selectedFileIndex
                        ? 'border-red-700 dark:border-red-500 text-slate-900 dark:text-slate-100 font-semibold'
                        : 'border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    {file.filename}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2 pb-1.5">
                <button
                  type="button"
                  onClick={handleCopyPreview}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  <Copy className="h-3.5 w-3.5" />
                  Copy
                </button>
                <button
                  type="button"
                  onClick={() => {
                    downloadSingleFile(activeFile);
                    onNotify(`Downloaded ${activeFile.filename}`);
                  }}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 dark:text-red-400 hover:underline cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  Save file
                </button>
              </div>
            </div>

            <pre className="font-mono text-xs leading-relaxed rounded-md border border-slate-200 dark:border-slate-800 bg-slate-950 text-slate-100 p-4 max-h-[320px] overflow-auto whitespace-pre">
              {activeFile.previewText}
            </pre>

            <div className="border-t border-slate-100 dark:border-slate-800 pt-3">
              <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100 mb-2">
                Offline Installation Notes
              </h3>
              <ol className="list-decimal list-inside space-y-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                {bundle.installSteps.map((step, i) => (
                  <li key={i}>{step}</li>
                ))}
              </ol>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
