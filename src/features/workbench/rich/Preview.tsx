import { useState, useMemo } from 'react';
import { flags } from './marks';
import { lines, isHeading, type Passage } from './content';
export default function Preview({ source, label }: { source: Passage; label: string }) {
  const [index, go] = useState(0);
  const groups = useMemo(() => {
    const pages: ReturnType<typeof lines>[] = [[]];
    let total = 0;
    for (const line of lines(source)) {
      const last = pages[pages.length - 1];
      if (last.length >= 150 || (last.length > 0 && total + line.length > 800)) {
        pages.push([]);
        total = 0;
      }
      pages[pages.length - 1].push(line);
      total += line.length;
    }
    return pages;
  }, [source]);
  const current = Math.min(index, groups.length - 1),
    rows = groups[current];
  return (
    <div role="region" aria-label={label} className="shared-proof" tabIndex={0}>
      {groups.length > 1 && (
        <div className="actions">
          <button type="button" disabled={!current} onClick={() => go(current - 1)}>
            Previous section
          </button>
          <span role="status">
            {current + 1} / {groups.length}
          </span>
          <button
            type="button"
            disabled={current === groups.length - 1}
            onClick={() => go(current + 1)}
          >
            Next section
          </button>
        </div>
      )}
      {rows.map((line, i) => {
        const Tag = isHeading(line) ? 'h3' : 'div';
        return (
          <Tag key={i}>
            {line.length ? (
              line.map(({ text, bits }, j) => {
                let x = <>{text}</>;
                if (bits & flags.bold) x = <strong>{x}</strong>;
                if (bits & flags.italic) x = <em>{x}</em>;
                if (bits & flags.underline) x = <u>{x}</u>;
                if (bits & flags.strike) x = <s>{x}</s>;
                if (bits & flags.highlight) x = <mark>{x}</mark>;
                return <span key={j}>{x}</span>;
              })
            ) : (
              <br />
            )}
          </Tag>
        );
      })}
    </div>
  );
}
