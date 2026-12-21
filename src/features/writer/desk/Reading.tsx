import { useState, useEffect } from 'react';
import { useTools, selected, insertText } from './context';
export function Reading() {
  const { e, work, say } = useTools();
  const [voices, set] = useState<SpeechSynthesisVoice[]>([]);
  const [id, choose] = useState(0);
  const [speed, rate] = useState(1);
  useEffect(() => {
    const ss = window.speechSynthesis;
    if (!ss) return;
    const get = () => set(ss.getVoices().filter((v) => v.localService));
    get();
    ss.addEventListener('voiceschanged', get);
    return () => {
      ss.cancel();
      ss.removeEventListener('voiceschanged', get);
    };
  }, []);
  return (
    <>
      <label>
        Offline voice
        <select value={id} onChange={(v) => choose(+v.target.value)}>
          {voices.map((v, i) => (
            <option key={i} value={i}>
              {v.name} · {v.lang}
            </option>
          ))}
        </select>
      </label>
      <label>
        Speed {speed}×
        <input
          type="range"
          value={speed}
          min=".5"
          max="2"
          step=".1"
          onChange={(v) => rate(+v.target.value)}
        />
      </label>
      {voices[id] ? (
        <div className="wd-row">
          <button
            onClick={() =>
              void work(async () => {
                const text = selected(e) || e.getText();
                if (!text.trim()) throw Error('Select some text first.');
                speechSynthesis.cancel();
                for (const line of text.match(/[\s\S]{1,800}(?:\s|$)|[\s\S]{1,800}/g) ?? []) {
                  const m = new SpeechSynthesisUtterance(line);
                  m.voice = voices[id];
                  m.rate = speed;
                  m.onerror = () => say('Reading stopped.');
                  speechSynthesis.speak(m);
                }
              })
            }
          >
            Read aloud
          </button>
          <button onClick={() => speechSynthesis.pause()}>Pause</button>
          <button onClick={() => speechSynthesis.resume()}>Resume</button>
          <button onClick={() => speechSynthesis.cancel()}>Stop</button>
        </div>
      ) : (
        <p>No local voices found. Install a device voice and reopen this tool.</p>
      )}
    </>
  );
}
type Languages = { sourceLanguage: string; targetLanguage: string };
type Translator = {
  availability: (o: Languages) => Promise<string>;
  create: (
    o: Languages,
  ) => Promise<{ translate: (text: string) => Promise<string>; destroy: () => void }>;
};
export function Translate() {
  const { e, work, close } = useTools();
  const text = selected(e) || e.getText();
  const [from, source] = useState('en'),
    [to, target] = useState('ta'),
    [result, set] = useState('');
  return (
    <>
      <p>Uses an installed browser language pair only. Choose language codes.</p>
      <div className="wd-row">
        <label>
          From
          <input
            value={from}
            onChange={(v) => {
              source(v.target.value);
              set('');
            }}
          />
        </label>
        <label>
          To
          <input
            value={to}
            onChange={(v) => {
              target(v.target.value);
              set('');
            }}
          />
        </label>
      </div>
      <div className="wd-two">
        <textarea readOnly aria-label="Source" value={text} />
        <textarea aria-label="Translation" value={result} onChange={(v) => set(v.target.value)} />
      </div>
      <button
        onClick={() =>
          void work(async () => {
            const t = (window as unknown as { Translator: Translator }).Translator;
            const options = { sourceLanguage: from, targetLanguage: to };
            if ((await t.availability(options)) !== 'available')
              throw Error('This language pair is not installed in this browser.');
            const model = await t.create(options);
            try {
              set(await model.translate(text));
            } finally {
              model.destroy();
            }
          })
        }
      >
        Translate locally
      </button>
      <button
        disabled={!result}
        onClick={() => {
          insertText(e, result);
          close();
        }}
      >
        Insert translation
      </button>
    </>
  );
}
