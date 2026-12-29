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
  return (
    <>
      {(['first', 'even'] as const).map((kind) => {
        const first = setup[kind],
          odd = kind === 'first';
        return (
          <fieldset key={kind}>
            <legend>
              <label>
                <input
                  type="checkbox"
                  checked={!!first}
                  onChange={(e) =>
                    change({
                      ...setup,
                      [kind]: e.target.checked
                        ? { header: '', footer: '', numbers: false }
                        : undefined,
                    })
                  }
                />{' '}
                {t(odd ? 'Different first page' : 'Different even pages')}
              </label>
            </legend>
            {first && (
              <>
                <label>
                  {t(odd ? 'First page header' : 'Even page header')}
                  <input
                    maxLength={300}
                    value={first.header}
                    onChange={(e) =>
                      change({ ...setup, [kind]: { ...first, header: e.target.value } })
                    }
                  />
                </label>
                <label>
                  {t(odd ? 'First page footer' : 'Even page footer')}
                  <input
                    maxLength={300}
                    value={first.footer}
                    onChange={(e) =>
                      change({ ...setup, [kind]: { ...first, footer: e.target.value } })
                    }
                  />
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={first.numbers}
                    onChange={(e) =>
                      change({ ...setup, [kind]: { ...first, numbers: e.target.checked } })
                    }
                  />
                  {t(odd ? 'Show number on first page' : 'Show numbers on even pages')}
                </label>
              </>
            )}
          </fieldset>
        );
      })}
    </>
  );
}
