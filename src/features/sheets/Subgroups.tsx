import type { PivotSpec } from './pivot';
import { useWords } from '../../lib/locale';
type Period = NonNullable<PivotSpec['groupBy']>;
export default function Subgroups({
  detail,
  levels,
  groupLevels,
  groupDetail,
  chooseGroup,
}: {
  detail: string;
  levels: string;
  groupLevels: (s: string) => void;
  groupDetail: Period;
  chooseGroup: (s: Period) => void;
}) {
  const t = useWords();
  return (
    <>
      {' '}
      {detail.trim() && (
        <label>
          Group subgroup dates
          <select
            value={groupDetail}
            onChange={(e) => chooseGroup(e.target.value as typeof groupDetail)}
          >
            {['value', 'year', 'half-year', 'quarter', 'month', 'week', 'weekday'].map((x) => (
              <option key={x} value={x}>
                {x === 'value' ? 'Original values' : x}
              </option>
            ))}
          </select>
        </label>
      )}
      {detail.trim() && (
        <label>
          {t('Additional subgroup columns')}
          <input
            value={levels}
            maxLength={24}
            placeholder="D, E, F, G"
            onChange={(e) => groupLevels(e.target.value.toUpperCase())}
          />
        </label>
      )}
    </>
  );
}
