import { useWords } from '../../lib/locale';
import type { PageSetup } from './model';
export default function FirstPage({
  setup,
  change,
}: {
  setup: PageSetup;
  change: (s: PageSetup) => void;
}) {
  const t = useWords();
  const first = setup.first;
  return (
    <fieldset>
      <legend>
        <label>
          <input
            type="checkbox"
            checked={!!first}
            onChange={(e) =>
              change({
                ...setup,
                first: e.target.checked ? { header: '', footer: '', numbers: false } : undefined,
              })
            }
          />{' '}
          {t('Different first page')}
        </label>
      </legend>
      {first && (
        <>
          <label>
            First page header
            <input
              maxLength={300}
              value={first.header}
              onChange={(e) => change({ ...setup, first: { ...first, header: e.target.value } })}
            />
          </label>
          <label>
            First page footer
            <input
              maxLength={300}
              value={first.footer}
              onChange={(e) => change({ ...setup, first: { ...first, footer: e.target.value } })}
            />
          </label>
          <label>
            <input
              type="checkbox"
              checked={first.numbers}
              onChange={(e) => change({ ...setup, first: { ...first, numbers: e.target.checked } })}
            />
            Show number on first page
          </label>
        </>
      )}
    </fieldset>
  );
}
