import { translatePatterns } from './patternTranslation';
import { asTabs } from './tableInput';
import TableSource from './TableSource';
import { incomingRows } from './incoming';
import RowAudit from './RowAudit';
import { useWords } from '../../lib/locale';
import { getSetting, putSetting } from '../../lib/storage';
import { useEffect, useState } from 'react';
import {
  translationChecks,
  translateSentences,
  auditTranslations,
  memoryPairs,
  translateSaved,
} from './memory';
export default function TranslationMemory({
  text,
  output,
  busy,
}: {
  text: string;
  output: (v: string) => void;
  busy: boolean;
}) {
  const t = useWords(),
    [raw, edit] = useState(''),
    [status, say] = useState(''),
    [reverse, flip] = useState(false),
    [ready, load] = useState(false);
  function applyPairs(rows: string[][], flip = false) {
    const value = asTabs(flip ? rows.map((r) => r.slice().reverse()) : rows, 100000);
    memoryPairs(value);
    edit(value);
    say('Review these pairs before saving. Saved translations are unchanged.');
  }
  useEffect(() => {
    let active = true;
    void getSetting('translation-pairs')
      .then((s) => {
        if (active) edit(s ?? '');
      })
      .catch(() => say('Cannot load saved translations.'))
      .finally(() => {
        if (active) load(true);
      });
    return () => {
      active = false;
    };
  }, []);
  return (
    <details>
      <summary>{t('Translation memory')}</summary>
      <p>
        Paste two columns or one source | translation pair per line, in any language. Complete lines
        and tab-separated cells are matched exactly. Unmatched text stays in the result. Saved pairs
        stay in this browser. Clear and save to remove them.
      </p>
      <fieldset disabled={busy || !ready}>
        <TableSource load={(v) => applyPairs(incomingRows(v.raw, v.csv))} />
        {raw.trim() && raw.split(/\r?\n/).length <= 1001 && (
          <RowAudit
            subset
            action={{ label: t('Use translation pairs'), apply: (r) => applyPairs(r, reverse) }}
            header={0}
            key={String(reverse)}
            rows={raw
              .replace(/[\r\n]+$/, '')
              .split(/\r?\n/)
              .slice(0, 1001)
              .map((line) => {
                const pair = line
                  .split(line.includes('\t') ? '\t' : '|', 3)
                  .map((v) => v.trim().normalize('NFC'));
                return reverse ? pair.reverse() : pair;
              })}
          />
        )}
        <label htmlFor="translation-pairs">Translation pairs</label>
        <textarea
          id="translation-pairs"
          rows={5}
          maxLength={100000}
          placeholder="Good morning | காலை வணக்கம்"
          value={raw}
          onChange={(e) => {
            edit(e.target.value);
            say('');
          }}
        />
        <label>
          <input type="checkbox" checked={reverse} onChange={(e) => flip(e.target.checked)} />
          Translate in reverse
        </label>
        <button
          onClick={async () => {
            try {
              const pairs = memoryPairs(raw);
              await putSetting('translation-pairs', raw);
              say(pairs.size + ' pairs saved locally.');
            } catch (e) {
              say(e instanceof Error ? e.message : 'Storage unavailable.');
            }
          }}
        >
          {t('Save translations')}
        </button>
        <details>
          <summary>{t('Translate variable text')}</summary>
          <p>
            Use matching field names on both sides. Example:{' '}
            <code>{'Invoice {{id}} for {{name}} | {{name}} का बिल {{id}}'}</code>. Each field keeps
            its value. Check the output before using it.
          </p>
          <button
            disabled={!text.trim() || !raw.trim()}
            onClick={() => {
              try {
                const v = translatePatterns(text, raw, reverse);
                output(v.result);
                say(v.matched + ' matched.');
              } catch (e) {
                say(e instanceof Error ? e.message : 'Check template pairs.');
              }
            }}
          >
            {t('Apply translation templates')}
          </button>
        </details>
        <button
          disabled={!text.trim() || !raw.trim()}
          onClick={() => {
            try {
              const next = translateSentences(text, raw, reverse);
              output(next.result);
              say(next.matched + ' sentences matched · ' + next.remaining + ' unchanged.');
            } catch (e) {
              say(e instanceof Error ? e.message : 'Review translations.');
            }
          }}
        >
          {t('Translate matching sentences')}
        </button>
        <button
          disabled={!text.trim() || !raw.trim()}
          onClick={() => {
            try {
              const next = translateSaved(text, raw, reverse);
              output(next.result);
              say(next.matched + ' matched · ' + next.remaining + ' untranslated.');
            } catch (e) {
              say(e instanceof Error ? e.message : 'Review pairs.');
            }
          }}
        >
          {t('Apply saved translations')}
        </button>
        <button
          disabled={!text.trim()}
          onClick={() => {
            try {
              const report = auditTranslations(text, raw, reverse);
              output(report.result);
              say(report.summary);
            } catch (e) {
              say(e instanceof Error ? e.message : 'Review pairs.');
            }
          }}
        >
          {t('List untranslated text')}
        </button>
        <p>
          Compare numbers, links and template placeholders in matching lines and cells. Review
          differences in local number formats manually.
        </p>
        <button
          disabled={!text.trim() || !raw.trim()}
          onClick={() => {
            try {
              const next = translationChecks(text, raw, reverse);
              output(next.result);
              say(next.summary);
            } catch (e) {
              say(e instanceof Error ? e.message : 'Review pairs.');
            }
          }}
        >
          {t('Check translated values')}
        </button>
      </fieldset>
      <p role="status">{status}</p>
    </details>
  );
}
