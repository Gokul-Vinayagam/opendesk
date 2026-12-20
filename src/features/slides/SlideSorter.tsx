import { useRef, useState } from 'react';
import { LayoutGrid, X } from 'lucide-react';
import { saveDeck, type Deck, type Slide } from './model';
import { Thumbnail } from './Filmstrip';
import { sortSlides, selectionCopy, type Action } from './sorter';
import './sorter.css';

export default function SlideSorter({
  deck,
  current,
  change,
}: {
  deck: Deck;
  current: Slide;
  change: (fn: (d: Deck) => Deck) => boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null),
    anchor = useRef(''),
    drag = useRef('');
  const [ids, setIds] = useState(new Set<string>()),
    [open, setOpen] = useState(false);
  const [message, setMessage] = useState(''),
    [saving, setSaving] = useState(false),
    [confirm, setConfirm] = useState(false);
  const slides = deck.slides;
  const selected = slides.filter((s) => ids.has(s.id));
  const count = selected.length;
  function pick(next: Set<string>) {
    setIds(next);
    setConfirm(false);
    setMessage('');
  }
  function select(s: Slide, index: number, range: boolean) {
    const start = slides.findIndex((v) => v.id === anchor.current);
    const next = new Set(ids);
    if (range && start >= 0) {
      for (const page of slides.slice(Math.min(start, index), Math.max(start, index) + 1))
        next.add(page.id);
    } else {
      anchor.current = s.id;
      if (ids.has(s.id)) next.delete(s.id);
      else next.add(s.id);
    }
    pick(next);
  }
  function run(action: Action, group = ids) {
    try {
      const result = sortSlides(deck, group, action);
      if (
        !change((latest) => {
          if (latest !== deck) throw new Error('Presentation changed.');
          return result.deck;
        })
      )
        throw new Error('Changes refused. Check the presentation size and try again.');
      pick(result.ids);
      anchor.current = '';
      setMessage(
        'Updated ' +
          group.size +
          ' slide' +
          (group.size === 1 ? '' : 's') +
          '. Undo in the editor.',
      );
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Could not update selection.');
    }
  }
  async function copy() {
    setSaving(true);
    try {
      const file = await saveDeck(selectionCopy(deck, ids));
      setMessage('Saved ' + file.name + ' to All files.');
    } catch {
      setMessage('Could not save a copy. Check storage space and presentation size.');
    } finally {
      setSaving(false);
    }
  }
  return (
    <>
      <button
        onClick={() => {
          pick(new Set([current.id]));
          anchor.current = current.id;
          setOpen(true);
          dialog.current?.showModal();
        }}
      >
        <LayoutGrid size={16} />
        Slide sorter
      </button>
      <dialog
        className="deck-sorter"
        ref={dialog}
        aria-label="Slide sorter"
        onClose={() => setOpen(false)}
      >
        <div className="sort-row">
          <h2>Slide sorter</h2>
          <strong>
            {count} of {slides.length} selected
          </strong>
          <button
            title="Close sorter"
            aria-label="Close sorter"
            onClick={() => dialog.current?.close()}
          >
            <X size={18} />
          </button>
        </div>
        <div className="sort-row">
          <button
            onClick={() => {
              anchor.current = '';
              pick(new Set(count === slides.length ? [] : slides.map((s) => s.id)));
            }}
          >
            {count === slides.length ? 'Clear selection' : 'Select all'}
          </button>
          <select
            aria-label="Move selected slides"
            disabled={!count || count === slides.length}
            value=""
            onChange={(e) => run({ before: Number(e.target.value) })}
          >
            <option value="" disabled>
              Move before…
            </option>
            {slides.map((s, i) =>
              ids.has(s.id) ? null : (
                <option value={i} key={s.id}>
                  {i + 1}. {s.name}
                </option>
              ),
            )}
            <option value={slides.length}>End of deck</option>
          </select>
          <button disabled={!count || count + slides.length > 100} onClick={() => run('duplicate')}>
            Duplicate
          </button>
          <button
            disabled={!count}
            onClick={() => run(selected.every((s) => s.hidden) ? 'show' : 'hide')}
          >
            {count && selected.every((s) => s.hidden) ? 'Unhide' : 'Hide'}
          </button>
          <button disabled={!count || count === slides.length} onClick={() => setConfirm(true)}>
            Delete
          </button>
        </div>
        <div
          className="sort-grid"
          role="group"
          aria-label="Select slides"
          onDragEnd={() => (drag.current = '')}
        >
          {open &&
            slides.map((s, i) => (
              <div
                key={s.id}
                draggable
                onDragStart={(e) => {
                  drag.current = s.id;
                  e.dataTransfer.setData('text/plain', String(i + 1));
                  e.dataTransfer.effectAllowed = 'move';
                }}
                onDragOver={(e) => {
                  if (drag.current) e.preventDefault();
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const id = drag.current;
                  drag.current = '';
                  if (!id) return;
                  const group = ids.has(id) ? ids : new Set([id]);
                  if (!group.has(s.id)) run({ before: i }, group);
                }}
              >
                <Thumbnail
                  deck={deck}
                  slide={s}
                  index={i}
                  multi
                  active={ids.has(s.id)}
                  select={(e) => select(s, i, e.shiftKey)}
                />
              </div>
            ))}
        </div>
        <div className="sort-row">
          {confirm ? (
            <>
              <strong>Delete {count} selected?</strong>
              <button onClick={() => setConfirm(false)}>Cancel</button>
              <button onClick={() => run('delete')}>Confirm delete</button>
            </>
          ) : (
            <>
              <span role="status">
                {message || 'Tap to select. Shift selects a range. Drop before a slide to move.'}
              </span>
              <button
                disabled={!count || saving}
                className="primary-button"
                onClick={() => void copy()}
              >
                {saving ? 'Saving…' : 'Save selection as copy'}
              </button>
            </>
          )}
        </div>
      </dialog>
    </>
  );
}
