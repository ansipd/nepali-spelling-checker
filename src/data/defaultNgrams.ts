import {NGramModel} from '../types';

export const SEED_CORPUS_SENTENCES: string[] = [
  'नेपाल सरकारले नेपाली भाषा र शिक्षाको विकास गर्नुपर्छ।',
  'नेपाल सरकारको निर्णयअनुसार सार्वजनिक सेवा विस्तार गरिनेछ।',
  'प्रधानमन्त्री कार्यालयले आधिकारिक सूचना सार्वजनिक गरेको छ।',
  'हरेक दिन विद्यार्थीहरू विद्यालय जान्छन् र अध्ययन गर्छन्।',
  'आजको दिन धेरै राम्रो छ र वातावरण सुन्दर छ।',
  'प्रत्येक दिन कार्यालयमा कर्मचारीहरू समयमा आउँछन्।',
  'यो दिन नेपालको इतिहासमा महत्त्वपूर्ण छ।',
  'एक दिन सबैले सफलता पाउन सक्छन्।',
  'दीन दुःखी मानिसलाई सहयोग गर्नु मानव कर्तव्य हो।',
  'कुल बजेट र कुल रकम सार्वजनिक गरिएको छ।',
  'कुल संख्या वृद्धि भएको विवरण मन्त्रालयले दिएको छ।',
  'नदीको कूल किनारमा फूलहरू फुलेका छन्।',
  'तपाईं आज कार्यालय जानुहुन्छ वा घरमा हुनुहुन्छ।',
  'तपाईं समयमा आउनुभयो र राम्रो काम गर्नुभयो।',
  'म नेपाली भाषा सिक्न विद्यालय जान्छु।',
  'हामी सबै नेपालको विकासका लागि काम गर्छौं।',
  'विद्यार्थीहरू विद्यालयमा आए र नेपाली व्याकरण पढे।',
  'उनीहरू काठमाडौंबाट पोखरा गए।',
  'नेपाली बृहत् शब्दकोशअनुसार आधिकारिक हिज्जे प्रयोग गर्नुपर्छ।',
  'संविधान र कानुनअनुसार नागरिकका अधिकार सुरक्षित छन्।',
  'विश्वविद्यालयमा अनुसन्धान र विज्ञान प्रविधिको अध्ययन हुन्छ।',
  'लोकसेवा आयोगको परीक्षाका लागि शुद्ध हिज्जे आवश्यक छ।',
  'संसारमा नेपाली साहित्य र संस्कृतिको विशेष स्थान छ।',
  'सडकमा पुलिस र डाक्टर नागरिकको सुरक्षाका लागि खटिएका छन्।',
  'कम्प्युटर र प्रविधिले आधुनिक प्रशासनलाई सरल बनाएको छ।',
  'अफिसमा टेबुलमाथि पुस्तक र पत्रिका राखिएका छन्।',
  'उहाँले खाँदै छ र समाचार हेर्दै हुनुहुन्छ।',
  'बच्चाले कालो घरबाहिर रातो फूल देख्यो।',
  'भक्तपुर र ललितपुर काठमाडौं उपत्यकाका ऐतिहासिक सहर हुन्।',
  'आइतबार र सोमबार कार्यालय खुला हुन्छ।',
  'नेपाल राष्ट्र बैंकले अर्थतन्त्रको प्रगति विवरण सार्वजनिक गरेको छ।',
  'जनताले सरकारसँग विकास र सुरक्षाको अपेक्षा गरेका छन्।',
  'अङ्क तालिकामा विद्यार्थीको सन्तोषजनक प्रगति देखियो।',
  'संयोग र संरक्षण दुवै नीतिमा समावेश गरिएका छन्।',
  'बुद्ध र विश्व शान्तिको सन्देश नेपालबाट फैलिएको हो।',
  'नमस्ते, तपाईंलाई कस्तो छ? धन्यवाद।',
];

export function tokenizeForNgrams(text: string): string[] {
  const cleaned = text
    .normalize('NFC')
    .replace(/[।?!,;:"'()\[\]{}–—\-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return [];
  return cleaned.split(' ').filter((tok) => tok.length > 0 && /[\u0900-\u097F]/.test(tok));
}

export function buildNgramModelFromSentences(
  texts: string[],
  label = 'Bundled Official & News Seed',
): NGramModel {
  const unigrams: Record<string, number> = {};
  const bigrams: Record<string, number> = {};
  const trigrams: Record<string, number> = {};
  let totalTokens = 0;

  for (const text of texts) {
    const lines = text.split(/[।?!\n]+/);
    for (const line of lines) {
      const tokens = tokenizeForNgrams(line);
      if (tokens.length === 0) continue;
      for (let i = 0; i < tokens.length; i++) {
        const w = tokens[i];
        unigrams[w] = (unigrams[w] || 0) + 1;
        totalTokens++;
        if (i > 0) {
          const bg = `${tokens[i - 1]} ${w}`;
          bigrams[bg] = (bigrams[bg] || 0) + 1;
        }
        if (i > 1) {
          const tg = `${tokens[i - 2]} ${tokens[i - 1]} ${w}`;
          trigrams[tg] = (trigrams[tg] || 0) + 1;
        }
      }
    }
  }

  return {
    unigrams,
    bigrams,
    trigrams,
    totalTokens,
    corpusLabel: label,
    updatedAt: new Date().toISOString(),
  };
}

export function trainNgramModel(
  existing: NGramModel,
  rawText: string,
  addedLabel?: string,
): {model: NGramModel; addedTokens: number; addedBigrams: number; addedTrigrams: number} {
  const unigrams = {...existing.unigrams};
  const bigrams = {...existing.bigrams};
  const trigrams = {...existing.trigrams};
  let addedTokens = 0;
  let addedBigrams = 0;
  let addedTrigrams = 0;

  const lines = rawText.split(/[।?!\n]+/);
  for (const line of lines) {
    const tokens = tokenizeForNgrams(line);
    if (tokens.length === 0) continue;
    for (let i = 0; i < tokens.length; i++) {
      const w = tokens[i];
      unigrams[w] = (unigrams[w] || 0) + 1;
      addedTokens++;
      if (i > 0) {
        const bg = `${tokens[i - 1]} ${w}`;
        if (!bigrams[bg]) addedBigrams++;
        bigrams[bg] = (bigrams[bg] || 0) + 1;
      }
      if (i > 1) {
        const tg = `${tokens[i - 2]} ${tokens[i - 1]} ${w}`;
        if (!trigrams[tg]) addedTrigrams++;
        trigrams[tg] = (trigrams[tg] || 0) + 1;
      }
    }
  }

  return {
    model: {
      unigrams,
      bigrams,
      trigrams,
      totalTokens: existing.totalTokens + addedTokens,
      corpusLabel: addedLabel
        ? `${existing.corpusLabel} + ${addedLabel}`
        : existing.corpusLabel,
      updatedAt: new Date().toISOString(),
    },
    addedTokens,
    addedBigrams,
    addedTrigrams,
  };
}

export const DEFAULT_NGRAMS: NGramModel = buildNgramModelFromSentences(SEED_CORPUS_SENTENCES);
