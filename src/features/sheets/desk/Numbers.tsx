import { Percent, Coins, Plus, Minus } from 'lucide-react';
import { useStudio } from './studio';
import { Tool } from './Button';
export default function Numbers() {
  const { e, s, c } = useStudio(),
    a = c.style ?? {},
    apply = e.style;
  const decimal = (delta: number) => {
    const format = a.format ?? '0',
      n = Math.max(0, Math.min(10, (format.match(/\.(0+)/)?.[1].length ?? 0) + delta));
    apply({
      format:
        (format.includes('$') ? '$' : format.includes('₹') ? '"₹"' : '') +
        (format.includes(',') ? '#,##0' : '0') +
        (n ? '.' + '0'.repeat(n) : '') +
        (format.includes('%') ? '%' : ''),
    });
  };
  return (
    <fieldset className="sh-group" disabled={s.protected}>
      <div className="sh-stack">
        <select
          aria-label="Number format"
          value={a.format ?? 'General'}
          onChange={(v) => apply({ format: v.target.value })}
        >
          {Object.entries({
            [a.format ?? 'General']: a.format ?? 'General',
            General: 'General',
            '0': 'Integer',
            '0.00': 'Decimal',
            '#,##0.00': 'Thousands',
            '0.00%': 'Percent',
            '$#,##0.00': 'Currency',
            '"₹"#,##0.00': 'Rupees',
            'yyyy-mm-dd': 'Date',
            'hh:mm': 'Time',
            '0.00E+00': 'Scientific',
            '@': 'Text',
          }).map(([val, name]) => (
            <option key={val} value={val}>
              {name}
            </option>
          ))}
        </select>
        <div>
          <Tool
            compact
            name="Currency"
            icon={Coins}
            action={() => apply({ format: '$#,##0.00' })}
          />
          <Tool compact name="Percent" icon={Percent} action={() => apply({ format: '0%' })} />
          <button title="Thousands separator" onClick={() => apply({ format: '#,##0.00' })}>
            ,
          </button>
          <Tool compact name="More decimals" icon={Plus} action={() => decimal(1)} />
          <Tool compact name="Fewer decimals" icon={Minus} action={() => decimal(-1)} />
        </div>
      </div>
    </fieldset>
  );
}
