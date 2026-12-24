/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  BookOpen,
  FileDown,
  FileText,
  Menu,
  Moon,
  Scale,
  Settings,
  Sun,
  X,
} from 'lucide-react';
import {useEffect, useState} from 'react';
import {ContextStudio} from './components/ContextStudio';
import {DictionaryLab} from './components/DictionaryLab';
import {ExportHub} from './components/ExportHub';
import {OfficialGuide} from './components/OfficialGuide';
import {PWAInstallButton} from './components/PWAInstallButton';
import {SettingsModal} from './components/SettingsModal';
import {SAMPLE_DOCUMENTS} from './data/defaultRules';
import {clearWorkspace, loadWorkspace, saveWorkspace} from './storage';
import {LicenseType, WorkspaceState} from './types';

type ViewId = 'studio' | 'dictionary' | 'export' | 'guide';

const NAV_ITEMS: Array<{id: ViewId; label: string; icon: typeof FileText}> = [
  {id: 'studio', label: 'Context Studio', icon: FileText},
  {id: 'dictionary', label: 'Dictionary & Lab', icon: BookOpen},
  {id: 'export', label: 'Export Hub', icon: FileDown},
  {id: 'guide', label: 'Official Rules', icon: Scale},
];

const VIEW_TITLES: Record<ViewId, {title: string; subtitle: string}> = {
  studio: {
    title: 'Context Studio',
    subtitle: 'Unicode · MPP Romanized · Phonetic Roman · Official 2075 BS rules',
  },
  dictionary: {
    title: 'Dictionary, Keymap & Corpus Lab',
    subtitle: 'Manage lexicon entries, SFX/PFX affixes, phrase rules, MPP keys & n-grams',
  },
  export: {
    title: 'Cross-OS Export Hub',
    subtitle: 'Hunspell · LanguageTool · N-Gram · Desktop OS · Browser MV3 · Mobile · Local API',
  },
  guide: {
    title: 'Official Rules & Input Comparison',
    subtitle: 'Nepal Academy 2075 BS+ guidelines and MPP vs. Phonetic Roman reference',
  },
};

export default function App() {
  const [state, setState] = useState<WorkspaceState>(() => loadWorkspace());
  const [activeView, setActiveView] = useState<ViewId>('studio');
  const [documentText, setDocumentText] = useState<string>(SAMPLE_DOCUMENTS[0].text);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    saveWorkspace(state);
  }, [state]);

  useEffect(() => {
    const root = document.documentElement;
    if (state.preferences.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [state.preferences.theme]);

  const notify = (msg: string) => {
    setToast(msg);
  };

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2800);
    return () => clearTimeout(t);
  }, [toast]);

  const updatePrefs = (patch: Partial<WorkspaceState['preferences']>) => {
    setState((prev) => ({
      ...prev,
      preferences: {...prev.preferences, ...patch},
    }));
  };

  const handleAddWord = (word: string, roman?: string) => {
    const clean = word.trim().normalize('NFC');
    if (!clean) return;
    setState((prev) => {
      if (prev.lexicon.some((e) => e.word.normalize('NFC') === clean)) return prev;
      return {
        ...prev,
        lexicon: [
          {
            id: `usr-${Date.now()}`,
            word: clean,
            romanized: roman ? [roman.toLowerCase()] : [],
            flags: 'K',
            pos: 'NOUN',
            origin: 'custom',
            meaning: 'User dictionary entry',
          },
          ...prev.lexicon,
        ],
      };
    });
    notify(`Added "${clean}" to offline dictionary.`);
  };

  const handleIgnoreWord = (word: string) => {
    const clean = word.trim().normalize('NFC');
    setState((prev) => ({
      ...prev,
      preferences: {
        ...prev.preferences,
        ignoredWords: Array.from(new Set([...prev.preferences.ignoredWords, clean])),
      },
    }));
    notify(`Ignored "${clean}".`);
  };

  const handleResetAll = () => {
    const fresh = clearWorkspace();
    setState(fresh);
    setDocumentText(SAMPLE_DOCUMENTS[0].text);
    notify('Reset workspace to default offline Nepali lexicon and rules.');
  };

  const meta = VIEW_TITLES[activeView];

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-950/40 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Left Sidebar Navigation */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-[240px] flex flex-col border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between px-5 h-16 border-b border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setActiveView('studio')}
            className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
          >
            NepSpell
          </button>
          <button
            type="button"
            aria-label="Close navigation"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveView(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-red-50 dark:bg-red-950/35 text-red-700 dark:text-red-400 font-semibold'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 dark:border-slate-800 px-5 py-4 space-y-1 text-xs text-slate-500 dark:text-slate-400">
          <div className="font-semibold text-slate-700 dark:text-slate-300">
            100% Offline Runtime
          </div>
          <div className="tabular-nums">
            {state.lexicon.length} roots · {state.phraseRules.filter((r) => r.enabled).length} rules
          </div>
          <div className="text-[11px] text-slate-400 dark:text-slate-500">
            Zero cloud · Zero telemetry
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="h-16 flex items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 sm:px-6 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open navigation"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden text-slate-600 dark:text-slate-300 hover:text-slate-900 cursor-pointer shrink-0"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                {meta.title}
              </h1>
              <p className="hidden md:block text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {meta.subtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton />
            <button
              type="button"
              aria-label="Toggle color theme"
              onClick={() =>
                updatePrefs({theme: state.preferences.theme === 'dark' ? 'light' : 'dark'})
              }
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              {state.preferences.theme === 'dark' ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>
            <button
              type="button"
              aria-label="Open workspace settings"
              onClick={() => setSettingsOpen(true)}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <Settings className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Active View Viewport */}
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-[1440px] w-full mx-auto">
          {activeView === 'studio' && (
            <ContextStudio
              text={documentText}
              onTextChange={setDocumentText}
              state={state}
              onUpdatePrefs={updatePrefs}
              onAddWord={handleAddWord}
              onIgnoreWord={handleIgnoreWord}
              onNotify={notify}
            />
          )}

          {activeView === 'dictionary' && (
            <DictionaryLab
              state={state}
              onUpdateState={setState}
              onNotify={notify}
            />
          )}

          {activeView === 'export' && (
            <ExportHub
              state={state}
              onUpdateLicense={(license: LicenseType) => updatePrefs({license})}
              onNotify={notify}
            />
          )}

          {activeView === 'guide' && <OfficialGuide state={state} />}
        </main>
      </div>

      {/* Settings Modal */}
      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        state={state}
        onUpdatePrefs={updatePrefs}
        onReplaceWorkspace={(next) => setState(next)}
        onResetAll={handleResetAll}
        onNotify={notify}
      />

      {/* Quiet Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 rounded-md border border-slate-800 bg-slate-900 dark:border-slate-200 dark:bg-slate-100 px-4 py-2.5 text-xs font-medium text-white dark:text-slate-900 shadow-lg"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
