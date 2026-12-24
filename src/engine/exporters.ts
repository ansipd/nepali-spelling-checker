import JSZip from 'jszip';
import {LicenseType, WorkspaceState} from '../types';
import {expandRootWithAffixes} from './morphology';

export type ExportTargetId =
  | 'hunspell'
  | 'languagetool'
  | 'ngram'
  | 'mpp-keymap'
  | 'desktop-os'
  | 'extension'
  | 'mobile-keyboard'
  | 'offline-api';

export interface ExportArtifactFile {
  filename: string;
  mime: string;
  content: string | Uint8Array;
  previewText: string;
  language: string;
}

export interface ExportTargetBundle {
  id: ExportTargetId;
  title: string;
  subtitle: string;
  compatibility: string;
  zipFilename: string;
  files: ExportArtifactFile[];
  installSteps: string[];
}

function licenseHeader(license: LicenseType, commentChar = '#'): string {
  const year = new Date().getFullYear();
  return [
    `${commentChar} Generated offline by NepSpell (${year})`,
    `${commentChar} License: ${license}`,
    `${commentChar} Standard: Nepal Academy Nepali Brihat Shabdakosh (2075 BS+)`,
  ].join('\n');
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Encode text as UTF-16LE with BOM (required by Microsoft Word / Windows Custom Dictionaries).
 */
function encodeUtf16LEWithBOM(str: string): Uint8Array {
  const buf = new Uint8Array(2 + str.length * 2);
  buf[0] = 0xff;
  buf[1] = 0xfe;
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    buf[2 + i * 2] = code & 0xff;
    buf[2 + i * 2 + 1] = (code >> 8) & 0xff;
  }
  return buf;
}

export function generateHunspellAff(state: WorkspaceState): string {
  const lines: string[] = [
    licenseHeader(state.preferences.license, '#'),
    'SET UTF-8',
    'LANG ne_NP',
    'TRY ारिनतसकलेमदपबवहयगचजधभशषठडढणङञउऊइईएऐओऔंँ्',
    'WORDCHARS ःंँ्‍‌',
    '',
  ];

  // REP rules from orthographic/official confusion rules
  const repRules = state.confusionRules.filter((r) => /[\u0900-\u097F]/.test(r.wrong));
  lines.push(`# Common orthographic & official replacement rules`);
  lines.push(`REP ${repRules.length}`);
  for (const r of repRules) {
    lines.push(`REP ${r.wrong} ${r.correct}`);
  }
  lines.push('');

  // SFX / PFX rules
  for (const group of state.affixes) {
    lines.push(`# ${group.label}`);
    lines.push(`${group.type} ${group.flag} ${group.crossProduct ? 'Y' : 'N'} ${group.rules.length}`);
    for (const rule of group.rules) {
      lines.push(`${group.type} ${group.flag} ${rule.strip || '0'} ${rule.add} ${rule.condition || '.'}`);
    }
    lines.push('');
  }

  return lines.join('\n');
}

export function generateHunspellDic(state: WorkspaceState): string {
  const lines: string[] = [];
  const sorted = [...state.lexicon].sort((a, b) => a.word.localeCompare(b.word, 'ne'));
  for (const entry of sorted) {
    const word = entry.word.normalize('NFC');
    lines.push(entry.flags ? `${word}/${entry.flags}` : word);
  }
  return `${lines.length}\n${lines.join('\n')}\n`;
}

export function generateFlatWordlist(state: WorkspaceState): string {
  const set = new Set<string>();
  for (const entry of state.lexicon) {
    set.add(entry.word.normalize('NFC'));
    for (const expanded of expandRootWithAffixes(entry, state.affixes)) {
      set.add(expanded.surface);
    }
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b, 'ne')).join('\n') + '\n';
}

