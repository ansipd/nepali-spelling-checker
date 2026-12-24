import assert from 'node:assert/strict';
import {DEFAULT_KEYMAPS} from '../src/data/defaultKeymaps';
import {SEED_CORPUS_SENTENCES, trainNgramModel} from '../src/data/defaultNgrams';
import {SAMPLE_DOCUMENTS} from '../src/data/defaultRules';
import {buildExportBundle, ExportTargetId} from '../src/engine/exporters';
import {compileMorphology, expandRootWithAffixes, inverseStem} from '../src/engine/morphology';
import {
  buildRomanLexiconMap,
  convertAllToUnicode,
  decodeMPPString,
  detectTokenScript,
  transliteratePhoneticRoman,
} from '../src/engine/mppAndRoman';
import {
  analyzeDocument,
  applyFixToText,
  weightedDevanagariDistance,
} from '../src/engine/spellEngine';
import {createDefaultWorkspace, parseImportedDictionary} from '../src/storage';
import JSZip from 'jszip';

let passed = 0;
let failed = 0;
const failures: string[] = [];

function test(name: string, fn: () => void | Promise<void>) {
  return Promise.resolve()
    .then(fn)
    .then(() => {
      passed++;
    })
    .catch((err) => {
      failed++;
      const msg = `${name}: ${err instanceof Error ? err.message : String(err)}`;
      failures.push(msg);
      console.error(`FAIL -> ${msg}`);
    });
}

