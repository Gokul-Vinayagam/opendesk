import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { boundedHistory } from './history';
import { useDeck } from './useDeck';
import { saveDeck, readDeck, type Deck, type Item, type Slide } from './model';
import { downloadFile, putFile } from '../../lib/storage';
import WriterGuard from '../writer/WriterGuard';
import Stage from './Stage';
import SlideTools from './SlideTools';
import Properties from './Properties';
import AnimationTimeline from './AnimationTimeline';
import Presenter from './Presenter';
import DeckDesign from './DeckDesign';
import { visibleSlide } from './master';
import ExportControls from './ExportControls';
export default function DeckEditor({ id }: { id: string }) {
  const state = useDeck(id),
    d = state.value;
  const [active, setActive] = useState(''),
    [selected, setSelected] = useState(''),
    [present, setPresent] = useState(false),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState('');
  const [past, setPast] = useState<Deck[]>([]),
    [future, setFuture] = useState<Deck[]>([]);
  const controller = useRef<AbortController>(),
    exportHost = useRef<HTMLDivElement>(null);
  useEffect(() => () => controller.current?.abort(), []);
  const s = d?.slides.find((s) => s.id === active) ?? d?.slides[0],
    o = s?.items.find((o) => o.id === selected);
  const change = (fn: (d: Deck) => Deck) => {
    if (!d) return;
    let n: Deck;
    try {
      n = readDeck(JSON.stringify(fn(d)));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Invalid change');
      return;
    }
    setPast((p) => boundedHistory([...p, d]));
    setFuture([]);
    state.change(() => n);
  };
  const edit = (fn: (s: Slide) => Slide) =>
    change((d) => ({ ...d, slides: d.slides.map((v) => (v.id === s?.id ? fn(v) : v)) }));
  const update = (key: string, patch: Partial<Item>) =>
    edit((s) => ({ ...s, items: s.items.map((o) => (o.id === key ? { ...o, ...patch } : o)) }));
  const task = async (fn: (signal: AbortSignal) => Promise<void>) => {
    const c = new AbortController();
    controller.current = c;
    setBusy(true);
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
      <header className="slide-tools">
        <Link to="/">All files</Link>
        <label>
          Presentation name
          <input value={d.name} onChange={(e) => change((d) => ({ ...d, name: e.target.value }))} />
        </label>
        <span aria-label="Presentation save status" role="status">
          {state.status}
        </span>
        <button onClick={() => void state.flush()}>Save</button>
        <button
          onClick={() =>
            void task(async () => {
              const copy = { ...d, id: crypto.randomUUID(), name: d.name + ' copy' };
              await saveDeck(copy);
              setMessage('Copy saved to All files.');
            })
          }
        >
          Save copy
        </button>
        <button
          disabled={!past.length}
          onClick={() => {
            const prev = past[past.length - 1];
            setPast(past.slice(0, -1));
            setFuture(boundedHistory([...future].reverse().concat(d)).reverse());
            state.change(() => prev);
          }}
        >
          Undo
        </button>
        <button
          disabled={!future.length}
          onClick={() => {
            setPast(boundedHistory([...past, d]));
            state.change(() => future[0]);
            setFuture(future.slice(1));
          }}
        >
          Redo
        </button>
        <button onClick={() => setPresent(true)}>Present</button>
      </header>
      {(error || state.error) && <p role="alert">{error || state.error}</p>}
      <p role="status">{message}</p>
      <DeckDesign d={d} s={s} selected={selected} change={change} />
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
      <div className="slide-workspace">
        <Stage
          slide={visibleSlide(d, s)}
          locked={(d.master ?? []).map((o) => 'master:' + o.id)}
          selected={selected}
          select={setSelected}
          update={update}
        />
        {o && (
          <Properties
            object={o}
            update={(p) => update(o.id, p)}
            remove={() => {
              edit((s) => ({ ...s, items: s.items.filter((v) => v.id !== o.id) }));
              setSelected('');
            }}
            layer={(front) =>
              edit((s) => ({
                ...s,
                items: front
                  ? [...s.items.filter((v) => v.id !== o.id), o]
                  : [o, ...s.items.filter((v) => v.id !== o.id)],
              }))
            }
          />
        )}
      </div>
      <div className="slide-tools">
        <label>
          Slide name
          <input value={s.name} onChange={(e) => edit((s) => ({ ...s, name: e.target.value }))} />
        </label>
        <label>
          Background
          <input
            type="color"
            value={s.background}
            onChange={(e) => edit((s) => ({ ...s, background: e.target.value }))}
          />
        </label>
        <label>
          Transition
          <select
            value={s.transition}
            onChange={(e) =>
              edit((s) => ({ ...s, transition: e.target.value as typeof s.transition }))
            }
          >
            {['none', 'fade', 'push', 'zoom'].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
      </div>
      <label>
        Speaker notes
        <textarea
          value={s.notes}
          onChange={(e) => edit((s) => ({ ...s, notes: e.target.value }))}
        />
      </label>
      <AnimationTimeline deck={d} slide={s} edit={edit} select={setSelected} />
      <ExportControls
        d={d}
        s={s}
        busy={busy}
        task={task}
        saveOutput={saveOutput}
        setMessage={setMessage}
        exportHost={exportHost}
        controller={controller}
      />
      <p>
        PPTX contains editable objects; transitions and animations play in OpenDesk only. PDF
        preserves appearance with searchable text. Use native projects to retain all editor
        settings. PDF/PNG contain video posters and audio labels, without playback. Delete actions
        can be restored with Undo.
      </p>
      <div ref={exportHost} className="slide-export-host" aria-hidden="true">
        {d.slides.map((s) => (
          <Stage key={s.id} slide={visibleSlide(d, s)} readonly />
        ))}
      </div>
      {present && <Presenter deck={d} exit={() => setPresent(false)} />}
    </section>
  );
}
