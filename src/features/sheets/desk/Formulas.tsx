import LookupBuilder from './LookupBuilder';
import { useState } from 'react';
import { useStudio } from './studio';
import { rangeOf } from '../model';
import { suggestion, destination } from './trace';
const groups: Record<string, string> = {
  Financial: 'PV FV NPV IRR PMT IPMT PPMT RATE NPER SLN SYD DB DDB MIRR RRI XIRR XNPV',
  Logical: 'IF IFS IFERROR IFNA AND OR XOR NOT TRUE FALSE SWITCH',
  Text: 'LEFT RIGHT MID LEN CONCAT CONCATENATE TEXTJOIN TEXT UPPER LOWER PROPER TRIM CLEAN REPLACE SUBSTITUTE FIND SEARCH REPT EXACT VALUE',
  'Date & time':
    'DATE TODAY NOW YEAR MONTH DAY DAYS TIME HOUR MINUTE SECOND YEARFRAC WEEKDAY EDATE EOMONTH NETWORKDAYS WORKDAY',
  Lookup:
    'XLOOKUP XMATCH LOOKUP VLOOKUP HLOOKUP INDEX MATCH CHOOSE ROW ROWS COLUMN COLUMNS ADDRESS INDIRECT OFFSET',
  'Math & trig':
    'SUM SUMIF SUMIFS PRODUCT ABS ROUND ROUNDUP ROUNDDOWN INT CEILING FLOOR MOD SQRT EXP LOG LOG10 COS SIN TAN PI POWER RAND RANDBETWEEN',
  'Quick formula': 'SUM COUNT COUNTA MIN MAX AVERAGE MEDIAN PRODUCT STDEV',
};
export function Library() {
  const { e, r, s, v, k, panel, remember, recent, put, quick } = useStudio();
  const [search, find] = useState(''),
    [text, set] = useState(''),
    [target, to] = useState(''),
    [replace, allow] = useState(false);
  const names =
    panel === 'Recently used'
      ? recent
      : groups[panel]
        ? groups[panel].split(' ').filter((f) => e.functions.includes(f))
        : e.functions;
  const fn = panel === 'Formula help' ? suggestion(text, r) : text;
  const output = (target || destination(r)).toUpperCase();
  const taken = !!s.cells[output]?.input || !!s.cells[output]?.picture;
  const errors = Object.entries(v).filter(
    ([k, val]) => s.cells[k]?.input.startsWith('=') && String(val).startsWith('#'),
  );
  if (panel === 'Error checking')
    return (
      <>
        {errors.length} possible formula errors
        {errors.slice(0, 100).map(([key, value]) => (
          <button key={key} onClick={() => e.select(key)}>
            {key} · {String(value)} · {s.cells[key]?.input}
          </button>
        ))}
      </>
    );
  if (panel === 'Calculation')
    return (
      <>
        <p>All worksheets recalculate automatically in a background worker.</p>
        <button onClick={() => e.recalculate()}>Calculate now</button>
        <label>
          <input type="checkbox" checked={e.manual} onChange={() => e.toggleManual()} />
          Manual calculation
        </label>
        {e.stale && <small>Recalculate to refresh stale results before exporting.</small>}
      </>
    );
  if (panel === 'Formula help')
    return (
      <>
        <p>
          Offline formula builder. Ask for a total, count, average, minimum, maximum, product or
          median.
        </p>
        <label>
          What should I calculate?
          <input placeholder="Average B2:B12" value={text} onChange={(v) => set(v.target.value)} />
        </label>
        <output>{fn || 'Try “total” for ' + r}</output>
        {place()}
      </>
    );
  function place() {
    return (
      <>
        <label>
          Result cell
          <input
            value={target}
            placeholder={destination(r)}
            onChange={(v) => {
              to(v.target.value);
              allow(false);
            }}
          />
        </label>
        {taken && (
          <label>
            <input type="checkbox" checked={replace} onChange={(e) => allow(e.target.checked)} />
            Replace contents of {output}
          </label>
        )}
        <button
          disabled={!fn.startsWith('=') || (taken && !replace)}
          onClick={() =>
            e.act(() => {
              rangeOf(output);
              if (output.includes(':')) throw Error('Use one result cell.');
              const name = fn.match(/^=([\w.]+)\(/)?.[1];
              if (name) remember([name, ...recent.filter((a) => a !== name)].slice(0, 10));
              put(fn, output);
              allow(false);
            })
          }
        >
          Insert formula
        </button>
      </>
    );
  }
  return (
    <>
      {panel === 'Quick formula' ? (
        <p>Calculate {r} in the first empty position directly below the selection.</p>
      ) : (
        <>
          {panel === 'Lookup' && (
            <LookupBuilder
              refText={r}
              load={(v) => {
                set(v);
                allow(false);
              }}
            />
          )}
          <label>
            Formula
            <input
              placeholder={'=SUM(' + r + ')'}
              value={text}
              onChange={(v) => set(v.target.value)}
            />
          </label>
          {place()}
          <button
            onClick={() => {
              set(s.cells[k]?.input ?? '');
              to(k);
              allow(false);
            }}
          >
            Load active cell
          </button>
        </>
      )}
      <label>
        Search functions
        <input value={search} onChange={(v) => find(v.target.value)} />
      </label>
      <div className="sh-cloud">
        {names
          .filter((n) => n.includes(search.trim().toUpperCase()))
          .map((n) => (
            <button
              key={n}
              onClick={() =>
                panel === 'Quick formula'
                  ? quick(n)
                  : set(
                      '=' +
                        n +
                        '(' +
                        (['NOW', 'TODAY', 'PI', 'RAND', 'TRUE', 'FALSE'].includes(n) ? '' : r) +
                        ')',
                    )
              }
            >
              {n}
            </button>
          ))}
      </div>
      {!names.length && <p>No functions used in this session.</p>}
    </>
  );
}
