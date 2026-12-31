import { useEffect, useRef, useState } from 'react';
import Saved from './Saved';
import { getSetting, type FileInfo } from '../../../lib/storage';
import { useWords } from '../../../lib/locale';
import { Modal } from '../Review';
import { preview, saveReviewed, type Row } from './batch';
import { initial, type Rules } from './rules';
import './bulk.css';

type Props = {
  files: FileInfo[];
  query: string;
  close: () => void;
  saved: (ids: string[]) => void;
};
export default function BulkEdit({ files, query, close, saved }: Props) {
  const t = useWords();
  const [rules, set] = useState({ ...initial, find: query }),
    [rows, show] = useState<Row[]>([]),
    [skip, omit] = useState<string[]>([]),
    [status, say] = useState(''),
    [error, report] = useState(''),
    [saving, lock] = useState(false),
    [draft, include] = useState(false),
    [done, finish] = useState<Awaited<ReturnType<typeof saveReviewed>>>();
  const active = useRef<AbortController>();
  useEffect(() => () => active.current?.abort(), []);
  const selected = rows.flatMap((r) =>
    r.ready && !skip.includes(r.ready.output.id) ? [r.ready] : [],
  );
  const update = (patch: Partial<Rules>) => {
    set((old) => ({ ...old, ...patch }));
    show([]);
    report('');
    omit([]);
  };
  const hasPdf = files.some((f) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name));
  async function run() {
    const task = new AbortController();
    active.current = task;
    show([]);
    omit([]);
    report('');
    say('Preparing…');
    try {
      const result = await preview(files, rules, task.signal, say);
      if (!task.signal.aborted) show(result);
    } catch (e) {
      if (!task.signal.aborted) report(e instanceof Error ? e.message : 'Preview failed.');
    } finally {
      say('');
      active.current = undefined;
    }
  }
  async function save() {
    lock(true);
    report('');
    try {
      const result = await saveReviewed(selected, draft);
      finish(result);
      saved(result.copies.map((f) => f.id));
    } catch (e) {
      report(e instanceof Error ? e.message : 'No copies saved. Check storage and retry.');
    } finally {
      lock(false);
    }
  }
  const title = t('Replace across files');
  if (done)
    return (
      <Modal title={title} close={close}>
        <Saved rows={selected} {...done} />
      </Modal>
    );
  return (
    <Modal title={title} close={close} locked={saving}>
      <div className="rev-panel">
        <p>
          {files.length} selected · Case-sensitive. Preview up to three examples per file. Originals
          stay unchanged.
        </p>
        <fieldset disabled={!!status || saving}>
          <label>
            {t('Replacement mode')}
            <select
              value={rules.mode}
              onChange={(e) => update({ mode: e.target.value as Rules['mode'] })}
            >
              <option value="single">{t('Find and replace')}</option>
              <option value="pairs">{t('Translation pairs')}</option>
              <option value="duplicates">{t('Remove repeated words')}</option>
            </select>
          </label>
          {rules.mode === 'single' ? (
            <div className="rev-inputs">
              <label>
                {t('Find text')}
                <input
                  maxLength={300}
                  value={rules.find}
                  onChange={(e) => update({ find: e.target.value })}
                />
              </label>
              <label>
                {t('Replace with')}
                <input
                  maxLength={500}
                  placeholder="Leave blank to delete"
                  value={rules.value}
                  onChange={(e) => update({ value: e.target.value })}
                />
              </label>
            </div>
          ) : rules.mode === 'pairs' ? (
            <>
              <label>
                {t('Translation pairs')}
                <textarea
                  rows={4}
                  maxLength={100000}
                  placeholder={'{{Name}}|Mira\nCity|Chennai'}
                  value={rules.pairs}
                  onChange={(e) => update({ pairs: e.target.value })}
                />
              </label>
              <p>
                Up to 100 rows, separated by tabs or |. Longest term first. Each match changes once.
              </p>
              <button
                disabled={!!rules.pairs}
                onClick={() =>
                  void getSetting('translation-pairs')
                    .then((p) => (p ? update({ pairs: p }) : report('No saved pairs.')))
                    .catch(() => report('Cannot load saved pairs.'))
                }
              >
                {t('Load saved pairs')}
              </button>
            </>
          ) : (
            <p>
              Collapse consecutive identical words separated by spaces or tabs. Check intentional
              repetition.
            </p>
          )}
          {rules.mode !== 'duplicates' && (
            <label>
              <input
                type="checkbox"
                checked={rules.whole}
                onChange={(e) => update({ whole: e.target.checked })}
              />{' '}
              {t('Whole words')}
            </label>
          )}
          {hasPdf && (
            <>
              <label>
                <input
                  type="checkbox"
                  checked={rules.forms}
                  onChange={(e) => update({ forms: e.target.checked })}
                />{' '}
                {t('Edit PDF form values instead of page text')}
              </label>
              <p>
                Page text requires one literal pair in supported runs. Check the result in PDF
                Studio. Replacing text is unsafe for redaction.
              </p>
            </>
          )}
        </fieldset>
        {status ? (
          <div role="status">
            {status} <button onClick={() => active.current?.abort()}>{t('Cancel')}</button>
          </div>
        ) : (
          <button disabled={saving} onClick={() => void run()}>
            {t('Preview changes')}
          </button>
        )}
        {rows.map(({ name, notice, ready }, i) => {
          const o = ready?.output;
          return (
            <section key={i}>
              {o ? (
                <>
                  <label>
                    <input
                      type="checkbox"
                      disabled={saving}
                      checked={!skip.includes(o.id)}
                      onChange={(e) =>
                        omit(e.target.checked ? skip.filter((id) => id !== o.id) : [...skip, o.id])
                      }
                    />{' '}
                    {name} · {o.count} {o.count === 1 ? t('change') : t('changes')}
                  </label>
                  {o.samples.map((s, j) => (
                    <div key={j}>
                      <small>{s.where}</small>
                      <del>{s.before}</del>
                      <ins>{s.after || '∅'}</ins>
                    </div>
                  ))}
                </>
              ) : (
                <>
                  <strong>{name}</strong> · {notice}
                </>
              )}
            </section>
          );
        })}
        {!!selected.length && (
          <label>
            <input
              disabled={saving}
              type="checkbox"
              checked={draft}
              onChange={(e) => include(e.target.checked)}
            />{' '}
            {t('Create local review draft with excerpts')}
          </label>
        )}
        {error && <p role="alert">{error}</p>}
        {!!rows.length && (
          <footer>
            <span role="status">
              {selected.length} / {files.length}
            </span>
            <button disabled={!selected.length || saving} onClick={() => void save()}>
              {saving ? 'Saving…' : t('Save selected copies')}
            </button>
          </footer>
        )}
      </div>
    </Modal>
  );
}
