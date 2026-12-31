import { useEffect, useRef, useState, type RefObject } from 'react';
import { getSetting } from '../../../lib/storage';
import { useWords } from '../../../lib/locale';
import { workerRequest } from '../../converter/worker';
import { replaceRange, type Draft, type Edit } from '../draft';
import { offset } from './selection';
import { operations, type Extension } from '../operations';
import { changedValues } from '../memory';
type Props = {
  data: Draft;
  input: RefObject<HTMLTextAreaElement>;
  send: (base: Draft, edit: Edit) => void;
  author: string;
};
type Result = {
  base: Draft;
  start: number;
  stop: number;
  source: string;
  text: string;
  flags: string[];
};
export default function Tools({ data, input, send, author }: Props) {
  const t = useWords(),
    [recipes, store] = useState<Extension[]>([]),
    [operation, select] = useState('proofread English');
  const [busy, lock] = useState(false),
    [issue, warn] = useState(''),
    [preview, show] = useState<Result>();
  const active = useRef<AbortController>();
  useEffect(() => () => active.current?.abort(), []);
  async function load() {
    try {
      const raw = await getSetting('workbench-extensions');
      if (!raw) return;
      const { parseExtension } = await import('../extensions');
      const list: unknown = JSON.parse(raw);
      if (!Array.isArray(list) || list.length > 50) throw Error();
      store(list.map((r) => parseExtension(JSON.stringify(r))));
    } catch {
      warn('Could not load saved recipes.');
    }
  }
  async function run() {
    const area = input.current;
    if (!area || area.selectionStart === area.selectionEnd) {
      warn('Select some text in the draft first.');
      show(undefined);
      return;
    }
    const job = new AbortController();
    active.current = job;
    const timer = setTimeout(() => job.abort(), 5000);
    lock(true);
    warn('');
    show(undefined);
    try {
      const start = offset(data.text, area.selectionStart),
        stop = offset(data.text, area.selectionEnd);
      const source = data.text.slice(area.selectionStart, area.selectionEnd);
      const recipe = operation.startsWith('recipe:')
        ? recipes.find((r) => 'recipe:' + r.name === operation)
        : { name: 'Selection', version: 1, steps: [operation] };
      if (!recipe) throw Error('Choose an available recipe.');
      const raw = JSON.stringify(recipe);
      const [terms, pairs] = await Promise.all([
        raw.includes(' terms') ? getSetting('office-glossary') : undefined,
        /saved lines|saved translations/.test(raw) ? getSetting('translation-pairs') : undefined,
      ]);
      const text = await workerRequest<string>(
        () => new Worker(new URL('../run.worker.ts', import.meta.url), { type: 'module' }),
        { text: source, raw, terms, pairs },
        job.signal,
        () => {},
      );
      if (text === source || !text.trim())
        throw Error(text === source ? 'No changes found.' : 'No output for this selection.');
      if (Array.from(text).length > 50000) throw Error('Result exceeds the shared draft limit.');
      show({ base: data, start, stop, source, text, flags: changedValues(source, text) });
    } catch (e) {
      warn(
        job.signal.aborted
          ? 'Preview stopped.'
          : e instanceof Error
            ? e.message
            : 'Unable to preview.',
      );
    } finally {
      clearTimeout(timer);
      lock(false);
    }
  }
  function commit(add: boolean) {
    if (!preview || preview.base !== data) return;
    try {
      const { start, stop, text } = preview,
        n = data.keys.length;
      send(
        data,
        add
          ? replaceRange(data, n, n, '\n\n' + text, author, false)
          : replaceRange(data, start, stop, text, author),
      );
      show(undefined);
      warn('');
    } catch (e) {
      warn(e instanceof Error ? e.message : 'Check the draft.');
    }
  }
  return (
    <details
      onToggle={(e) => {
        if (e.currentTarget.open) void load();
      }}
    >
      <summary>{t('Draft selection tools')}</summary>
      <p>
        Select text above, then preview a local operation or a recipe from Extensions. Only applied
        results enter shared history.
      </p>
      <label>
        Draft operation
        <select
          value={operation}
          disabled={busy}
          onChange={(e) => {
            select(e.target.value);
            show(undefined);
            warn('');
          }}
        >
          {recipes.map((r) => (
            <option value={'recipe:' + r.name} key={r.name}>
              Recipe · {r.name}
            </option>
          ))}
          {operations.map((op) => (
            <option key={op}>{op}</option>
          ))}
        </select>
      </label>
      <button
        type="button"
        disabled={busy}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => void run()}
      >
        {t('Preview selection')}
      </button>
      {busy && (
        <button type="button" onClick={() => active.current?.abort()}>
          {t('Cancel')}
        </button>
      )}
      {preview && preview.base !== data && (
        <p role="status">The draft changed. Select the text and preview again.</p>
      )}
      {preview && preview.base === data && (
        <>
          <div className="pair">
            <label>
              Selected passage
              <textarea aria-label="Selected passage" rows={4} readOnly value={preview.source} />
            </label>
            <label>
              Proposed result
              <textarea aria-label="Proposed result" rows={4} readOnly value={preview.text} />
            </label>
          </div>
          {!!preview.flags.length && <p>Check changes to {preview.flags.join(', ')}.</p>}
          <p>
            Replacement keeps styles common to the whole selection on its first line. Appending adds
            plain text for everyone.
          </p>
          <div className="actions">
            <button type="button" onClick={() => commit(false)}>
              {t('Replace selected text')}
            </button>
            <button type="button" onClick={() => commit(true)}>
              {t('Append result')}
            </button>
          </div>
        </>
      )}
      {issue && <p role="alert">{issue}</p>}
    </details>
  );
}