export function generateLanguageToolXML(state: WorkspaceState): string {
  const activeRules = state.phraseRules.filter((r) => r.enabled);
  const categories = new Map<string, typeof activeRules>();
  for (const rule of activeRules) {
    if (!categories.has(rule.category)) categories.set(rule.category, []);
    categories.get(rule.category)!.push(rule);
  }

  const parts: string[] = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<!-- Generated offline by NepSpell | License: ${state.preferences.license} | Profile: ${state.preferences.profile} -->`,
    '<rules lang="ne" xsi:noNamespaceSchemaLocation="../../../../../../languagetool-core/src/main/resources/org/languagetool/rules/rules.xsd" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">',
  ];

  for (const [cat, rules] of categories.entries()) {
    parts.push(`  <category id="NE_${cat.toUpperCase().replace(/[^A-Z0-9]/g, '_')}" name="${escapeXml(cat)}">`);
    for (const r of rules) {
      parts.push(`    <rule id="${escapeXml(r.id.toUpperCase())}" name="${escapeXml(r.name)}">`);
      if (r.isRegex) {
        parts.push(`      <regexp>${escapeXml(r.pattern)}</regexp>`);
      } else {
        const toks = r.pattern.split(/\s+/).filter(Boolean);
        parts.push('      <pattern>');
        for (const t of toks) {
          parts.push(`        <token>${escapeXml(t)}</token>`);
        }
        parts.push('      </pattern>');
      }
      parts.push(
        `      <message>${escapeXml(r.explanation)} (${escapeXml(r.nepaliNote)}) <suggestion>${escapeXml(r.replacement)}</suggestion></message>`,
      );
      parts.push(`      <short>${escapeXml(r.standardRef)}</short>`);
      parts.push('    </rule>');
    }
    parts.push('  </category>');
  }

  parts.push('</rules>\n');
  return parts.join('\n');
}

export function generateNgramJson(state: WorkspaceState): string {
  return JSON.stringify(
    {
      meta: {
        generator: 'NepSpell Offline',
        license: state.preferences.license,
        reference: 'Luitel et al. (2024) Noisy Channel Contextual Spelling Correction',
        totalTokens: state.ngrams.totalTokens,
        corpusLabel: state.ngrams.corpusLabel,
        updatedAt: state.ngrams.updatedAt,
      },
      unigrams: state.ngrams.unigrams,
      bigrams: state.ngrams.bigrams,
      trigrams: state.ngrams.trigrams,
    },
    null,
    2,
  );
}

export function generateNoisyChannelScorer(): string {
  return `// Zero-dependency offline Noisy Channel scorer (Luitel et al., 2024)
import fs from 'node:fs';

const model = JSON.parse(fs.readFileSync(new URL('./ne_NP.ngram.json', import.meta.url), 'utf8'));

export function scoreContext(word, prev1 = null, prev2 = null) {
  const vocab = Math.max(100, Object.keys(model.unigrams).length);
  const total = Math.max(1, model.meta.totalTokens);
  let score = Math.log(((model.unigrams[word] || 0) + 0.5) / (total + vocab * 0.5));
  if (prev1) {
    const bg = model.bigrams[\`\${prev1} \${word}\`] || 0;
    const prev = model.unigrams[prev1] || 0;
    score += 1.4 * Math.log((bg + 0.15) / (prev + vocab * 0.15));
  }
  if (prev2 && prev1) {
    const tg = model.trigrams[\`\${prev2} \${prev1} \${word}\`] || 0;
    const pbg = model.bigrams[\`\${prev2} \${prev1}\`] || 0;
    if (tg > 0) score += 1.8 * Math.log((tg + 0.2) / (pbg + vocab * 0.2));
  }
  return score;
}

if (process.argv[2]) {
  const [word, prev1, prev2] = process.argv.slice(2);
  console.log({ word, prev1, prev2, logProb: Number(scoreContext(word, prev1, prev2).toFixed(4)) });
}
`;
}

export function generateAndroidTSV(state: WorkspaceState): string {
  const lines = ['# Gboard / AOSP / Heliboard Personal Dictionary (UTF-8 TSV)', '# Format: shortcut\\tword\\tlocale'];
  for (const entry of state.lexicon) {
    if (entry.romanized.length === 0) {
      lines.push(`\t${entry.word.normalize('NFC')}\tne`);
    } else {
      for (const r of entry.romanized.slice(0, 2)) {
        lines.push(`${r}\t${entry.word.normalize('NFC')}\tne`);
      }
    }
  }
  return lines.join('\n') + '\n';
}

export function generateIOSPlist(state: WorkspaceState): string {
  const items: string[] = [];
  for (const entry of state.lexicon) {
    const shortcut = entry.romanized[0];
    if (!shortcut) continue;
    items.push(
      `  <dict>
    <key>phrase</key>
    <string>${escapeXml(entry.word.normalize('NFC'))}</string>
    <key>shortcut</key>
    <string>${escapeXml(shortcut)}</string>
  </dict>`,
    );
  }
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<array>
${items.join('\n')}
</array>
</plist>
`;
}

export function buildExportBundle(targetId: ExportTargetId, state: WorkspaceState): ExportTargetBundle {
  const aff = generateHunspellAff(state);
  const dic = generateHunspellDic(state);
  const flatWords = generateFlatWordlist(state);
  const activeKeymap = state.keymaps.find((k) => k.id === state.preferences.activeKeymapId) ?? state.keymaps[0];
  const expandedCount = flatWords.trim().split('\n').filter(Boolean).length;

  switch (targetId) {
    case 'hunspell':
      return {
        id: 'hunspell',
        title: 'Hunspell Dictionary Package',
        subtitle: 'ne_NP.aff + ne_NP.dic with UTF-8 affix rules and REP table',
        compatibility: 'Linux · LibreOffice · Firefox · Thunderbird · VS Code · LaTeX',
        zipFilename: 'nepspell-hunspell-ne_NP.zip',
        files: [
          {filename: 'ne_NP.aff', mime: 'text/plain;charset=utf-8', content: aff, previewText: aff, language: 'text'},
          {filename: 'ne_NP.dic', mime: 'text/plain;charset=utf-8', content: dic, previewText: dic, language: 'text'},
          {
            filename: 'install.sh',
            mime: 'text/x-sh',
            content: `#!/usr/bin/env bash\nset -e\nTARGET="\${HOME}/.local/share/hunspell"\nmkdir -p "$TARGET"\ncp ne_NP.aff ne_NP.dic "$TARGET/"\necho "Installed ne_NP Hunspell dictionary to $TARGET"\n`,
            previewText: `#!/usr/bin/env bash\nset -e\nTARGET="\${HOME}/.local/share/hunspell"\nmkdir -p "$TARGET"\ncp ne_NP.aff ne_NP.dic "$TARGET/"\necho "Installed ne_NP Hunspell dictionary to $TARGET"\n`,
            language: 'bash',
          },
        ],
        installSteps: [
          'Linux: copy ne_NP.aff and ne_NP.dic to ~/.local/share/hunspell/ (or run bash install.sh).',
          'macOS: copy both files into ~/Library/Spelling/ and select Nepali in System Settings → Keyboard → Spelling.',
          'LibreOffice: Tools → Extension Manager or place in LibreOffice share/extensions/dict-ne/.',
          'VS Code: point Spell Right or cSpell custom dictionaries to ne_NP.dic / ne_NP.aff.',
        ],
      };

    case 'languagetool': {
      const xml = generateLanguageToolXML(state);
      return {
        id: 'languagetool',
        title: 'LanguageTool Phrase & Grammar XML',
        subtitle: 'Declarative Padyog/Padbiyog, honorific, real-word & punctuation rules',
        compatibility: 'LanguageTool Offline · LibreOffice Extension · Obsidian · VS Code',
        zipFilename: 'nepspell-languagetool-ne.zip',
        files: [
          {filename: 'grammar.xml', mime: 'application/xml', content: xml, previewText: xml, language: 'xml'},
        ],
        installSteps: [
          'Run LanguageTool locally offline (java -cp languagetool-server.jar org.languagetool.server.HTTPServer --port 8081).',
          'Place grammar.xml under org/languagetool/rules/ne/grammar.xml in your local LanguageTool build.',
          'All Padyog/Padbiyog, honorific SOV, and Purna Biram rules evaluate with zero internet access.',
        ],
      };
    }

    case 'ngram': {
      const json = generateNgramJson(state);
      const scorer = generateNoisyChannelScorer();
      return {
        id: 'ngram',
        title: 'Local N-Gram Context Model',
        subtitle: `Unigrams, bigrams & trigrams (${state.ngrams.totalTokens} tokens) + standalone scorer`,
        compatibility: 'Node.js · Python · Browser Offline Apps · Noisy Channel Pipelines',
        zipFilename: 'nepspell-ngram-model.zip',
        files: [
          {filename: 'ne_NP.ngram.json', mime: 'application/json', content: json, previewText: json.slice(0, 6000), language: 'json'},
          {filename: 'noisy-channel.mjs', mime: 'text/javascript', content: scorer, previewText: scorer, language: 'javascript'},
        ],
        installSteps: [
          'Unzip ne_NP.ngram.json and noisy-channel.mjs into your offline project.',
          'Run: node noisy-channel.mjs दिन हरेक (scores "दिन" after "हरेक" offline).',
          'Train on more local .txt files inside NepSpell → Dictionary & Corpus Lab before re-exporting.',
        ],
      };
    }

    case 'mpp-keymap': {
      const kmJson = JSON.stringify(
        {
          generator: 'NepSpell Offline',
          license: state.preferences.license,
          profile: activeKeymap,
        },
        null,
        2,
      );
      const readme = `# ${activeKeymap.name}\n\n${activeKeymap.description}\n\n## Key Controls\n- '/' : Halanta (virama ्)\n- '.' : Purna Biram (।)\n- '=' : Zero-Width Joiner (ZWJ)\n- '+' : Zero-Width Non-Joiner (ZWNJ)\n\n## OS Setup\n- Windows: Install Madan Puraskar Pustakalaya Nepali Romanized (.klc / setup.exe).\n- macOS: Place Nepali Romanized .keylayout in ~/Library/Keyboard Layouts/ and enable in Input Sources.\n- Linux: Use ibus-m17n (ne-rom) or Keyman for Linux with nepali_romanized.kmp.\n`;
      return {
        id: 'mpp-keymap',
        title: 'MPP Nepali Romanized Keymap',
        subtitle: `Editable 1-to-1 keystroke profile (${activeKeymap.entries.length} keys)`,
        compatibility: 'Windows · macOS · Linux (IBus/XKB) · Keyman · Custom Apps',
        zipFilename: 'nepspell-mpp-keymap.zip',
        files: [
          {filename: 'mpp-romanized.json', mime: 'application/json', content: kmJson, previewText: kmJson, language: 'json'},
          {filename: 'README.md', mime: 'text/markdown', content: readme, previewText: readme, language: 'markdown'},
        ],
        installSteps: [
          'Customize any key inside Dictionary & Keymap Lab to match your exact OS layout.',
          'Export mpp-romanized.json to back up or share across team computers.',
          'Import it into NepSpell on any machine to keep wrong-layout recovery identical.',
        ],
      };
    }

    case 'desktop-os': {
      const utf16Bytes = encodeUtf16LEWithBOM(flatWords.replace(/\n/g, '\r\n'));
      const macScript = `#!/usr/bin/env bash\nset -e\nmkdir -p "$HOME/Library/Spelling"\ncp ne_NP.aff ne_NP.dic "$HOME/Library/Spelling/"\necho "Installed Nepali spelling dictionary to ~/Library/Spelling/"\n`;
      const linuxScript = `#!/usr/bin/env bash\nset -e\nmkdir -p "$HOME/.local/share/hunspell"\ncp ne_NP.aff ne_NP.dic "$HOME/.local/share/hunspell/"\necho "Installed Nepali spelling dictionary to ~/.local/share/hunspell/"\n`;
      return {
        id: 'desktop-os',
        title: 'Windows, macOS & Linux System Pack',
        subtitle: `UTF-16LE Word custom dictionary (${expandedCount} expanded words) + OS scripts`,
        compatibility: 'Microsoft Word · Windows · macOS Apple Spelling · Linux Desktop',
        zipFilename: 'nepspell-desktop-os-pack.zip',
        files: [
          {
            filename: 'windows-word-custom.dic',
            mime: 'application/octet-stream',
            content: utf16Bytes,
            previewText: `# Binary UTF-16LE with BOM (${expandedCount} expanded Devanagari words)\n` + flatWords.slice(0, 2000),
            language: 'text',
          },
          {filename: 'macos-LocalDictionary.txt', mime: 'text/plain;charset=utf-8', content: flatWords, previewText: flatWords.slice(0, 2000), language: 'text'},
          {filename: 'install-macos.sh', mime: 'text/x-sh', content: macScript, previewText: macScript, language: 'bash'},
          {filename: 'install-linux.sh', mime: 'text/x-sh', content: linuxScript, previewText: linuxScript, language: 'bash'},
          {filename: 'ne_NP.aff', mime: 'text/plain;charset=utf-8', content: aff, previewText: aff.slice(0, 2000), language: 'text'},
          {filename: 'ne_NP.dic', mime: 'text/plain;charset=utf-8', content: dic, previewText: dic.slice(0, 2000), language: 'text'},
        ],
        installSteps: [
          'Windows / Word: File → Options → Proofing → Custom Dictionaries → Add windows-word-custom.dic.',
          'macOS: Run bash install-macos.sh or append macos-LocalDictionary.txt to ~/Library/Spelling/LocalDictionary.',
          'Linux: Run bash install-linux.sh to install ne_NP into ~/.local/share/hunspell/.',
        ],
      };
    }

    case 'extension': {
      const manifest = JSON.stringify(
        {
          manifest_version: 3,
          name: 'NepSpell Offline Nepali Checker',
          version: '1.0.0',
          description: '100% offline Nepali spelling, Padyog/Padbiyog & Romanized checker for web text fields.',
          permissions: ['activeTab', 'storage'],
          action: {default_popup: 'popup.html', default_title: 'NepSpell Offline'},
          content_scripts: [
            {
              matches: ['<all_urls>'],
              js: ['content.js'],
              run_at: 'document_idle',
            },
          ],
          web_accessible_resources: [
            {
              resources: ['dictionary.json', 'rules.json'],
              matches: ['<all_urls>'],
            },
          ],
        },
        null,
        2,
      );

      const popupHtml = `<!doctype html>
<html>
<head><meta charset="utf-8"><style>
body{font-family:system-ui,sans-serif;width:300px;padding:12px;margin:0;color:#0f172a}
h3{margin:0 0 8px;font-size:14px;color:#b91c1c}
textarea{width:100%;height:110px;padding:8px;box-sizing:border-box;border:1px solid #cbd5e1;border-radius:6px}
button{margin-top:8px;width:100%;padding:8px;background:#b91c1c;color:#fff;border:0;border-radius:6px;cursor:pointer;font-weight:600}
pre{font-size:12px;white-space:pre-wrap;margin-top:8px;color:#334155}
</style></head>
<body>
<h3>NepSpell Offline Check</h3>
<textarea id="txt" placeholder="Paste Nepali or Romanized text..."></textarea>
<button id="check">Check &amp; Fix Offline</button>
<pre id="out"></pre>
<script src="popup.js"></script>
</body>
</html>`;

      const popupJs = `Promise.all([
  fetch(chrome.runtime.getURL('dictionary.json')).then(r => r.json()),
  fetch(chrome.runtime.getURL('rules.json')).then(r => r.json())
]).then(([dict, rules]) => {
  const repMap = new Map(rules.replacements.map(r => [r.wrong, r.correct]));
  document.getElementById('check').addEventListener('click', () => {
    let text = document.getElementById('txt').value.normalize('NFC');
    let fixes = 0;
    for (const [wrong, correct] of repMap.entries()) {
      if (text.includes(wrong)) { text = text.split(wrong).join(correct); fixes++; }
    }
    text = text.replace(/([\\u0900-\\u097F]+)\\s+(ले|लाई|बाट|देखि|को|का|की|मा)/g, (m, a, b) => { fixes++; return a + b; });
    text = text.replace(/([\\u0900-\\u097F]+)\\.(?=\\s|$)/g, (m, a) => { fixes++; return a + '।'; });
    document.getElementById('txt').value = text;
    document.getElementById('out').textContent = fixes ? \`Applied \${fixes} offline fixes.\` : \`No issues found across \${dict.words.length} offline entries.\`;
  });
});`;

      const contentJs = `// NepSpell MV3 Offline Content Helper
console.debug('NepSpell offline bundle loaded (zero network calls).');
`;

      const dictJson = JSON.stringify(
        {
          license: state.preferences.license,
          words: flatWords.trim().split('\n').filter(Boolean),
          romanMap: Object.fromEntries(
            state.lexicon.flatMap((e) => e.romanized.map((r) => [r.toLowerCase(), e.word])),
          ),
        },
        null,
        2,
      );

      const rulesJson = JSON.stringify(
        {
          profile: state.preferences.profile,
          replacements: state.confusionRules,
          phraseRules: state.phraseRules.filter((r) => r.enabled),
        },
        null,
        2,
      );

      return {
        id: 'extension',
        title: 'Browser Extension Starter (MV3)',
        subtitle: 'Complete offline Chrome / Edge / Brave / Firefox extension package',
        compatibility: 'Chrome · Edge · Brave · Opera · Firefox (MV3)',
        zipFilename: 'nepspell-browser-extension-mv3.zip',
        files: [
          {filename: 'manifest.json', mime: 'application/json', content: manifest, previewText: manifest, language: 'json'},
          {filename: 'popup.html', mime: 'text/html', content: popupHtml, previewText: popupHtml, language: 'html'},
          {filename: 'popup.js', mime: 'text/javascript', content: popupJs, previewText: popupJs, language: 'javascript'},
          {filename: 'content.js', mime: 'text/javascript', content: contentJs, previewText: contentJs, language: 'javascript'},
          {filename: 'dictionary.json', mime: 'application/json', content: dictJson, previewText: dictJson.slice(0, 2500), language: 'json'},
          {filename: 'rules.json', mime: 'application/json', content: rulesJson, previewText: rulesJson.slice(0, 2500), language: 'json'},
        ],
        installSteps: [
          'Unzip nepspell-browser-extension-mv3.zip to a local folder.',
          'Chrome / Edge: open chrome://extensions, enable Developer mode, click "Load unpacked".',
          'Select the unzipped folder. Zero network permissions are requested.',
        ],
      };
    }

    case 'mobile-keyboard': {
      const tsv = generateAndroidTSV(state);
      const plist = generateIOSPlist(state);
      return {
        id: 'mobile-keyboard',
        title: 'Android & iOS Keyboard Wordlists',
        subtitle: 'Gboard/Heliboard TSV + iOS Text Replacement .plist shortcuts',
        compatibility: 'Android (Gboard / AOSP / Heliboard) · iOS / iPadOS / macOS',
        zipFilename: 'nepspell-mobile-keyboards.zip',
        files: [
          {filename: 'android-personal-dictionary.txt', mime: 'text/tab-separated-values', content: tsv, previewText: tsv.slice(0, 4000), language: 'text'},
          {filename: 'ios-text-replacements.plist', mime: 'application/xml', content: plist, previewText: plist.slice(0, 4000), language: 'xml'},
        ],
        installSteps: [
          'Android (Gboard): Settings → Dictionary → Personal dictionary → Nepali → ⋮ → Import.',
          'iOS / macOS: System Settings → Keyboard → Text Replacements → drag ios-text-replacements.plist into the list.',
          'Typing everyday Roman shortcuts like "bhasha" or "vidyalaya" auto-expands to official Devanagari Unicode.',
        ],
      };
    }

    case 'offline-api': {
      const openApi = `openapi: 3.1.0
info:
  title: NepSpell Offline Local API
  version: 1.0.0
  description: Zero-internet local spellcheck, Padyog/Padbiyog & Romanized/MPP converter API.
  license:
    name: ${state.preferences.license}
servers:
  - url: http://127.0.0.1:4177
paths:
  /check:
    post:
      summary: Check Nepali Unicode, MPP keystrokes, or Phonetic Roman text offline
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              properties:
                text: { type: string }
                profile: { type: string, enum: [official-2075, academic, relaxed] }
      responses:
        "200":
          description: Issues and suggested fixes
`;
      const serverMjs = `// Standalone zero-dependency offline REST API server (Node 20+)
import http from 'node:http';
import fs from 'node:fs';

const rules = JSON.parse(fs.readFileSync(new URL('./rules.json', import.meta.url), 'utf8'));
const PORT = Number(process.env.PORT || 4177);

http.createServer((req, res) => {
  if (req.method === 'POST' && req.url === '/check') {
    let body = '';
    req.on('data', (chunk) => { body += chunk; });
    req.on('end', () => {
      const { text = '' } = JSON.parse(body || '{}');
      const hits = [];
      for (const r of rules.replacements) {
        if (text.includes(r.wrong)) hits.push({ wrong: r.wrong, correct: r.correct, reason: r.explanation });
      }
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ profile: rules.profile, issues: hits }, null, 2));
    });
    return;
  }
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ service: 'nepspell-offline', status: 'ready' }));
}).listen(PORT, '127.0.0.1', () => {
  console.log(\`NepSpell Offline API listening on http://127.0.0.1:\${PORT}\`);
});
`;
      const rulesJson = JSON.stringify(
        {profile: state.preferences.profile, replacements: state.confusionRules},
        null,
        2,
      );
      return {
        id: 'offline-api',
        title: 'Offline Local API & CLI Spec',
        subtitle: 'OpenAPI 3.1 schema + zero-dependency Node server bound to 127.0.0.1',
        compatibility: 'CI/CD · Local Microservice · Electron · Python / Go / Rust Clients',
        zipFilename: 'nepspell-offline-api-cli.zip',
        files: [
          {filename: 'openapi.yaml', mime: 'text/yaml', content: openApi, previewText: openApi, language: 'yaml'},
          {filename: 'server.mjs', mime: 'text/javascript', content: serverMjs, previewText: serverMjs, language: 'javascript'},
          {filename: 'rules.json', mime: 'application/json', content: rulesJson, previewText: rulesJson.slice(0, 3000), language: 'json'},
        ],
        installSteps: [
          'Unzip and run: node server.mjs (binds strictly to 127.0.0.1:4177 offline).',
          'Test via CLI: curl -X POST http://127.0.0.1:4177/check -H "Content-Type: application/json" -d \'{"text":"नेपाली भासा"}\'.',
          'Use Hunspell CLI directly with exported files: hunspell -d ne_NP -i UTF-8 document.txt.',
        ],
      };
    }
  }
}

export async function downloadBundleZip(bundle: ExportTargetBundle): Promise<void> {
  const zip = new JSZip();
  for (const file of bundle.files) {
    zip.file(file.filename, file.content);
  }
  const blob = await zip.generateAsync({type: 'blob'});
  triggerBlobDownload(blob, bundle.zipFilename);
}

export function downloadSingleFile(file: ExportArtifactFile): void {
  const part: BlobPart =
    typeof file.content === 'string'
      ? file.content
      : new Uint8Array(file.content);
  const blob = new Blob([part], {type: file.mime});
  triggerBlobDownload(blob, file.filename);
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
