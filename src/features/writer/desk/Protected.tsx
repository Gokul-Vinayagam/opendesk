import { useState, useRef, useEffect } from 'react';
import type { ReviewExport } from './wordReview';
import { useTools } from './context';
import { exportDocx } from '../export';
import { download } from '../../pdf/desk/convert';
type Policy = NonNullable<ReviewExport['protection']>['type'];
export default function Protected() {
  const { doc, work, busy, say } = useTools();
  const [policy, choose] = useState<Policy | ''>('readOnly'),
    [includeComments, include] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const job = useRef<AbortController>();
  useEffect(() => () => job.current?.abort(), []);
  return (
    <>
      <p>
        Set Word editing restrictions on a separate DOCX copy. Other applications can ignore these
        restrictions. Anyone can still read the file.
      </p>
      <label>
        Allowed changes
        <select value={policy} onChange={(v) => choose(v.target.value as Policy | '')}>
          <option value="readOnly">Read only</option>
          <option value="comments">Comments only</option>
          <option value="trackedChanges">Force tracked edits</option>
          <option value="">No restrictions</option>
        </select>
      </label>
      {policy && (
        <label>
          Optional password to stop protection
          <input type="password" autoComplete="new-password" maxLength={15} ref={input} />
          <small>
            Up to 15 characters. Without a password anyone can disable protection in Word.
          </small>
        </label>
      )}
      <label>
        <input
          type="checkbox"
          checked={includeComments}
          onChange={(v) => include(v.target.checked)}
        />
        Include review comments
      </label>
      <button
        disabled={busy}
        onClick={() =>
          void work(async () => {
            const c = new AbortController();
            job.current = c;
            const password = input.current?.value || undefined;
            if (input.current) input.current.value = '';
            const result = await exportDocx(doc, c.signal, {
              protection: policy ? { type: policy, password } : undefined,
              includeComments,
            });
            download(result, doc.name + '-review.docx');
            say('Review copy downloaded.');
          })
        }
      >
        Download review DOCX
      </button>
      {busy && <button onClick={() => job.current?.abort()}>Cancel export</button>}
    </>
  );
}
