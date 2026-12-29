import Subgroups from './Subgroups';
import PivotFilters from './PivotFilters';
import { useState } from 'react';
import { utils } from 'xlsx';
import { metrics, type PivotSpec } from './pivot';
import type { Sheet } from './model';

function column(name: string) {
  if (!/^[a-z]{1,3}$/i.test(name.trim())) throw new Error('Enter a column letter such as B.');
  return utils.decode_col(name.trim().toUpperCase());
}
export default function PivotPanel({
  sheet,
  selection,
  act,
  create,
  initial,
}: {
  sheet: Sheet;
  selection: string;
  initial?: PivotSpec;
  act: (fn: () => void) => void;
  create: (spec: PivotSpec) => void;
}) {
  const [levels, groupLevels] = useState(
    initial?.levels?.map((v) => utils.encode_col(v)).join(', ') ?? '',
  );
  const [groupDetail, chooseGroup] = useState<NonNullable<PivotSpec['groupBy']>>(
    initial?.detailGroup ?? 'value',
  );
  const [detail, subgroup] = useState(
    initial?.detail === undefined ? '' : utils.encode_col(initial.detail),
  );
  const [where, filter] = useState<NonNullable<PivotSpec['where']>>(initial?.where ?? []);
  const [top, limit] = useState(initial?.top?.toString() ?? ''),
    [groupBy, groupKey] = useState<NonNullable<PivotSpec['groupBy']>>(initial?.groupBy ?? 'value');
  const [range, setRange] = useState(selection);
  const [group, setGroup] = useState(initial ? utils.encode_col(initial.row) : 'A'),
    [value, setValue] = useState(initial ? utils.encode_col(initial.value) : 'B'),
    [split, setSplit] = useState(
      initial?.column === undefined ? '' : utils.encode_col(initial.column),
    );
  const [period, choosePeriod] = useState<NonNullable<PivotSpec['groupBy']>>(
    initial?.columnGroup ?? 'value',
  );
  const [metric, setMetric] = useState<PivotSpec['metric']>(initial?.metric ?? 'sum');
  const [order, setOrder] = useState<PivotSpec['order']>(initial?.order ?? 'source'),
    [share, setShare] = useState<PivotSpec['share']>(initial?.share ?? 'value');
  const [totals, setTotals] = useState(initial?.totals ?? true),
    [filtered, setFiltered] = useState(initial?.filtered ?? false);
  return (
    <section className="pivot-panel">
      <h3>{initial ? 'Edit pivot' : 'Pivot summary'}</h3>
      {initial && (
        <label>
          Source range
          <input value={range} onChange={(e) => setRange(e.target.value.toUpperCase())} />
        </label>
      )}
      <p>Use a range with headings. Refresh the linked summary after source changes.</p>
      <div className="pivot-fields">
        <label>
          Group column
          <input
            value={group}
            maxLength={3}
            onChange={(e) => setGroup(e.target.value.toUpperCase())}
          />
        </label>
        <label>
          Value column
          <input
            value={value}
            maxLength={3}
            onChange={(e) => setValue(e.target.value.toUpperCase())}
          />
        </label>
      </div>
      <label>
        Aggregate
        <select
          value={metric}
          onChange={(e) => {
            setMetric(e.target.value as PivotSpec['metric']);
            if (!['sum', 'count'].includes(e.target.value)) setShare('value');
          }}
        >
          {metrics.map((v) => (
            <option key={v} value={v}>
              {v === 'count'
                ? 'Count rows'
                : v === 'distinct'
                  ? 'Count distinct'
                  : v === 'stdev'
                    ? 'Sample deviation'
                    : v === 'variance'
                      ? 'Sample variance'
                      : v}
            </option>
          ))}
        </select>
      </label>
      <details>
        <summary>Pivot options</summary>
        <label>
          Split by column
          <input
            placeholder="Optional, e.g. C"
            value={split}
            maxLength={3}
            onChange={(e) => setSplit(e.target.value.toUpperCase())}
          />
        </label>
        <label>
          Group rows by
          <select value={groupBy} onChange={(e) => groupKey(e.target.value as typeof groupBy)}>
            <option value="value">Original value</option>
            <option value="year">Year</option>
            <option value="quarter">Quarter</option>
            <option value="month">Month</option>
            <option value="half-year">Half year</option>
            <option value="week">Week starting Monday</option>
            <option value="weekday">Day of week</option>
          </select>
        </label>
        {split.trim() && (
          <label>
            Group columns by
            <select value={period} onChange={(e) => choosePeriod(e.target.value as typeof period)}>
              <option value="value">Original value</option>
              <option value="year">Year</option>
              <option value="quarter">Quarter</option>
              <option value="month">Month</option>
              <option value="half-year">Half year</option>
              <option value="week">Week starting Monday</option>
              <option value="weekday">Day of week</option>
            </select>
          </label>
        )}
        <label>
          Top groups by value
          <input
            type="number"
            min={1}
            max={50000}
            placeholder="All"
            value={top}
            onChange={(e) => limit(e.target.value)}
          />
        </label>
        {top && <p>Results rank highest first. Remaining rows are combined into Other groups.</p>}
        <label>
          Row order
          <select
            disabled={!!top}
            value={order}
            onChange={(e) => setOrder(e.target.value as typeof order)}
          >
            <option value="source">Source order</option>
            <option value="label">A to Z</option>
            <option value="descending">Largest first</option>
          </select>
        </label>
        {['sum', 'count'].includes(metric) && (
          <label>
            Show values as
            <select value={share} onChange={(e) => setShare(e.target.value as typeof share)}>
              <option value="value">Values</option>
              <option value="total">% of grand total</option>
              <option value="row">% of row</option>
              <option value="column">% of column</option>
            </select>
          </label>
        )}
        <label>
          <input type="checkbox" checked={totals} onChange={(e) => setTotals(e.target.checked)} />
          Grand totals
        </label>
        <label>
          <input
            type="checkbox"
            checked={filtered}
            onChange={(e) => setFiltered(e.target.checked)}
          />
          Use source filters
        </label>
      </details>
      <label>
        Subgroup column (optional)
        <input
          maxLength={3}
          value={detail}
          placeholder="C"
          onChange={(e) => subgroup(e.target.value.toUpperCase())}
        />
      </label>
      <Subgroups
        detail={detail}
        levels={levels}
        groupLevels={groupLevels}
        groupDetail={groupDetail}
        chooseGroup={chooseGroup}
      />{' '}
      <PivotFilters value={where} set={filter} />
      <button
        onClick={() =>
          act(() =>
            create({
              source: sheet.id,
              range: initial ? range : selection,
              row: column(group),
              levels:
                detail.trim() && levels.trim()
                  ? levels.split(',').map((s) => column(s.trim()))
                  : undefined,
              detailGroup: detail.trim() ? groupDetail : undefined,
              detail: detail.trim() ? column(detail) : undefined,
              value: column(value),
              column: split.trim() ? column(split) : undefined,
              metric,
              where,
              top: top ? Number(top) : undefined,
              groupBy,
              columnGroup: split.trim() ? period : undefined,
              filtered,
              totals,
              order,
              share,
            }),
          )
        }
      >
        {initial ? 'Update pivot' : 'Create pivot sheet'}
      </button>
    </section>
  );
}
