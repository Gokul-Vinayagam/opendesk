import Tools from './Tools';
import { useMemo, useState, type RefObject } from 'react';
import {
  Bold,
  Italic,
  Underline,
  Strikethrough,
  Highlighter,
  Heading1,
  RemoveFormatting,
} from 'lucide-react';
import { useWords } from '../../../lib/locale';
import { revise, format, type Draft, type Edit } from '../draft';
import { all, flags } from './marks';
import { passage } from './content';
import { offset } from './selection';
import Preview from './Preview';
import Snapshot from './Snapshot';
import './draft.css';
const tools = [
  ['Bold', flags.bold, Bold],
  ['Italic', flags.italic, Italic],
  ['Underline', flags.underline, Underline],
  ['Strikethrough', flags.strike, Strikethrough],
  ['Highlight', flags.highlight, Highlighter],
  ['Heading', flags.heading, Heading1],
  ['Clear formatting', all, RemoveFormatting],
] as const;
type Props = {
  data: Draft;
  author: string;
  input: RefObject<HTMLTextAreaElement>;
  ready: boolean;
  send: (base: Draft, e: Edit) => void;
};
export default function Editor({ data, author, input, ready, send }: Props) {
  const t = useWords(),
    [error, warn] = useState(''),
    [preview, toggle] = useState(true);
  const rich = useMemo(() => (preview && data.styles.size ? passage(data) : null), [data, preview]);
  function apply(mask: number) {
    const area = input.current;
    if (!area || !ready) return;
    try {
      const a = area.selectionStart,
        b = area.selectionEnd;
      const edit = format(data, offset(data.text, a), offset(data.text, b), mask, author);
      send(data, edit);
      area.focus({ preventScroll: true });
      area.setSelectionRange(a, b);
      warn('');
      toggle(true);
    } catch (e) {
      warn(e instanceof Error ? e.message : 'Select text again.');
    }
  }
  return (
    <>
      <div className="actions draft-marks" role="group" aria-label={t('Draft formatting')}>
        {tools.map(([label, mask, Icon]) => (
          <button
            type="button"
            key={label}
            disabled={!ready || !data.text}
            title={t(label)}
            aria-label={t(label)}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => apply(mask)}
          >
            <Icon size={19} />
          </button>
        ))}
        <button
          type="button"
          disabled={!data.text}
          onClick={() => {
            input.current?.focus();
            input.current?.select();
          }}
        >
          {t('Select all text')}
        </button>
      </div>
      <label>
        Shared text
        <textarea
          aria-label="Shared text"
          ref={input}
          rows={10}
          disabled={!ready}
          maxLength={50000}
          value={data.text}
          onKeyDown={(e) => {
            if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || e.nativeEvent.isComposing)
              return;
            const mask = new Map([
              ['b', flags.bold],
              ['i', flags.italic],
              ['u', flags.underline],
            ]).get(e.key.toLowerCase());
            if (mask) {
              e.preventDefault();
              apply(mask);
            }
          }}
          onChange={(e) => {
            try {
              send(
                data,
                revise(
                  data,
                  e.target.value,
                  author,
                  true,
                  offset(e.target.value, e.target.selectionStart),
                ),
              );
              warn('');
            } catch (err) {
              warn(err instanceof Error ? err.message : 'Unable to edit.');
            }
          }}
        />
      </label>
      {error && <p role="alert">{error}</p>}
      {!!data.styles.size && (
        <>
          <label>
            <input type="checkbox" checked={preview} onChange={(e) => toggle(e.target.checked)} />{' '}
            {t('Formatted preview')}
          </label>
          {rich && <Preview source={rich} label={t('Formatted preview')} />}
        </>
      )}
      {ready && (
        <>
          <Tools input={input} data={data} send={send} author={author} />
          <Snapshot data={data} />
        </>
      )}
    </>
  );
}
