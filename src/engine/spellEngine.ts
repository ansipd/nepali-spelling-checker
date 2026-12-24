import {
  ConfusionRule,
  DocumentAudit,
  Issue,
  NGramModel,
  Suggestion,
  WorkspaceState,
} from '../types';
import {compileMorphology, inverseStem} from './morphology';
import {
  buildRomanLexiconMap,
  decodeMPPString,
  detectTokenScript,
  transliteratePhoneticRoman,
} from './mppAndRoman';

const CONFUSABLE_GROUPS: string[][] = [
  ['इ', 'ई'],
  ['ि', 'ी'],
  ['उ', 'ऊ'],
  ['ु', 'ू'],
  ['ब', 'व'],
  ['श', 'ष', 'स'],
  ['ट', 'त'],
  ['ठ', 'थ'],
  ['ड', 'द'],
  ['ढ', 'ध'],
  ['ण', 'न'],
  ['ं', 'ँ'],
  ['ङ', 'ञ', 'ण', 'न', 'म', 'ं'],
];

const CONFUSABLE_MAP = new Map<string, Set<string>>();
for (const group of CONFUSABLE_GROUPS) {
  for (const a of group) {
    if (!CONFUSABLE_MAP.has(a)) CONFUSABLE_MAP.set(a, new Set());
    for (const b of group) {
      if (a !== b) CONFUSABLE_MAP.get(a)!.add(b);
    }
  }
}

/**
 * Weighted Devanagari-aware edit distance for the Noisy Channel Error Model P(X | W).
 * Lower substitution cost for Nepali orthographic slips (इ/ई, ब/व, श/ष/स) & MPP Shift slips (त/ट, द/ड, न/ण).
 */
export function weightedDevanagariDistance(a: string, b: string): number {
  const s = a.normalize('NFC');
  const t = b.normalize('NFC');
  const m = s.length;
  const n = t.length;
  if (m === 0) return n;
  if (n === 0) return m;
  if (Math.abs(m - n) > 3) return 99;

  const dp: number[][] = Array.from({length: m + 1}, () => new Array<number>(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const ca = s[i - 1];
      const cb = t[j - 1];
      let subCost = 1;
      if (ca === cb) {
        subCost = 0;
      } else if (CONFUSABLE_MAP.get(ca)?.has(cb)) {
        subCost = 0.35; // Nepali orthographic / MPP Shift slip
      } else if (ca === '्' || cb === '्') {
        subCost = 0.55; // MPP halanta slip
      }

      dp[i][j] = Math.min(
        dp[i - 1][j] + (ca === '्' ? 0.55 : 1),
        dp[i][j - 1] + (cb === '्' ? 0.55 : 1),
        dp[i - 1][j - 1] + subCost,
      );
    }
  }

  return dp[m][n];
}

/**
 * Smoothed backoff Bigram/Trigram Language Model log-probability estimate P(w | w_prev2, w_prev1).
 * Inspired by Luitel et al. (2024) Noisy Channel contextual spelling correction.
 */
export function scoreContextProbability(
  word: string,
  prev1: string | null,
  prev2: string | null,
  next1: string | null,
  ngrams: NGramModel,
): number {
  const vocabSize = Math.max(100, Object.keys(ngrams.unigrams).length);
  const total = Math.max(1, ngrams.totalTokens);

  const uniCount = ngrams.unigrams[word] || 0;
  let score = Math.log((uniCount + 0.5) / (total + vocabSize * 0.5));

  if (prev1) {
    const bgCount = ngrams.bigrams[`${prev1} ${word}`] || 0;
    const prevCount = ngrams.unigrams[prev1] || 0;
    const bgProb = (bgCount + 0.15) / (prevCount + vocabSize * 0.15);
    score += 1.4 * Math.log(bgProb);
  }

  if (prev2 && prev1) {
    const tgCount = ngrams.trigrams[`${prev2} ${prev1} ${word}`] || 0;
    const prevBgCount = ngrams.bigrams[`${prev2} ${prev1}`] || 0;
    if (tgCount > 0) {
      score += 1.8 * Math.log((tgCount + 0.2) / (prevBgCount + vocabSize * 0.2));
    }
  }

  if (next1) {
    const nextBgCount = ngrams.bigrams[`${word} ${next1}`] || 0;
    const nextUni = ngrams.unigrams[next1] || 0;
    if (nextBgCount > 0) {
      score += 0.9 * Math.log((nextBgCount + 0.15) / (nextUni + vocabSize * 0.15));
    }
  }

  return score;
}