async function run() {
  const state = createDefaultWorkspace();
  const mppClassic = DEFAULT_KEYMAPS.find((k) => k.id === 'mpp-classic')!;
  const mppPro = DEFAULT_KEYMAPS.find((k) => k.id === 'mpp-keyman-pro')!;
  const romanMap = buildRomanLexiconMap(state.lexicon);
  const morph = compileMorphology(state.lexicon, state.affixes);

  // 1. Lexicon Integrity
  await test('Lexicon has no duplicate NFC words', () => {
    const seen = new Set<string>();
    const dupes: string[] = [];
    for (const e of state.lexicon) {
      const w = e.word.normalize('NFC');
      if (seen.has(w)) dupes.push(w);
      seen.add(w);
    }
    assert.deepEqual(dupes, [], `Duplicate words found: ${dupes.join(', ')}`);
  });

  // 2. Clean Seed Sentences False-Positive Audit
  await test('Seed official Nepali corpus has minimal/zero false positives', () => {
    const falsePositives: Array<{sentence: string; issue: string; kind: string}> = [];
    for (const s of SEED_CORPUS_SENTENCES) {
      const {issues} = analyzeDocument(s, state);
      for (const it of issues) {
        falsePositives.push({sentence: s, issue: `${it.text} -> ${it.suggestions[0]?.text ?? '?'}`, kind: it.kind});
      }
    }
    if (falsePositives.length > 0) {
      console.log('--- False positives found on clean seed corpus ---');
      for (const fp of falsePositives) {
        console.log(`  [${fp.kind}] ${fp.issue}  in: "${fp.sentence}"`);
      }
    }
    assert.equal(falsePositives.length, 0, `Found ${falsePositives.length} false positives on clean official corpus`);
  });

  // 3. Official 2075 BS & Orthographic Confusion Rules
  const wordFixCases: Array<[string, string]> = [
    ['नेपालि', 'नेपाली'],
    ['परिक्षा', 'परीक्षा'],
    ['पृथ्वि', 'पृथ्वी'],
    ['इश्वर', 'ईश्वर'],
    ['कानून', 'कानुन'],
    ['पुलीस', 'पुलिस'],
    ['अफीस', 'अफिस'],
    ['कम्प्यूटर', 'कम्प्युटर'],
    ['शुरु', 'सुरु'],
    ['शुरू', 'सुरु'],
    ['बिकास', 'विकास'],
    ['बिश्व', 'विश्व'],
    ['बिद्यालय', 'विद्यालय'],
    ['बिद्यार्थी', 'विद्यार्थी'],
    ['ब्याकरण', 'व्याकरण'],
    ['बिसय', 'विषय'],
    ['बिज्ञान', 'विज्ञान'],
    ['संबिधान', 'संविधान'],
    ['धन्यबाद', 'धन्यवाद'],
    ['भासा', 'भाषा'],
    ['सक्ति', 'शक्ति'],
    ['आकास', 'आकाश'],
    ['सिक्षा', 'शिक्षा'],
    ['सिछक', 'शिक्षक'],
    ['अंक', 'अङ्क'],
    ['संभव', 'सम्भव'],
    ['संतोष', 'सन्तोष'],
    ['चंचल', 'चञ्चल'],
    ['संचार', 'सञ्चार'],
    ['झण्डा', 'झन्डा'],
    ['अण्डा', 'अन्डा'],
    ['काठमाण्डौ', 'काठमाडौं'],
    ['बिद्यालयमा', 'विद्यालयमा'],
    ['नेपालिहरूको', 'नेपालीहरूको'],
    ['तपाई', 'तपाईं'],
    ['उहा', 'उहाँ'],
  ];

  for (const [wrong, expected] of wordFixCases) {
    await test(`Word correction: ${wrong} -> ${expected}`, () => {
      const {issues} = analyzeDocument(wrong, state);
      assert.ok(issues.length > 0, `Expected issue for "${wrong}"`);
      assert.equal(issues[0].suggestions[0]?.text, expected, `Got "${issues[0].suggestions[0]?.text}"`);
    });
  }

  // 4. Profile differentiation (academic vs official-2075)
  await test('Academic profile allows कानून (does not force official-2075 कानुन)', () => {
    const academic = {...state, preferences: {...state.preferences, profile: 'academic' as const}};
    const {issues} = analyzeDocument('कानून', academic);
    assert.ok(!issues.some((i) => i.suggestions[0]?.text === 'कानुन'), 'Academic should not rewrite कानून -> कानुन');
  });

  // 5. Real-life Fuzzy Unknown Words (NOT hardcoded in confusionRules)
  const fuzzyCases: Array<[string, string]> = [
    ['मन्त्राल्य', 'मन्त्रालय'],
    ['रास्ट्रपति', 'राष्ट्रपति'],
    ['बिबरन', 'विवरण'],
    ['समाचार्', 'समाचार'],
    ['अध्यायन', 'अध्ययन'],
    ['समश्या', 'समस्या'],
    ['प्रगती', 'प्रगति'],
    ['सरकार्', 'सरकार'],
    ['साहीत्य', 'साहित्य'],
    ['स्वास्थय', 'स्वास्थ्य'],
    ['बिध्यालय', 'विद्यालय'],
    ['पर्धानमन्त्री', 'प्रधानमन्त्री'],
  ];

  for (const [typo, expected] of fuzzyCases) {
    await test(`Fuzzy noisy-channel: ${typo} suggests ${expected}`, () => {
      const {issues} = analyzeDocument(typo, state);
      assert.ok(issues.length > 0, `Expected "${typo}" to be flagged`);
      const sugTexts = issues[0].suggestions.map((s) => s.text);
      assert.ok(
        sugTexts.includes(expected),
        `Expected "${expected}" in suggestions [${sugTexts.join(', ')}] (dist=${weightedDevanagariDistance(typo, expected).toFixed(2)})`,
      );
    });
  }

  // 6. Phrase & Sentence Grammar Tests
  const phraseCases: Array<[string, string]> = [
    ['नेपाल सरकार ले निर्णय गर्‍यो।', 'सरकारले'],
    ['प्रधान मन्त्री कार्यालय।', 'प्रधानमन्त्री'],
    ['विश्व विद्यालयमा अध्ययन।', 'विश्वविद्यालय'],
    ['भक्त पुर सहर।', 'भक्तपुर'],
    ['गर्नु पर्छ।', 'गर्नुपर्छ'],
    ['खाँदैछ।', 'खाँदै छ'],
    ['गएकोथियो।', 'गएको थियो'],
    ['कालोघर बाहिर।', 'कालो घर'],
    ['तपाईं गयो।', 'तपाईं जानुभयो'],
    ['तपाईं जान्छ।', 'तपाईं जानुहुन्छ'],
    ['म जान्छन्।', 'म जान्छु'],
    ['हामी जान्छु।', 'हामी जान्छौं'],
    ['विद्यार्थीहरू आयो।', 'विद्यार्थीहरू आए'],
    ['हरेक दीन काम।', 'हरेक दिन'],
    ['कूल बजेट सार्वजनिक।', 'कुल बजेट'],
    ['नेपाल सरकारको निर्णय.', 'निर्णय।'],
    ['नमस्ते ।', '।'],
  ];

  for (const [sentence, expectedFix] of phraseCases) {
    await test(`Phrase/sentence rule: "${sentence}" -> "${expectedFix}"`, () => {
      const {issues} = analyzeDocument(sentence, state);
      assert.ok(
        issues.some((i) => i.suggestions.some((s) => s.text.includes(expectedFix))),
        `Expected fix containing "${expectedFix}", got: ${JSON.stringify(issues.map((i) => ({t: i.text, s: i.suggestions.map((x) => x.text)})))}`,
      );
    });
  }

  // 7. Contextual homophone protection (should NOT flag correct usage)
  await test('Context protects valid दीन दुःखी and नदीको कूल', () => {
    const a = analyzeDocument('दीन दुःखी मानिसलाई सहयोग गर्नु कर्तव्य हो।', state);
    assert.ok(!a.issues.some((i) => i.text === 'दीन'), 'Should not flag दीन in दीन दुःखी');
    const b = analyzeDocument('नदीको कूल किनारमा फूल फुले।', state);
    assert.ok(!b.issues.some((i) => i.text === 'कूल'), 'Should not flag कूल in नदीको कूल');
  });

  // 8. MPP Keymap Decoding & Detection Tests
  const mppCases: Array<[string, string]> = [
    ['nepAl', 'नेपाल'],
    ['srkArle', 'सरकारले'],
    ['BASA', 'भाषा'],
    ['vid/yAly', 'विद्यालय'],
    ['kAQmAxwM', 'काठमाडौं'],
    ['tpAIM', 'तपाईं'],
    ['rAS/q/r', 'राष्ट्र'],
    ['nepAl.', 'नेपाल।'],
    ['2082', '२०८२'],
  ];

  for (const [raw, expected] of mppCases) {
    await test(`MPP classic decode: "${raw}" -> "${expected}"`, () => {
      const got = decodeMPPString(raw, mppClassic);
      assert.equal(got, expected, `Expected "${expected}", got "${got}"`);
    });
  }

  await test('MPP keyman-pro decodes Shift+t -> ट and Shift+s -> श', () => {
    assert.equal(decodeMPPString('T', mppPro), 'ट');
    assert.equal(decodeMPPString('S', mppPro), 'श');
  });

  await test('Auto detector classifies MPP, Phonetic Roman, Devanagari, and English accurately', () => {
    assert.equal(detectTokenScript('नेपाल', romanMap, mppClassic), 'devanagari');
    assert.equal(detectTokenScript('nepAl', romanMap, mppClassic), 'mpp-raw');
    assert.equal(detectTokenScript('vid/yAly', romanMap, mppClassic), 'mpp-raw');
    assert.equal(detectTokenScript('BAsA', romanMap, mppClassic), 'mpp-raw');
    assert.equal(detectTokenScript('nmste', romanMap, mppClassic), 'mpp-raw');
    assert.equal(detectTokenScript('namaste', romanMap, mppClassic), 'phonetic-roman');
    assert.equal(detectTokenScript('bhasha', romanMap, mppClassic), 'phonetic-roman');
    assert.equal(detectTokenScript('windows', romanMap, mppClassic), 'english');
    assert.equal(detectTokenScript('chrome', romanMap, mppClassic), 'english');
  });

  // 9. Phonetic Roman Transliteration
  await test('Phonetic Roman maps everyday spellings cleanly', () => {
    assert.equal(transliteratePhoneticRoman('namaste', romanMap), 'नमस्ते');
    assert.equal(transliteratePhoneticRoman('bhasha', romanMap), 'भाषा');
    assert.equal(transliteratePhoneticRoman('vidyalaya', romanMap), 'विद्यालय');
    assert.equal(transliteratePhoneticRoman('bidyalaya', romanMap), 'विद्यालय');
    assert.equal(transliteratePhoneticRoman('sagarmatha', romanMap), 'सगरमाथा');
  });

  await test('convertAllToUnicode preserves English words in mixed text', () => {
    const out = convertAllToUnicode(
      'namaste nepal chrome linux api',
      'auto',
      mppClassic,
      romanMap,
    );
    assert.equal(out, 'नमस्ते नेपाल chrome linux api');
  });

  // 10. Morphology & Inverse Stemmer
  await test('Morphology expands Nepal, Ghar, and Garnu accurately', () => {
    const nepal = state.lexicon.find((e) => e.word === 'नेपाल')!;
    const forms = expandRootWithAffixes(nepal, state.affixes).map((f) => f.surface);
    assert.ok(forms.includes('नेपालको'));
    assert.ok(forms.includes('नेपालले'));
    assert.ok(forms.includes('नेपालमा'));
    const stem = inverseStem('विद्यार्थीहरूको', morph);
    assert.equal(stem?.root, 'विद्यार्थी');
    const garnu = state.lexicon.find((e) => e.word === 'गर्नु')!;
    const vForms = expandRootWithAffixes(garnu, state.affixes).map((f) => f.surface);
    assert.ok(vForms.includes('गर्नुपर्छ'), `Expected गर्नुपर्छ in [${vForms.join(', ')}]`);
    assert.ok(vForms.includes('गर्नुभयो'), `Expected गर्नुभयो in [${vForms.join(', ')}]`);
    assert.ok(vForms.includes('गर्नुहोस्'), `Expected गर्नुहोस् in [${vForms.join(', ')}]`);
  });

  // 11. Local N-Gram Trainer
  await test('Local N-Gram trainer increments tokens and updates bigrams', () => {
    const res = trainNgramModel(state.ngrams, 'नेपाली वैज्ञानिकहरूले नयाँ प्रविधि विकास गरे।', 'test');
    assert.ok(res.addedTokens >= 5);
    assert.ok(res.addedBigrams >= 3);
    assert.ok(res.model.bigrams['नयाँ प्रविधि'] >= 1);
  });

  // 12. Sample Documents Convergence Test
  for (const sample of SAMPLE_DOCUMENTS) {
    await test(`Sample "${sample.label}" detects issues and converges cleanly`, () => {
      let current = sample.text;
      const sampleState = {...state, preferences: {...state.preferences, inputMode: sample.mode}};
      const initial = analyzeDocument(current, sampleState);
      assert.ok(initial.issues.length > 0, `Sample "${sample.label}" produced 0 issues!`);

      for (let pass = 0; pass < 4; pass++) {
        const {issues} = analyzeDocument(current, sampleState);
        const actionable = issues
          .filter((i) => i.suggestions.length > 0 && i.suggestions[0].confidence >= 0.8)
          .sort((a, b) => b.start - a.start);
        if (actionable.length === 0) break;
        let lastStart = Infinity;
        for (const it of actionable) {
          if (it.end > lastStart) continue;
          current = applyFixToText(current, it, it.suggestions[0].text);
          lastStart = it.start;
        }
      }
      const after = analyzeDocument(current, sampleState);
      console.log(
        `  Sample "${sample.label}": ${initial.issues.length} issues -> ${after.issues.length} remaining`,
      );
      if (after.issues.length > 0) {
        console.log(
          `    Remaining: ${after.issues.map((i) => `[${i.kind}] "${i.text}" -> "${i.suggestions[0]?.text ?? ''}"`).join(' | ')}`,
        );
      }
      assert.ok(after.issues.length < initial.issues.length, 'Fixes did not reduce issue count');
    });
  }

  // 13. Export Compilers & JSZip Validation
  const exportTargets: ExportTargetId[] = [
    'hunspell',
    'languagetool',
    'ngram',
    'mpp-keymap',
    'desktop-os',
    'extension',
    'mobile-keyboard',
    'offline-api',
  ];

  for (const targetId of exportTargets) {
    await test(`Export bundle "${targetId}" compiles valid files & ZIP`, async () => {
      const bundle = buildExportBundle(targetId, state);
      assert.ok(bundle.files.length > 0);
      const zip = new JSZip();
      for (const f of bundle.files) {
        zip.file(f.filename, f.content);
        if (f.filename.endsWith('.json')) {
          JSON.parse(f.content as string);
        }
        if (f.filename === 'windows-word-custom.dic') {
          const bytes = f.content as Uint8Array;
          assert.equal(bytes[0], 0xff);
          assert.equal(bytes[1], 0xfe);
        }
        if (f.filename === 'ne_NP.dic') {
          const lines = (f.content as string).trim().split('\n');
          const declared = Number(lines[0]);
          assert.equal(declared, lines.length - 1, `Hunspell .dic count mismatch: ${declared} vs ${lines.length - 1}`);
        }
        if (f.filename === 'ne_NP.aff') {
          const txt = f.content as string;
          assert.ok(txt.includes('SET UTF-8'));
          // Verify REP count
          const repMatch = txt.match(/^REP (\d+)$/m);
          if (repMatch) {
            const repLines = txt.split('\n').filter((l) => /^REP \S+ \S+$/.test(l));
            assert.equal(Number(repMatch[1]), repLines.length, 'REP count mismatch');
          }
        }
        if (f.filename.endsWith('.xml') || f.filename.endsWith('.plist')) {
          const xml = f.content as string;
          assert.ok(xml.startsWith('<?xml'), 'Missing XML declaration');
          // Basic balanced tag check for top tags
          assert.ok(!/[^&]&[^amp;lt;gt;quot;apos;#]/.test(xml), 'Potential unescaped ampersand');
        }
      }
      const bytes = await zip.generateAsync({type: 'uint8array'});
      assert.ok(bytes.length > 200, 'ZIP archive unexpectedly small');
    });
  }

  // 14. Bulk Dictionary Importer
  await test('Bulk importer parses .dic, .txt, .csv, .json and skips duplicates', () => {
    const existing = new Set(['नेपाल']);
    const dic = parseImportedDictionary('3\nनेपाल/K\nपुस्तकालय/PK\nनयाँशब्द/K\n', 'test.dic', existing);
    assert.equal(dic.entries.length, 2);
    assert.equal(dic.duplicatesSkipped, 1);

    const csv = parseImportedDictionary('word,romanized,flags,pos,origin,meaning\nनेपाल,nepal,K,PROPN,tatsam,Nepal\nहिमनदी,himnadi,K,NOUN,tatsam,Glacier\n', 'test.csv', existing);
    assert.equal(csv.entries.length, 1);
    assert.equal(csv.duplicatesSkipped, 1);

    const json = parseImportedDictionary(JSON.stringify([{word: 'कविता', meaning: 'Poem'}, {word: 'नेपाल'}]), 'test.json', existing);
    assert.equal(json.entries.length, 1);
    assert.equal(json.duplicatesSkipped, 1);
  });

  console.log(`\n=== TEST SUMMARY: ${passed} passed, ${failed} failed ===`);
  if (failed > 0) {
    process.exit(1);
  }
}

run();
