import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ScanText, ArrowUpRight } from 'lucide-react';
import { category } from './library';
import { fileRoute } from '../../lib/fileRoute';
import { readable } from '../workbench/source';
import { dateLabel, fileSize } from '../../lib/fileFormat';
import type { useLibrary } from './useLibrary';
export default function Results({
  state: s,
  scanning,
}: {
  state: ReturnType<typeof useLibrary>;
  scanning: boolean;
}) {
  const [limit, more] = useState(60);
  const { matches, group } = s;
  const active = new Set(s.selected),
    visible = new Set(matches.map((f) => f.id));
  const checked = matches.length > 0 && matches.every((f) => active.has(f.id));
  return (
    <div className="collection-table">
      <label className="all-results">
        <input
          type="checkbox"
          checked={checked}
          disabled={!matches.length || scanning}
          onChange={() =>
            s.select(
              checked
                ? s.selected.filter((id) => !visible.has(id))
                : [...new Set([...s.selected, ...matches.map((f) => f.id)])],
            )
          }
        />
        Select results
      </label>
      {matches.slice(0, limit).map((f) => {
        const hit = s.result?.hits.get(f.id);
        return (
          <article key={f.id} data-picked={active.has(f.id)}>
            <label>
              <input
                aria-label={'Select ' + f.name}
                type="checkbox"
                checked={active.has(f.id)}
                onChange={() => s.toggle(f.id)}
              />
              <span>
                <strong>{f.name}</strong>
                <small>
                  {category(f)} · {fileSize(f.size)} · {dateLabel(f.updatedAt)}
                </small>
                {hit && (
                  <span className="excerpt">
                    {hit.before}
                    <mark>{hit.hit}</mark>
                    {hit.after}
                  </span>
                )}
              </span>
            </label>
            <div>
              {readable(f) && (
                <button
                  aria-label={'Preview ' + f.name}
                  title="Text preview"
                  onClick={() => void s.run('reader', [f])}
                >
                  <ScanText size={18} />
                </button>
              )}
              <Link title="Open file" to={fileRoute(f)} aria-label={'Open ' + f.name}>
                <ArrowUpRight size={19} />
              </Link>
            </div>
          </article>
        );
      })}
      {!matches.length && !scanning && (
        <p>
          {!s.files.length
            ? 'Open files from Home to get started.'
            : group && !group.ids.length
              ? 'Select files in All local files and choose Add to collection.'
              : 'No matches. Try another phrase or change your filters.'}
        </p>
      )}
      {matches.length > limit && <button onClick={() => more(limit + 60)}>Show more files</button>}
    </div>
  );
}
