import { useState } from 'react';
import { useTools, insertText, selected } from './context';
import { plainText } from '../model';
import { download } from '../../pdf/desk/convert';
const groups = [
  'able capable competent',
  'accurate exact precise correct',
  'achieve accomplish attain',
  'answer reply response',
  'ask inquire request',
  'bad poor inadequate',
  'beautiful lovely elegant',
  'begin start commence',
  'big large substantial',
  'build make create construct',
  'change alter modify revise',
  'clear simple understandable',
  'close finish end conclude',
  'common frequent usual',
  'complex complicated intricate',
  'different distinct diverse',
  'difficult hard challenging',
  'easy simple effortless',
  'effective useful efficient',
  'explain clarify describe',
  'fast quick rapid swift',
  'find discover locate',
  'good excellent fine positive',
  'great significant outstanding',
  'happy pleased glad delighted',
  'help assist support aid',
  'idea thought concept',
  'important crucial essential significant',
  'improve enhance strengthen refine',
  'increase grow expand',
  'interesting engaging compelling',
  'issue problem challenge',
  'job work task',
  'keep maintain retain',
  'main primary central',
  'method approach technique',
  'need require want',
  'new recent modern',
  'old previous former',
  'plan strategy proposal',
  'provide give supply',
  'reason cause explanation',
  'reduce decrease lower',
  'reliable dependable trustworthy',
  'result outcome effect',
  'review assess evaluate',
  'safe secure protected',
  'say state report',
  'show demonstrate illustrate',
  'small little minor',
  'strong powerful robust',
  'study research analysis',
  'think consider reflect',
  'use apply employ',
  'very highly extremely',
  'write compose draft',
];
export function Synonyms() {
  const { e, close } = useTools();
  const [text, set] = useState(selected(e).trim());
  const rows = [
    ...new Set(
      groups.flatMap((g) => (g.split(' ').includes(text.toLowerCase()) ? g.split(' ') : [])),
    ),
  ].filter((t) => t !== text.toLowerCase());
  return (
    <>
      <label>
        English word
        <input value={text} onChange={(v) => set(v.target.value)} />
      </label>
      <small>Small offline word bank. Pick a word to insert or replace the selection.</small>
      <div className="wd-row">
        {rows.length ? (
          rows.map((t) => (
            <button
              key={t}
              onClick={() => {
                insertText(e, t);
                close();
              }}
            >
              {t}
            </button>
          ))
        ) : (
          <p>No match. Try “improve” or “good”.</p>
        )}
      </div>
    </>
  );
}
export function Inspect() {
  const { doc, e } = useTools();
  const [mode, set] = useState('JSON');
  const text =
    mode === 'JSON'
      ? JSON.stringify(doc.body, null, 2)
      : mode === 'HTML'
        ? e.getHTML()
        : plainText(doc.body);
  return (
    <>
      <p>
        Inspect local document structure. JSON can include comments and embedded pictures. No code
        is executed.
      </p>
      <select aria-label="Inspect format" value={mode} onChange={(v) => set(v.target.value)}>
        <option>JSON</option>
        <option>HTML</option>
        <option>Text</option>
      </select>
      <textarea aria-label="Source" readOnly rows={10} value={text.slice(0, 80000)} />
      {text.length > 80000 && <small>Preview limited to 80,000 characters.</small>}
      <button onClick={() => download(new Blob([text], { type: 'text/plain' }), 'source.txt')}>
        Download full source
      </button>
    </>
  );
}
interface LocalAPI {
  availability: (o: Record<string, string>) => Promise<string>;
  create: (o: Record<string, string>) => Promise<{
    write: (value: string) => Promise<string>;
    rewrite: (value: string) => Promise<string>;
    destroy: () => void;
  }>;
}
export function LocalWriting() {
  const { work, e, close } = useTools();
  return (
    <Composition
      initial={selected(e)}
      work={work}
      insert={(value) => {
        insertText(e, value);
        close();
      }}
    />
  );
}
export function Composition({
  initial,
  work,
  insert,
}: {
  initial: string;
  work: (fn: () => Promise<void>) => Promise<void>;
  insert: (value: string) => void;
}) {
  const api = window as unknown as { Writer?: LocalAPI; Rewriter?: LocalAPI };
  const [mode, pick] = useState(api.Rewriter ? 'Rewrite' : 'Write');
  const [input, set] = useState(initial),
    [result, show] = useState('');
  return (
    <>
      <p>
        Uses only a model already available in your browser. Verify generated text before inserting.
      </p>
      <select
        aria-label="Writing action"
        value={mode}
        onChange={(v) => {
          pick(v.target.value);
          show('');
        }}
      >
        {api.Writer && <option>Write</option>}
        {api.Rewriter &&
          ['Rewrite', 'Shorter', 'Longer', 'More formal'].map((t) => <option key={t}>{t}</option>)}
      </select>
      <label>
        Input
        <textarea
          value={input}
          onChange={(v) => {
            set(v.target.value);
            show('');
          }}
        />
      </label>
      <button
        disabled={!input.trim()}
        onClick={() =>
          void work(async () => {
            const engine = mode === 'Write' ? api.Writer : api.Rewriter;
            const opts: Record<string, string> = {};
            if (mode === 'Shorter' || mode === 'Longer') opts.length = mode.toLowerCase();
            if (mode === 'More formal') opts.tone = 'more-formal';
            if (
              !engine ||
              typeof engine.availability !== 'function' ||
              (await engine.availability(opts)) !== 'available'
            )
              throw Error('No compatible on-device model is ready.');
            const model = await engine.create(opts);
            try {
              show(mode === 'Write' ? await model.write(input) : await model.rewrite(input));
            } finally {
              model.destroy();
            }
          })
        }
      >
        Generate locally
      </button>
      {result && (
        <>
          <textarea aria-label="Result" value={result} onChange={(v) => show(v.target.value)} />
          <button
            onClick={() => {
              insert(result);
            }}
          >
            Use result
          </button>
        </>
      )}
    </>
  );
}
