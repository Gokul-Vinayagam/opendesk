import AnswerTemplate from './AnswerTemplate';
import SheetAnswers from './SheetAnswers';
import { protectBackup, openBackup } from '../../lib/protectedBackup';
import { useState } from 'react';
import type { Studio } from './useStudio';
import { importValues } from './formData';
import { createTextFile, downloadFile } from '../../lib/storage';
export default function FormExchange({ s }: { s: Studio }) {
  const [password, change] = useState(''),
    [repeat, again] = useState(''),
    [busy, lock] = useState(false);
  const [info, say] = useState('');
  const values = new Map(s.values.map((v) => [v.name, v.value]));
  const fields = (s.fields ?? [])
    .filter((f) => !f.readOnly && f.kind !== 'unsupported')
    .map((f) => ({ ...f, value: values.get(f.name) ?? f.value }));
  const missing = fields.filter((f) => f.required && (!f.value || !String(f.value).trim()));
  return (
    <details>
      <summary>Review and transfer form values</summary>
      <p>
        {missing.length
          ? 'Required fields left · ' + missing.map((f) => f.name).join(', ')
          : 'All editable required fields are filled.'}
      </p>
      <p>
        Empty passphrases export plain JSON. To protect your answers, enter at least 12 characters
        twice. Enter the same passphrase once before importing protected answers. Import replaces
        matching editable values. Review them before saving.
      </p>
      <label>
        Answers passphrase (optional)
        <input
          autoComplete="new-password"
          type="password"
          disabled={busy}
          value={password}
          onChange={(e) => change(e.target.value)}
        />
      </label>
      {password && (
        <label>
          Repeat for export
          <input
            autoComplete="new-password"
            type="password"
            disabled={busy}
            value={repeat}
            onChange={(e) => again(e.target.value)}
          />
        </label>
      )}
      <button
        disabled={busy}
        onClick={async () => {
          lock(true);
          say('');
          try {
            if (password && password !== repeat) throw Error('Passphrases do not match.');
            const plain = new Blob(
              [
                JSON.stringify(
                  { version: 1, fields: fields.map(({ name, value }) => ({ name, value })) },
                  null,
                  2,
                ),
              ],
              { type: 'application/json' },
            );
            if (plain.size > 2000000) throw Error('Answers exceed the 2 MB limit.');
            const blob = password ? await protectBackup(plain, password, 'ODF1') : plain;
            downloadFile({
              ...createTextFile(password ? 'answers.odform' : 'answers.json'),
              blob,
              type: blob.type,
              size: blob.size,
            });
            change('');
            again('');
            say('Download requested. Keep the file and your passphrase safe.');
          } catch (e) {
            say(e instanceof Error ? e.message : 'Cannot export answers.');
          } finally {
            lock(false);
          }
        }}
      >
        Export answers
      </button>
      <label>
        Import answers
        <input
          type="file"
          disabled={busy}
          accept=".json,.odform"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (!file) return;
            try {
              lock(true);
              if (file.size > 2000048) throw Error('Choose a file under 2 MB.');
              const plain = file.name.toLowerCase().endsWith('.odform')
                ? await openBackup(file, password, 'ODF1')
                : file;
              const next = importValues(fields, await plain.text());
              if (!confirm('Apply ' + next.length + ' answers to the open form?')) return;
              const names = new Set(next.map((x) => x.name));
              s.setValues((old) => [...old.filter((x) => !names.has(x.name)), ...next]);
              change('');
              again('');
              say('Imported ' + next.length + ' values. Review before saving.');
            } catch (e) {
              say(e instanceof Error ? e.message : 'Check this JSON file.');
            } finally {
              lock(false);
            }
          }}
        />
      </label>
      {!!fields.length && <AnswerTemplate fields={fields} />}
      <SheetAnswers s={s} fields={fields} />
      {info && <p role="status">{info}</p>}
    </details>
  );
}
