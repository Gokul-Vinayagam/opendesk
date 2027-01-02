import { useState } from 'react';
import { lookupExample } from './lookupExample';
export default function LookupBuilder({
  refText,
  load,
}: {
  refText: string;
  load: (v: string) => void;
}) {
  const [query, set] = useState(''),
    [horizontal, across] = useState(false),
    [order, sort] = useState<0 | 2 | -2>(0),
    [mode, match] = useState<0 | 1 | -1>(0),
    [last, reverse] = useState(false);
  const formula = lookupExample(refText, query, horizontal, last, order, mode);
  return (
    <details>
      <summary>Build an XLOOKUP</summary>
      <p>
        Select a table without headings. Search the first column to return the rest of a row, or
        search the first row to return a column. Leave room for the results.
      </p>
      <label>
        Find in {refText}
        <input value={query} maxLength={250} onChange={(e) => set(e.target.value)} />
      </label>
      <label>
        <input type="checkbox" checked={horizontal} onChange={(e) => across(e.target.checked)} />
        Search across the first row
      </label>
      <label>
        Search order
        <select value={order} onChange={(e) => sort(Number(e.target.value) as 0 | 2 | -2)}>
          <option value={0}>Any order</option>
          <option value={2}>Ascending · binary search</option>
          <option value={-2}>Descending · binary search</option>
        </select>
      </label>
      <label>
        If there is no exact match
        <select value={mode} onChange={(e) => match(Number(e.target.value) as 0 | 1 | -1)}>
          <option value={0}>Return “No match”</option>
          <option value={-1}>Next smaller value</option>
          <option value={1}>Next larger value</option>
        </select>
      </label>
      {order ? (
        <p>
          Use sorted numbers or sorted text of the same type as your search. Check for empty cells.
          The first exact match wins.
        </p>
      ) : (
        <label>
          <input type="checkbox" checked={last} onChange={(e) => reverse(e.target.checked)} />
          Return the last match
        </label>
      )}
      {formula ? (
        <p style={{ overflowWrap: 'anywhere' }}>{formula}</p>
      ) : (
        <p>Enter a value and select at least two {horizontal ? 'rows' : 'columns'}.</p>
      )}
      <button type="button" disabled={!formula} onClick={() => load(formula)}>
        Use lookup formula
      </button>
    </details>
  );
}
