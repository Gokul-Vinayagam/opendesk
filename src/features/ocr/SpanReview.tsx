import { useWords } from '../../lib/locale';
import { headerSpans, bodySpans } from './headerSpans';
export default function SpanReview({
  rows,
  depth,
  levels,
  setLevels,
  setDepth,
  omitSpan,
  skipSpan,
  saved,
  spans,
  body,
  selected,
  choose,
}: {
  rows: string[][];
  depth: number;
  levels: number;
  setLevels: (v: number) => void;
  setDepth: (n: number) => void;
  omitSpan: number[];
  skipSpan: (v: number[]) => void;
  saved: (v: string) => void;
  spans: ReturnType<typeof headerSpans>;
  body: ReturnType<typeof bodySpans>;
  selected: number[];
  choose: (v: number[]) => void;
}) {
  const t = useWords();
  return (
    <details>
      <summary>{t('Header rows and merged cells')}</summary>
      <label>
        Freeze header rows
        <select
          value={depth}
          onChange={(e) => {
            setDepth(+e.target.value);
            skipSpan([]);
            choose([]);
            saved('');
          }}
        >
          {Array.from({ length: Math.min(rows.length, 6) }, (_, i) => (
            <option key={i} value={i}>
              {i || 'None'}
            </option>
          ))}
        </select>
      </label>
      {depth > 0 && (
        <>
          <p>Check each suggested merge. Only empty cells to the right are included.</p>
          {!spans.length && <p>No merge candidates.</p>}
          {spans.map(({ r, first, last }, i) => (
            <label key={i}>
              <input
                type="checkbox"
                checked={!omitSpan.includes(i)}
                onChange={(e) => {
                  skipSpan(e.target.checked ? omitSpan.filter((j) => j !== i) : [...omitSpan, i]);
                  saved('');
                }}
              />
              Row {r + 1}, columns {first + 1}–{last + 1} · {rows[r][first]}
            </label>
          ))}
        </>
      )}
      <label>
        Row label columns
        <select
          value={levels}
          onChange={(e) => {
            setLevels(+e.target.value);
            choose([]);
            saved('');
          }}
        >
          {[1, 2, 3, 4, 5].map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </label>
      <h4>{t('Merge row labels')}</h4>
      <p>
        Check labels that apply to the following rows. Suggestions stop at blank records, new labels
        or a new source page. CSV keeps each cell separate.
      </p>
      {!body.length && <p>No matching rows.</p>}
      {body.length > 0 && (
        <div style={{ maxHeight: 220, overflow: 'auto' }}>
          {body.map(({ r, end, column }, i) => (
            <label key={r + '-' + column}>
              <input
                type="checkbox"
                checked={selected.includes(i)}
                onChange={(e) => {
                  choose(e.target.checked ? [...selected, i] : selected.filter((v) => v !== i));
                  saved('');
                }}
              />
              Column {column + 1} · Rows {r + 1}–{end + 1} · {rows[r][column].slice(0, 80)}
            </label>
          ))}
        </div>
      )}
      {body.length === 250 && <small>Showing up to 250 suggestions.</small>}
    </details>
  );
}
