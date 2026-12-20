import DeckFind from './DeckFind';
import ShowSettings from './ShowSettings';
import { showOrder } from './show';
import DeckWorkspace from './DeckWorkspace';
import DeckHeader from './DeckHeader';
import { Undo2, Redo2 } from 'lucide-react';
import Ribbon from './Ribbon';
import SlideSettings from './SlideSettings';
import Layers from './Layers';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { boundedHistory } from './history';
import { useDeck } from './useDeck';
import { saveDeck, readDeck, type Deck, type Item, type Slide } from './model';
import { downloadFile, putFile } from '../../lib/storage';
import WriterGuard from '../writer/WriterGuard';
import SlideTools from './SlideTools';
import Presenter from './Presenter';
import DeckDesign from './DeckDesign';
import ExportControls from './ExportControls';
export default function DeckEditor({ id }: { id: string }) {
  const state = useDeck(id),
    d = state.value;
  const [active, setActive] = useState(''),
    [selected, setSelected] = useState(''),
    [present, setPresent] = useState<number>(),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState('');
  const [past, setPast] = useState<Deck[]>([]),
    [future, setFuture] = useState<Deck[]>([]);
  const controller = useRef<AbortController>(),
    exportHost = useRef<HTMLDivElement>(null);
  useEffect(() => () => controller.current?.abort(), []);
  const s = d?.slides.find((s) => s.id === active) ?? d?.slides[0];
  const change = (fn: (d: Deck) => Deck) => {
    if (!d) return false;
    let n: Deck;
    try {
      const candidate = fn(state.latest.current ?? d);
      readDeck(JSON.stringify(candidate));
      n = candidate;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Invalid change');
      return false;
    }
    const previous = state.latest.current ?? d;
    setPast((p) => boundedHistory([...p, previous]));
    setFuture([]);
    state.change(() => n);
    return true;
  };
  const edit = (fn: (s: Slide) => Slide) =>
    change((d) => ({ ...d, slides: d.slides.map((v) => (v.id === s?.id ? fn(v) : v)) }));
  const update = (key: string, patch: Partial<Item>) =>
    edit((s) => ({ ...s, items: s.items.map((o) => (o.id === key ? { ...o, ...patch } : o)) }));
  const task = async (fn: (signal: AbortSignal) => Promise<void>) => {
    const c = new AbortController();
    controller.current = c;
    setBusy(true);
    setMessage('');
    setError('');
    try {
      await fn(c.signal);
    } catch (e) {
      setError(
        c.signal.aborted
          ? 'Cancelled. Original unchanged.'
          : e instanceof Error
            ? e.message
            : 'Operation failed.',
      );
    } finally {
      setBusy(false);
    }
  };
  const saveOutput = async (blob: Blob, name: string) => {
    const f = {
      id: crypto.randomUUID(),
      name,
      blob,
      type: blob.type,
      size: blob.size,
      updatedAt: Date.now(),
      starred: false,
    };
    await putFile(f);
    downloadFile(f);
    setMessage('Export saved as a separate copy.');
  };
  if (!d || !s)
    return (
      <section className="content">
        <h1>Slides</h1>
        <p role="status">{state.error || 'Opening presentation…'}</p>
        <Link to="/slides/">Back to Slides</Link>
      </section>
    );
  return (
    <section className="slides-editor">
      <WriterGuard
        pending={busy || state.status !== 'Saved'}
        flush={state.flush}
        cancel={() => controller.current?.abort()}
      />
      <DeckHeader
        name={d.name}
        rename={(name) => change((d) => ({ ...d, name }))}
        status={state.status}
        save={() => void state.flush()}
        saveCopy={() =>
          void task(async () => {
            await saveDeck({ ...d, id: crypto.randomUUID(), name: d.name + ' copy' });
            setMessage('Copy saved to All files.');
          })
        }
        busy={busy}
        present={showOrder(d).length ? () => setPresent(0) : undefined}
      >
        <DeckFind
          deck={d}
          active={s.id}
          change={change}
          reveal={(id, object) => {
            setActive(id);
            setSelected(object);
          }}
        />
        <button
          title="Undo"
          aria-label="Undo"
          disabled={!past.length}
          onClick={() => {
            const prev = past[past.length - 1];
            setPast(past.slice(0, -1));
            setFuture(boundedHistory([...future].reverse().concat(d)).reverse());
            state.change(() => prev);
          }}
        >
          <Undo2 size={18} />
        </button>
        <button
          title="Redo"
          aria-label="Redo"
          disabled={!future.length}
          onClick={() => {
            setPast(boundedHistory([...past, d]));
            state.change(() => future[0]);
            setFuture(future.slice(1));
          }}
        >
          <Redo2 size={18} />
        </button>
      </DeckHeader>
      {(error || state.error) && <p role="alert">{error || state.error}</p>}
      {message && <p role="status">{message}</p>}
      {busy && <button onClick={() => controller.current?.abort()}>Cancel operation</button>}
      <Ribbon
        panels={{
          Insert: (
            <div className="deck-tool-row">
              <SlideTools
                d={d}
                s={s}
                change={change}
                edit={edit}
                setActive={setActive}
                setSelected={setSelected}
                busy={busy}
                task={task}
              />
            </div>
          ),
          Design: (
            <>
              <DeckDesign d={d} s={s} selected={selected} change={change} />
              <SlideSettings
                s={s}
                edit={edit}
                apply={() =>
                  change((deck) => ({
                    ...deck,
                    slides: deck.slides.map((page) => ({
                      ...page,
                      transition: s.transition,
                      duration: s.duration,
                    })),
                  }))
                }
              />
            </>
          ),
          Layers: (
            <Layers
              notify={setMessage}
              slide={s}
              selected={selected}
              select={setSelected}
              edit={edit}
            />
          ),
          Show: (
            <ShowSettings
              d={d}
              s={s}
              change={change}
              start={() => setPresent(d.slides.indexOf(s))}
            />
          ),
          Export: (
            <>
              <ExportControls
                d={d}
                s={s}
                busy={busy}
                task={task}
                saveOutput={saveOutput}
                setMessage={setMessage}
                exportHost={exportHost}
              />
              <p>
                PPTX keeps supported transitions, slide visibility and timing. Save a native project
                for all effects and looping. PDF includes searchable text. PDF and PNG use posters
                for video and labels for audio.
              </p>
            </>
          ),
        }}
      />
      <DeckWorkspace
        d={d}
        s={s}
        selected={selected}
        setSelected={setSelected}
        setActive={setActive}
        edit={edit}
        update={update}
      />
      <div ref={exportHost} className="slide-export-host" aria-hidden="true" />
      {present !== undefined && (
        <Presenter deck={d} start={present} exit={() => setPresent(undefined)} />
      )}
    </section>
  );
}
