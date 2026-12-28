import { useRef, useState, useEffect } from 'react';
import { pageRows } from './convert';
import type { Studio } from '../useStudio';
interface LocalTranslator {
  availability: (opts: object) => Promise<string>;
  create: (
    opts: object,
  ) => Promise<{ translate: (text: string) => Promise<string>; destroy: () => void }>;
}
export function Reading({ s }: { s: Studio }) {
  const [result, show] = useState(''),
    [lang, change] = useState('en'),
    [to, target] = useState('es');
  const page = s.reader.page;
  const talking = useRef(false);
  useEffect(
    () => () => {
      if (talking.current) window.speechSynthesis?.cancel();
    },
    [],
  );
  async function read() {
    const rows = await pageRows(s.pdf!, page);
    const text = rows.map((row) => row.join(' ')).join('\n');
    if (!text) return show('No selectable text. Use OCR Studio first.');
    if (s.panel === 'Read aloud') {
      const voice = window.speechSynthesis
        ?.getVoices()
        .find((v) => v.localService && v.lang.startsWith(lang));
      if (!voice)
        return show('No local voice available for this language. Check installed device voices.');
      speechSynthesis.cancel();
      const phrase = new SpeechSynthesisUtterance(text);
      phrase.voice = voice;
      talking.current = true;
      phrase.onerror = () => show('Speech stopped or unavailable.');
      speechSynthesis.speak(phrase);
    } else if (s.panel === 'Translate') {
      const api = (window as unknown as { Translator: LocalTranslator }).Translator;
      const options = { sourceLanguage: lang, targetLanguage: to };
      if ((await api.availability(options)) !== 'available')
        return show('The language pair is not installed on this device.');
      const model = await api.create(options);
      try {
        show(await model.translate(text));
      } finally {
        model.destroy();
      }
    } else if (s.panel === 'Proofread') {
      const errors = text
        .split('\n')
        .flatMap((line, i) =>
          /\b([a-z]+)\s+\1\b|\s+[,.!?]|[!?]{2,}/i.test(line)
            ? ['Line ' + (i + 1) + ' · ' + line]
            : [],
        );
      show(errors.join('\n') || 'No repeated English words or common punctuation issues detected.');
    } else show(text);
  }
  return (
    <>
      {['Translate', 'Read aloud'].includes(s.panel) && (
        <label>
          Language code
          <input value={lang} onChange={(e) => change(e.target.value)} maxLength={12} />
        </label>
      )}
      {s.panel === 'Translate' && (
        <label>
          Target language
          <input value={to} onChange={(e) => target(e.target.value)} maxLength={12} />
        </label>
      )}
      <button onClick={() => void s.run(read)}>
        {s.panel} · page {page + 1}
      </button>
      {s.panel === 'Read aloud' && (
        <button onClick={() => window.speechSynthesis?.cancel()}>Stop reading</button>
      )}
      {s.panel === 'Proofread' && (
        <small>Local rules for repeated words and punctuation. No AI service.</small>
      )}
      {result && <textarea aria-label="Page results" rows={5} readOnly value={result} />}
    </>
  );
}
