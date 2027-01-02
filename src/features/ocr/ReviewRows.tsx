import RowAudit from '../workbench/RowAudit';
import { asTabs } from '../workbench/tableInput';
import { useWords } from '../../lib/locale';
export default function ReviewRows({
  rows,
  depth,
  set,
  reset,
}: {
  rows: string[][];
  depth: number;
  set: (text: string) => void;
  reset: () => void;
}) {
  const t = useWords();
  return (
    <>
      <div style={{ overflow: 'auto', maxHeight: 220 }}>
        <table>
          <tbody>
            {rows.slice(0, 60).map((row, i) => (
              <tr key={i}>
                {row.map((v, k) => (
                  <td key={k} style={{ padding: 6, border: '1px solid var(--rim)' }}>
                    {v}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <RowAudit
        subset
        action={{
          label: t('Use in table preview'),
          apply: (data) => {
            if (
              data.length > 8000 ||
              data.some((r) => r.length > 80) ||
              data.reduce((n, r) => n + r.length, 0) > 25000
            )
              throw Error('Check the OCR table limits.');
            set(asTabs(data, 250000));
            reset();
          },
        }}
        rows={rows}
        header={depth}
      />
    </>
  );
}
