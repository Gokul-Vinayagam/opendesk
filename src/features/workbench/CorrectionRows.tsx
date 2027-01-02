import { useWords } from '../../lib/locale';
import type { cleanRows } from './cleanRows';

export default function CorrectionRows({
  changes,
  skipped,
  choose,
  offset,
}: {
  changes: ReturnType<typeof cleanRows>['changes'];
  skipped: ReadonlySet<number>;
  choose: (indices: Set<number>) => void;
  offset: number;
}) {
  const t = useWords();
  return (
    <div style={{ overflow: 'auto', maxHeight: 280 }}>
      <table>
        <thead>
          <tr>
            <th>Row</th>
            <th>{t('Current')}</th>
            <th>{t('After cleanup')}</th>
          </tr>
        </thead>
        <tbody>
          {changes.map((r) => (
            <tr key={r.index}>
              <th scope="row">
                <label>
                  <input
                    type="checkbox"
                    aria-label={t('Apply correction to row') + ' ' + (offset + 1 + r.index)}
                    checked={!skipped.has(r.index)}
                    onChange={(e) => {
                      const next = new Set(skipped);
                      if (e.target.checked) next.delete(r.index);
                      else next.add(r.index);
                      choose(next);
                    }}
                  />
                  {offset + 1 + r.index}
                </label>
              </th>
              {[r.before, r.after].map((values, i) => (
                <td key={i} style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
                  {values
                    ? values.map((v, j) => (
                        <div key={j}>
                          {j + 1} · {v || '∅'}
                        </div>
                      ))
                    : t('Removed row')}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
