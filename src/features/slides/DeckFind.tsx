import { useMemo } from 'react';
import { ChevronUp, ChevronDown, Search, X } from 'lucide-react';
import { useFindControls, labels, type Option } from './useFindControls';
import { findText, replaceText } from './find';
import type { Deck } from './model';
import './find.css';

export default function DeckFind({
  deck,
  active,
  change,
  reveal,
}: {
  deck: Deck;
  active: string;
  change: (fn: (d: Deck) => Deck) => boolean;
  reveal: (slide: string, object: string) => void;
}) {
  const {
    dialog,
    input,
    open,
    setOpen,
    query,
    setQuery,
    replacement,
    setReplacement,
    options,
    toggle,
    index,
    setIndex,
    message,
    setMessage,
    confirm,
    setConfirm,
    reset,
    show,
  } = useFindControls();
  const { hits, limit } = useMemo(
    () =>
      findText(deck, open ? query : '', { ...options, only: options.current ? active : undefined }),
    [query, open, deck, options, active],
  );
  const pos = hits.length ? index % hits.length : 0;
  const hit = hits[pos],
    field = hit?.field,
    slide = field && deck.slides[field.slide];
  const step = (n: number) => {
    if (hits.length) reset((pos + n + hits.length) % hits.length);
  };
  function apply(all: boolean) {
    if (!hit || (all && limit)) return;
    if (all && hits.length > 1 && !confirm) {
      setConfirm(true);
      return;
    }
    setConfirm(false);
    try {
      const selected = all ? hits : [hit];
      const edits = selected.filter((h) => h.field.value.slice(h.start, h.end) !== replacement);
      if (!edits.length) {
        step(1);
        setMessage('Already identical.');
        return;
      }
      const next = replaceText(deck, edits, replacement);
      if (
        !change((current) => {
          if (current !== deck) throw new Error('The slide changed. Search again.');
          return next;
        })
      ) {
        setMessage('Could not apply edits. The presentation may exceed its size limit.');
        return;
      }
      const repeat =
        !all &&
        replacement &&
        findText(next, query, { ...options, only: slide.id }).hits.some(
          (h) =>
            h.field.item === field.item &&
            h.field.key === field.key &&
            h.field.label === field.label &&
            h.start === hit.start,
        );
      setIndex(all ? 0 : pos + (repeat ? 1 : 0));
      setMessage('Replaced ' + edits.length + '. Undo in the editor to restore.');
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'No changes applied.');
    }
  }
  return (
    <>
      <button
        title="Find and replace (Ctrl or ⌘ + F)"
        aria-label="Find and replace"
        aria-keyshortcuts="Control+f Meta+f"
        onClick={show}
      >
        <Search size={18} />
      </button>
      <dialog
        className="deck-find"
        ref={dialog}
        aria-label="Find and replace"
        onClose={() => setOpen(false)}
      >
        <div className="find-line">
          <h2>Find and replace</h2>
          <button
            aria-label="Close search"
            title="Close search"
            onClick={() => dialog.current?.close()}
          >
            <X size={18} />
          </button>
        </div>
        <div className="find-line">
          <input
            ref={input}
            aria-label="Find text"
            placeholder="Search slides"
            autoComplete="off"
            value={query}
            maxLength={512}
            onChange={(e) => {
              reset();
              setQuery(e.target.value);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                e.preventDefault();
                step(e.shiftKey ? -1 : 1);
              }
            }}
          />
          <button
            aria-label="Previous match"
            title="Previous match (Shift + Enter)"
            disabled={!hit}
            onClick={() => step(-1)}
          >
            <ChevronUp size={18} />
          </button>
          <button
            aria-label="Next match"
            title="Next match (Enter)"
            disabled={!hit}
            onClick={() => step(1)}
          >
            <ChevronDown size={18} />
          </button>
        </div>
        <input
          aria-label="Replace with"
          autoComplete="off"
          placeholder="Replace with"
          value={replacement}
          maxLength={2000}
          onChange={(e) => {
            setMessage('');
            setConfirm(false);
            setReplacement(e.target.value);
          }}
        />
        <div className="find-options">
          {(Object.keys(labels) as Option[]).map((k) => (
            <label key={k}>
              <input type="checkbox" checked={options[k]} onChange={() => toggle(k)} />
              {labels[k]}
            </label>
          ))}
        </div>
        <div role="status" className="find-preview">
          {hit ? (
            <>
              <strong>
                {pos + 1} of {hits.length}
                {limit ? ' +' : ''} · Slide {field.slide + 1}
                {slide.hidden ? ' (hidden)' : ''}
              </strong>{' '}
              · {field.label}
              <p>
                {hit.start > 48 ? '…' : ''}
                {field.value.slice(Math.max(0, hit.start - 48), hit.start)}
                <mark>{field.value.slice(hit.start, hit.end)}</mark>
                {field.value.slice(hit.end, hit.end + 48)}
                {field.value.length > hit.end + 48 ? '…' : ''}
              </p>
            </>
          ) : query ? (
            'No matches'
          ) : (
            'Search slide names, text, tables and chart labels.'
          )}
          {limit && <p>Showing the first 5,000 matches. Narrow the search to replace all.</p>}
          {message && <p>{message}</p>}
          {confirm && (
            <p>
              {replacement ? 'Replace' : 'Remove'} all {hits.length} matches?
            </p>
          )}
        </div>
        <div className="find-line">
          {confirm ? (
            <button onClick={() => setConfirm(false)}>Cancel</button>
          ) : (
            <>
              <button
                disabled={!hit}
                onClick={() => {
                  reveal(slide.id, field.item === undefined ? '' : slide.items[field.item].id);
                  dialog.current?.close();
                }}
              >
                Go to slide
              </button>
              <button disabled={!hit} onClick={() => apply(false)}>
                Replace
              </button>
            </>
          )}
          <button className="primary-button" disabled={!hit || limit} onClick={() => apply(true)}>
            {confirm ? 'Confirm all' : 'Replace all'}
          </button>
        </div>
      </dialog>
    </>
  );
}
