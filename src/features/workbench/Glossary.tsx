import TranslationMemory from './TranslationMemory';
import ProofReview from './ProofReview';
import { useEffect, useState } from 'react';
import { getSetting, putSetting } from '../../lib/storage';
import { gloss } from './gloss';
export default function Glossary({
  text,
  output,
  busy,
}: {
  text: string;
  output: (s: string) => void;
  busy: boolean;
}) {
  const [from, setFrom] = useState(0),
    [to, setTo] = useState(1),
    [terms, write] = useState(''),
    [msg, say] = useState('');
  useEffect(() => {
    void getSetting('office-glossary')
      .then((s) => write(s ?? ''))
      .catch(() => say('Could not load custom terms.'));
  }, []);
  return (
    <>
      <TranslationMemory text={text} output={output} busy={busy} />
      <ProofReview text={text} busy={busy} output={output} />
      <details>
        <summary>Offline office glossary</summary>
        <p>
          Replace matching words and phrases. Other text stays unchanged. This tool works without a
          browser model.
        </p>
        <div className="actions">
          {[from, to].map((value, i) => (
            <label key={i}>
              Glossary {i ? 'target' : 'source'}
              <select value={value} onChange={(e) => (i ? setTo : setFrom)(Number(e.target.value))}>
                {['English', 'தமிழ்', 'हिन्दी'].map((name, id) => (
                  <option value={id} key={id}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
        <label>
          Custom terms · English | Tamil | Hindi, one per line
          <textarea
            rows={3}
            maxLength={12000}
            value={terms}
            onChange={(e) => {
              write(e.target.value);
              say('');
            }}
            placeholder="office | அலுவலகம் | कार्यालय"
          />
        </label>
        <div className="actions">
          <button
            disabled={busy || !text || from === to}
            onClick={() => {
              try {
                const result = gloss(text, from, to, terms);
                output(result.text);
                say(result.count + ' matches. Review the result.');
              } catch {
                say(
                  'Enter three nonempty terms per line separated by |. Use up to 200 custom lines.',
                );
              }
            }}
          >
            Apply glossary
          </button>
          <button
            onClick={() =>
              void putSetting('office-glossary', terms)
                .then(() => say('Terms saved locally.'))
                .catch(() => say('Cannot save custom terms.'))
            }
          >
            Save custom terms
          </button>
        </div>
        <p role="status">{msg}</p>
      </details>
    </>
  );
}