interface RawToken {
  text: string;
  start: number;
  end: number;
}

function tokenizeWithOffsets(text: string): RawToken[] {
  const tokens: RawToken[] = [];
  const regex = /[^\s।॥?!,;:"'()\[\]{}–—]+/g;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(text)) !== null) {
    tokens.push({
      text: m[0],
      start: m.index,
      end: m.index + m[0].length,
    });
  }
  return tokens;
}

function ruleAppliesToProfile(
  ruleProfiles: string[] | undefined,
  activeProfile: string,
): boolean {
  if (!ruleProfiles || ruleProfiles.length === 0) return true;
  return ruleProfiles.includes(activeProfile);
}

function overlapsExisting(start: number, end: number, issues: Issue[]): boolean {
  return issues.some((it) => Math.max(start, it.start) < Math.min(end, it.end));
}

export interface AnalysisResult {
  issues: Issue[];
  audit: DocumentAudit;
}

const SUFFIXES_FOR_COMPOUND_CHECK = [
  'हरूसँग',
  'हरूबाट',
  'हरूलाई',
  'हरूले',
  'हरूको',
  'हरूका',
  'हरूकी',
  'हरूमा',
  'हरू',
  'अनुसार',
  'द्वारा',
  'बाहिर',
  'भित्र',
  'माथि',
  'मुनि',
  'लाई',
  'बाट',
  'देखि',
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

export function analyzeDocument(text: string, state: WorkspaceState): AnalysisResult {
  const {lexicon, affixes, phraseRules, confusionRules, keymaps, ngrams, preferences} = state;
  const activeKeymap = keymaps.find((k) => k.id === preferences.activeKeymapId) ?? keymaps[0];
  const morphology = compileMorphology(lexicon, affixes);
  const romanLexiconMap = buildRomanLexiconMap(lexicon);
  const ignoredSet = new Set(preferences.ignoredWords.map((w) => w.normalize('NFC')));

  const confusionMap = new Map<string, ConfusionRule>();
  for (const r of confusionRules) {
    if (ruleAppliesToProfile(r.profiles, preferences.profile)) {
      confusionMap.set(r.wrong.normalize('NFC'), r);
    }
  }

  const issues: Issue[] = [];
  const audit: DocumentAudit = {
    wordCount: 0,
    devanagariCount: 0,
    romanizedCount: 0,
    mppRawCount: 0,
    spellingIssues: 0,
    contextIssues: 0,
    padyogIssues: 0,
    grammarIssues: 0,
    conversionIssues: 0,
    hygieneIssues: 0,
  };

  // Stage 3 (run phrase/sentence pattern rules first so multi-word spans take priority cleanly;
  // evaluate padbiyog splits before padyog joins to avoid merging unsplit adjective-noun compounds)
  if (preferences.enablePhraseRules) {
    const orderedRules = [...phraseRules].sort((a, b) => {
      const rank = (cat: string) => (cat === 'padbiyog' ? 0 : cat === 'honorific' || cat === 'agreement' ? 1 : 2);
      return rank(a.category) - rank(b.category);
    });
    for (const rule of orderedRules) {
      if (!rule.enabled) continue;
      if (!ruleAppliesToProfile(rule.profiles, preferences.profile)) continue;

      try {
        const regex = rule.isRegex
          ? new RegExp(rule.pattern, 'gu')
          : new RegExp(rule.pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gu');

        let match: RegExpExecArray | null;
        let safety = 0;
        while ((match = regex.exec(text)) !== null && safety++ < 150) {
          const matchedText = match[0];
          const start = match.index;
          const end = start + matchedText.length;

          // Ignore if overlapping already captured higher-priority phrase issue
          if (overlapsExisting(start, end, issues)) continue;

          let replacement = matchedText;
          if (rule.isRegex) {
            replacement = matchedText.replace(new RegExp(rule.pattern, 'u'), rule.replacement);
          } else {
            replacement = rule.replacement;
          }

          if (replacement === matchedText) continue;

          // Special check for period rule: skip decimal numbers or English-only sentences
          if (rule.id === 'pr-purna-biram' && !/[\u0900-\u097F]/.test(matchedText)) continue;

          // Skip honorific regex false hits if already honorific
          if (rule.id === 'pr-hon-tapai' && /जानुभयो|जानुहुन्छ|गर्नुभयो|गर्नुहुन्छ|आउनुभयो/.test(matchedText)) {
            continue;
          }

          issues.push({
            id: `rule-${rule.id}-${start}`,
            start,
            end,
            text: matchedText,
            kind: rule.issueKind,
            channel: rule.channel,
            title: rule.name,
            explanation: `${rule.explanation} (${rule.nepaliNote})`,
            standardRef: rule.standardRef,
            suggestions: [
              {
                text: replacement,
                reason: rule.nepaliNote,
                confidence: 0.94,
                channel: rule.channel,
              },
            ],
            canAddToDictionary: false,
            ruleId: rule.id,
          });
        }
      } catch {
        // Guard against malformed user-edited custom regexes
      }
    }
  }

  // Stage 0, 1 & 2: Word-level inspection
  const tokens = tokenizeWithOffsets(text);
  audit.wordCount = tokens.length;

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    const raw = tok.text;
    const prev1 = i > 0 ? tokens[i - 1].text.normalize('NFC') : null;
    const prev2 = i > 1 ? tokens[i - 2].text.normalize('NFC') : null;
    const next1 = i + 1 < tokens.length ? tokens[i + 1].text.normalize('NFC') : null;

    // Strip trailing period for script detection
    const trimmed = raw.replace(/\.+$/, '');
    const trailingDot = raw.endsWith('.') && trimmed.length > 0;
    const effectiveEnd = tok.start + trimmed.length;

    let script = detectTokenScript(trimmed, romanLexiconMap, activeKeymap);
    // Contextual disambiguation: single-letter "r" between Nepali/MPP tokens is MPP "र" (and)
    if (
      script === 'english' &&
      trimmed === 'r' &&
      (preferences.inputMode === 'auto' || preferences.inputMode === 'mpp') &&
      ((prev1 && /[\u0900-\u097F]/.test(prev1)) || (prev1 && detectTokenScript(prev1, romanLexiconMap, activeKeymap) === 'mpp-raw'))
    ) {
      script = 'mpp-raw';
    }
    if (script === 'devanagari') audit.devanagariCount++;
    if (script === 'phonetic-roman') audit.romanizedCount++;
    if (script === 'mpp-raw') audit.mppRawCount++;

    if (ignoredSet.has(trimmed.normalize('NFC'))) continue;
    if (overlapsExisting(tok.start, effectiveEnd, issues)) continue;

    // Mode handling for MPP raw keystrokes or Phonetic Roman words
    if (script === 'mpp-raw' && (preferences.inputMode === 'auto' || preferences.inputMode === 'mpp')) {
      const decoded = decodeMPPString(trimmed, activeKeymap);
      // Also check decoded word against confusion rules!
      const conf = confusionMap.get(decoded);
      const best = conf ? conf.correct : decoded;
      issues.push({
        id: `mpp-${tok.start}`,
        start: tok.start,
        end: effectiveEnd,
        text: trimmed,
        kind: 'mpp',
        channel: 'mpp-shift',
        title: 'Raw MPP Keystrokes Detected',
        explanation: `Looks like text typed using ${activeKeymap.name} while the OS keyboard stayed on English.`,
        standardRef: 'MPP Nepali Romanized Layout',
        suggestions: [
          {
            text: best,
            reason: conf ? `Decoded MPP → ${decoded}, then corrected (${conf.category})` : 'Decoded via active MPP keymap',
            confidence: 0.96,
            channel: 'mpp-shift',
          },
          ...(conf && best !== decoded
            ? [{text: decoded, reason: 'Literal MPP decode', confidence: 0.72, channel: 'mpp-shift' as const}]
            : []),
        ],
        canAddToDictionary: false,
      });
      continue;
    }

    if (
      script === 'phonetic-roman' &&
      (preferences.inputMode === 'auto' || preferences.inputMode === 'phonetic')
    ) {
      const uni = transliteratePhoneticRoman(trimmed, romanLexiconMap);
      const conf = confusionMap.get(uni);
      const best = conf ? conf.correct : uni;
      const suggestions: Suggestion[] = [
        {
          text: best,
          reason: romanLexiconMap.has(trimmed.toLowerCase())
            ? 'Lexicon match (Phonetic Roman → Unicode)'
            : 'Phonetic transliteration → Devanagari Unicode',
          confidence: romanLexiconMap.has(trimmed.toLowerCase()) ? 0.95 : 0.82,
          channel: 'phonetic-roman',
        },
      ];
      if (conf && best !== uni) {
        suggestions.push({text: uni, reason: 'Literal transliteration', confidence: 0.68, channel: 'phonetic-roman'});
      }
      issues.push({
        id: `rom-${tok.start}`,
        start: tok.start,
        end: effectiveEnd,
        text: trimmed,
        kind: 'romanized',
        channel: 'phonetic-roman',
        title: 'Phonetic Roman Nepali',
        explanation: `Informal Roman spelling detected. Convert to canonical Devanagari Unicode (${best}).`,
        standardRef: 'Romanized → Unicode Bridge',
        suggestions,
        canAddToDictionary: true,
      });
      continue;
    }

    // Unicode Devanagari word analysis
    if (script !== 'devanagari') continue;

    // 0. NFC normalization hygiene check
    const nfc = trimmed.normalize('NFC');
    if (trimmed !== nfc) {
      issues.push({
        id: `nfc-${tok.start}`,
        start: tok.start,
        end: effectiveEnd,
        text: trimmed,
        kind: 'style',
        channel: 'hygiene',
        title: 'Unicode NFC Normalization',
        explanation: 'Decomposed combining sequence detected. Normalize to canonical NFC form for cross-OS search and spellcheck consistency.',
        standardRef: 'Unicode Normalization (NFC)',
        suggestions: [{text: nfc, reason: 'Canonical NFC sequence', confidence: 0.99, channel: 'hygiene'}],
        canAddToDictionary: false,
      });
      continue;
    }

    // 1. Check explicit Confusion / Official Rule table (including inflected stem matches!)
    let matchedConfusion = confusionMap.get(nfc);
    let matchedSuffix = '';
    if (!matchedConfusion) {
      for (const sfx of SUFFIXES_FOR_COMPOUND_CHECK) {
        if (nfc.endsWith(sfx) && nfc.length > sfx.length + 1) {
          const stem = nfc.slice(0, nfc.length - sfx.length);
          const hit = confusionMap.get(stem);
          if (hit) {
            matchedConfusion = hit;
            matchedSuffix = sfx;
            break;
          }
        }
      }
    }

    if (matchedConfusion) {
      const target = matchedConfusion.correct + matchedSuffix;
      const isOfficial = matchedConfusion.channel === 'official-rule';
      const isMPP = matchedConfusion.channel === 'mpp-shift';
      issues.push({
        id: `conf-${tok.start}`,
        start: tok.start,
        end: effectiveEnd,
        text: nfc,
        kind: 'spelling',
        channel: matchedConfusion.channel,
        title: isMPP
          ? `MPP Keyboard Slip · ${matchedConfusion.category}`
          : isOfficial
            ? `Official 2075 BS · ${matchedConfusion.category}`
            : `Spelling · ${matchedConfusion.category}`,
        explanation: matchedConfusion.explanation,
        standardRef: isOfficial ? 'Nepal Academy 2075 BS' : matchedConfusion.category,
        suggestions: [
          {
            text: target,
            reason: matchedConfusion.explanation,
            confidence: matchedConfusion.weight,
            channel: matchedConfusion.channel,
          },
        ],
        canAddToDictionary: true,
      });
      continue;
    }

    // 2. Check Morphological Lexicon + Inverse Stemmer
    const stemInfo = inverseStem(nfc, morphology);
    if (stemInfo) {
      // Valid word in lexicon — skip (real-word homophones handled by phrase rules & n-gram checks)
      if (preferences.enableContextModel) {
        // Quick probabilistic check on known real-word homophone pair: दिन ↔ दीन, कुल ↔ कूल
        const homophonePairs: Record<string, string> = {
          दिन: 'दीन',
          दीन: 'दिन',
          कुल: 'कूल',
          कूल: 'कुल',
        };
        const alt = homophonePairs[nfc];
        if (alt && prev1) {
          const currentScore = scoreContextProbability(nfc, prev1, prev2, next1, ngrams);
          const altScore = scoreContextProbability(alt, prev1, prev2, next1, ngrams);
          const hasAltBigram = (ngrams.bigrams[`${prev1} ${alt}`] || 0) > (ngrams.bigrams[`${prev1} ${nfc}`] || 0);
          if (hasAltBigram && altScore - currentScore > 1.2) {
            issues.push({
              id: `ctx-${tok.start}`,
              start: tok.start,
              end: effectiveEnd,
              text: nfc,
              kind: 'context',
              channel: 'real-word',
              title: 'Real-Word Context Check',
              explanation: `Both "${nfc}" and "${alt}" are valid words, but "${alt}" scores significantly higher after "${prev1}" in the local n-gram model.`,
              standardRef: 'Noisy Channel · Bigram/Trigram LM',
              suggestions: [
                {
                  text: alt,
                  reason: `Higher context fit after "${prev1}"`,
                  confidence: Math.min(0.95, 0.7 + (altScore - currentScore) * 0.08),
                  channel: 'real-word',
                },
              ],
              canAddToDictionary: false,
            });
          }
        }
      }
      continue;
    }

    // 3. Unknown Devanagari word → Noisy Channel candidate generation & ranking
    const candidates: Suggestion[] = [];
    for (const root of lexicon) {
      const dist = weightedDevanagariDistance(nfc, root.word);
      if (dist <= 1.85) {
        const errorProb = Math.exp(-dist * 1.45);
        const lmScore = preferences.enableContextModel
          ? scoreContextProbability(root.word, prev1, prev2, next1, ngrams)
          : 0;
        const combined = errorProb * 3.0 + lmScore * 0.18;
        const isShiftLike = dist > 0 && dist <= 0.75;
        candidates.push({
          text: root.word,
          reason: isShiftLike
            ? `Close phonetic / Shift-slip match (${root.meaning})`
            : `Edit distance ${dist.toFixed(1)} (${root.meaning})`,
          confidence: Math.max(0.42, Math.min(0.94, combined / 3.2)),
          channel: isShiftLike ? 'mpp-shift' : 'orthographic',
          romanizedEquivalent: root.romanized[0],
        });
      }
    }

    candidates.sort((a, b) => b.confidence - a.confidence);

    // Only flag words that aren't pure numbers
    if (!/^[\u0966-\u096F0-9]+$/.test(nfc) && nfc.length >= 2) {
      issues.push({
        id: `unk-${tok.start}`,
        start: tok.start,
        end: effectiveEnd,
        text: nfc,
        kind: 'spelling',
        channel: 'orthographic',
        title: 'Unknown Word',
        explanation:
          candidates.length > 0
            ? 'Not found in the offline Nepali lexicon or affix expansions. Closest noisy-channel matches shown below.'
            : 'Not found in the offline lexicon. You can add it to your local dictionary if it is a valid word or proper noun.',
        standardRef: 'Lexicon & Affix Analyzer',
        suggestions: candidates.slice(0, 4),
        canAddToDictionary: true,
      });
    }

    // Check trailing dot separately if skipped earlier
    if (trailingDot && !overlapsExisting(effectiveEnd, tok.end, issues)) {
      issues.push({
        id: `dot-${effectiveEnd}`,
        start: effectiveEnd,
        end: tok.end,
        text: '.',
        kind: 'punctuation',
        channel: 'hygiene',
        title: 'Use Purna Biram (।)',
        explanation: 'Use Devanagari Purna Biram (।) instead of Latin period (.).',
        standardRef: 'Devanagari Punctuation Standard',
        suggestions: [{text: '।', reason: 'Replace with ।', confidence: 0.96, channel: 'hygiene'}],
        canAddToDictionary: false,
      });
    }
  }

  issues.sort((a, b) => a.start - b.start);

  // Tally audit counts
  for (const issue of issues) {
    if (issue.kind === 'spelling') audit.spellingIssues++;
    else if (issue.kind === 'context') audit.contextIssues++;
    else if (issue.kind === 'padyog') audit.padyogIssues++;
    else if (issue.kind === 'grammar') audit.grammarIssues++;
    else if (issue.kind === 'romanized' || issue.kind === 'mpp') audit.conversionIssues++;
    else audit.hygieneIssues++;
  }

  return {issues, audit};
}

export function applyFixToText(text: string, issue: Issue, replacement: string): string {
  return text.slice(0, issue.start) + replacement + text.slice(issue.end);
}
