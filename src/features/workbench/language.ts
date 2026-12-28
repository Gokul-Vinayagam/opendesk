export function proof(text: string) {
  const rules: [RegExp, string][] = [
    [/\b([Tt]hey|[Ww]e|[Yy]ou) (?:was)\b/g, '$1 were'],
    [/\b([Tt]hey|[Ww]e|[Yy]ou|I) has\b/g, '$1 have'],
    [/\b([Hh]e|[Ss]he|[Ii]t) don't\b/g, "$1 doesn't"],
    [/\b([Cc])an not\b/g, '$1annot'],
    [/\b([Dd])efinately\b/g, '$1efinitely'],
    [/\b([Rr])ecieve\b/g, '$1eceive'],
    [/\b([Ss])eperate\b/g, '$1eparate'],
    [/\b([Oo])ccured\b/g, '$1ccurred'],
    [/\b([Uu])ntil such time as\b/g, '$1ntil'],

    [/\b([a-z]+)(?:[ \t]+\1)\b/gi, '$1'],
    [/\b([Tt]hey|[Ww]e|[Yy]ou) is\b/g, '$1 are'],
    [/\b([Hh]e|[Ss]he|[Ii]t) have\b/g, '$1 has'],
    [/\b([Ii]) is\b/g, 'I am'],
    [/\b([Hh]e|[Ss]he|[Ii]t) are\b/g, '$1 is'],
    [/\b([Ss])hould of\b/g, '$1hould have'],
    [/\b([Cc])ould of\b/g, '$1ould have'],
    [/\b([Ww])ould of\b/g, '$1ould have'],
    [/\b([Aa])lot\b/g, '$1 lot'],
    [/\b([Tt])eh\b/g, '$1he'],
    [/\bi\b/g, 'I'],
    [/[ \t]+([,.;!?])/g, '$1'],
    [/([!?])([A-Z])/g, '$1 $2'],
  ];
  for (const [pattern, to] of rules) text = text.replace(pattern, to);
  return text;
}
type Pair = { sourceLanguage: string; targetLanguage: string };
type TranslatorApi = {
  availability: (pair: Pair) => Promise<string>;
  create: (pair: Pair & { signal: AbortSignal }) => Promise<{
    translate: (text: string, options: { signal: AbortSignal }) => Promise<string>;
    destroy: () => void;
  }>;
};
export const translator = (globalThis as { Translator?: TranslatorApi }).Translator;
export async function translate(text: string, from: string, to: string, signal: AbortSignal) {
  if (!translator || from === to) throw Error('Choose different supported languages.');
  if (text.length > 8000) throw Error('Translate a section of up to 8,000 characters.');
  const pair = { sourceLanguage: from, targetLanguage: to };
  const status = await translator.availability(pair);
  if (status === 'unavailable') throw Error('This language pair is unavailable on this device.');
  const session = await translator.create({ ...pair, signal });
  try {
    const output = [];
    for (const part of text.split(/(\n+)/)) {
      signal.throwIfAborted();
      output.push(part.trim() ? await session.translate(part, { signal }) : part);
    }
    return output.join('');
  } finally {
    session.destroy();
  }
}

export const languages = {
  en: 'English',
  ta: 'Tamil',
  hi: 'Hindi',
  fr: 'French',
  de: 'German',
  es: 'Spanish',
  pt: 'Portuguese',
  ja: 'Japanese',
  zh: 'Chinese',
  ar: 'Arabic',
};
