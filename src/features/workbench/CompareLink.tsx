import FormatReview from './review/FormatReview';
import LineReview from './LineReview';
import MergeText, { type MergeSource } from './MergeText';
import { textRegions } from './reconcile';
import { useState } from 'react';
import { compare, type Binding } from './deviceUpdate';
import { useWords } from '../../lib/locale';
import { differences, projectLines } from './projectText';
export default function CompareLink({ binding }: { binding: Binding }) {
  const [blocks, review] = useState<{ local: string[]; device: string[] }>();
  const [source, merge] = useState<MergeSource>();
  const t = useWords(),
    [preview, show] = useState<ReturnType<typeof differences>>(),
    [msg, say] = useState(''),
    [busy, lock] = useState(false);
  async function read() {
    lock(true);
    say('Reading saved versions…');
    show(undefined);
    review(undefined);
    merge(undefined);
    try {
      const { local, file, hash, device } = await compare(binding);
      const [a, b] = await Promise.all([
        projectLines(local),
        projectLines({ name: file.name, blob: file }),
      ]);
      const result = differences(a, b);
      show(result);
      if (
        (result.left || result.right) &&
        [a, b].every((v) => v.length <= 20000 && v.reduce((n, s) => n + s.length, 0) <= 500000)
      )
        review({ local: a, device: b });
      if (
        (result.left || result.right) &&
        [local, file].every((f) => /\.(txt|md)$/i.test(f.name) && f.size <= 1000000)
      )
        merge({ regions: textRegions(a, b), hash, device });
      say(
        result.left || result.right
          ? 'Changed region after excluding common beginning and end. Showing up to 30 lines per version and 300 characters per line.'
          : 'No visible text changes. Formatting and other data may differ.',
      );
    } catch (e) {
      say(e instanceof Error ? e.message : 'Cannot compare these files.');
    } finally {
      lock(false);
    }
  }
  return (
    <div>
      <FormatReview
        id={binding.id}
        input={{
          name: binding.handle.name,
          size: 0,
          arrayBuffer: async () => {
            const f = await binding.handle.getFile();
            if (f.size > 30000000) throw Error('Compare versions up to 30 MB.');
            return f.arrayBuffer();
          },
        }}
      />
      <button disabled={busy} onClick={() => void read()}>
        {t('Compare versions')}
      </button>
      <p role="status">{msg}</p>
      {preview && (
        <>
          <p>Saved text snapshot only. Run the comparison again after edits.</p>
          <label>
            Workspace · {preview.left} lines
            <textarea readOnly rows={5} value={preview.local} />
          </label>
          <label>
            Device · {preview.right} lines
            <textarea readOnly rows={5} value={preview.device} />
          </label>
          {blocks && <LineReview {...blocks} />}
          {source && <MergeText source={source} binding={binding} />}
          <button
            onClick={() => {
              show(undefined);
              merge(undefined);
              say('');
            }}
          >
            Close comparison
          </button>
        </>
      )}
    </div>
  );
}
