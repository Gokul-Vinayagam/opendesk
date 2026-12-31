import LiveTabs from '../projects/LiveTabs';
import Conflict from '../projects/Conflict';
import { useToolCache } from '../../app/useToolCache';
import { patchItem } from './editRuns';
import { Desk, useWorkspace } from './desk/context';
import { Quick, Status } from './desk/Bar';
import RibbonContent from './desk/RibbonContent';
import Panel from './desk/Panel';
import './desk/desk.css';
import DeckFind from './DeckFind';
import { showOrder } from './show';
import DeckWorkspace from './DeckWorkspace';
import DeckHeader from './DeckHeader';
import { Undo2, Redo2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { boundedHistory } from './history';
import { useDeck } from './useDeck';
import { saveDeck, readDeck, type Deck, type Item, type Slide } from './model';
import { downloadFile, putFile } from '../../lib/storage';
import WriterGuard from '../writer/WriterGuard';
import Presenter from './Presenter';
export default function DeckEditor({ id }: { id: string }) {
  useToolCache('slides');
  const w = useWorkspace();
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
    edit((s) => ({ ...s, items: s.items.map((o) => (o.id === key ? patchItem(o, patch) : o)) }));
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
    <Desk.Provider
      value={{
        ...w,
        s,
        d,
        change,
        edit,
        selected,
        setSelected,
        setActive,
        update,
        busy,
        task,
        saveOutput,
        exportHost,
        say: setMessage,
        error: setError,
        start: setPresent,
      }}
    >
      <section className="slides-editor sd-studio">
        <WriterGuard
          pending={busy || state.status !== 'Saved'}
          flush={state.flush}
          cancel={() => controller.current?.abort()}
        />
        <Conflict fork={state.fork} ready={state.status === 'Saved' && !busy} />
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
          {!state.fork && (
            <LiveTabs
              live={state.live}
              busy={busy || present !== undefined || !!w.session}
              replace={(next) => {
                setPast([]);
                setFuture([]);
                if (
                  !next.slides
                    .find((slide) => slide.id === s.id)
                    ?.items.some((o) => o.id === selected)
                )
                  setSelected('');
              }}
            />
          )}
          <Quick />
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
        <RibbonContent />
        <Panel message={message} error={error} cancel={() => controller.current?.abort()} />
        <DeckWorkspace
          d={d}
          s={s}
          selected={selected}
          setSelected={setSelected}
          setActive={setActive}
          edit={edit}
          update={update}
        />
        <Status />
        {w.session && (
          <Presenter
            {...w.session}
            exit={() => w.play(undefined)}
            record={(times) =>
              change((d) => ({
                ...d,
                slides: d.slides.map((v) =>
                  times.has(v.id) ? { ...v, advance: times.get(v.id) } : v,
                ),
              }))
            }
          />
        )}
        <div ref={exportHost} className="slide-export-host" aria-hidden="true" />
        {present !== undefined && (
          <Presenter deck={d} start={present} exit={() => setPresent(undefined)} />
        )}
      </section>
    </Desk.Provider>
  );
}
