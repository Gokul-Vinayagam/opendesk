import { useState } from 'react';
import { suggestions, applySuggestions } from './proofLines';
export default function ProofReview({
  text,
  output,
  busy,
}: {
  text: string;
  output: (v: string) => void;
  busy: boolean;
}) {
  const [review, set] = useState<{ source: string; list: ReturnType<typeof suggestions> }>(),
    [page, move] = useState(0),
    [selected, choose] = useState(new Set<number>());
  return (
    <details>
      <summary>Review English changes by line</summary>
      <button
        disabled={!text.trim() || busy}
        onClick={() => {
          const list = suggestions(text);
          set({ source: text, list });
          move(0);
          choose(new Set(list.map((v) => v.start)));
        }}
      >
        Check lines
      </button>
      {review && review.source === text && (
        <>
          <p>
            {selected.size} of {review.list.length} suggestions selected
          </p>
          {review.list.slice(page * 10, page * 10 + 10).map(({ before, after, start }) => (
            <label key={start} style={{ display: 'block' }}>
              <input
                type="checkbox"
                checked={selected.has(start)}
                onChange={(e) => {
                  const next = new Set(selected);
                  if (e.target.checked) next.add(start);
                  else next.delete(start);
                  choose(next);
                }}
              />
              <del>{before}</del> → <ins>{after}</ins>
            </label>
          ))}
          {review.list.length > 10 && (
            <>
              <button disabled={!page} onClick={() => move(page - 1)}>
                Previous suggestions
              </button>
              <button
                disabled={(page + 1) * 10 >= review.list.length}
                onClick={() => move(page + 1)}
              >
                More suggestions
              </button>
            </>
          )}
          <button
            disabled={busy || !selected.size}
            onClick={() => output(applySuggestions(text, review.list, selected))}
          >
            Use selected suggestions
          </button>
        </>
      )}
    </details>
  );
}
