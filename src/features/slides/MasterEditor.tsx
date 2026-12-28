import { useEffect, useRef, useState } from 'react';
import { item, slide, type Deck, type Item } from './model';
import Stage from './Stage';
import Properties from './Properties';
export default function MasterEditor({
  deck,
  change,
  close,
}: {
  deck: Deck;
  change: (fn: (d: Deck) => Deck) => void;
  close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null),
    [selected, setSelected] = useState('');
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  const items = deck.master ?? [],
    o = items.find((o) => o.id === selected);
  const set = (fn: (items: Item[]) => Item[]) =>
    change((d) => ({ ...d, master: fn(d.master ?? []) }));
  const update = (id: string, p: Partial<Item>) =>
    set((items) => items.map((o) => (o.id === id ? { ...o, ...p } : o)));
  return (
    <dialog
      ref={dialog}
      className="master-dialog"
      aria-labelledby="master-title"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <h2 id="master-title">Presentation master</h2>
      <p>
        These objects appear behind slide content throughout the deck. To add a logo, insert an
        image on a slide and choose Make master object. Individual slides can hide the master.
      </p>
      <div className="slide-tools">
        {(['text', 'rect', 'ellipse'] as const).map((kind) => (
          <button
            key={kind}
            disabled={items.length >= 100}
            onClick={() => {
              const o = { ...item(kind), y: 650, height: 40, fontSize: 24 };
              set((items) => [...items, o]);
              setSelected(o.id);
            }}
          >
            Add master {kind}
          </button>
        ))}
        <button autoFocus onClick={close}>
          Close master editor
        </button>
      </div>
      <div className="slide-workspace">
        <Stage
          slide={{ ...slide(), name: 'Presentation master', items }}
          selected={selected}
          select={setSelected}
          update={update}
        />
        {o && (
          <Properties
            object={o}
            update={(p) => update(o.id, p)}
            remove={() => set((items) => items.filter((v) => v.id !== o.id))}
            layer={(front) =>
              set((items) =>
                front
                  ? [...items.filter((v) => v.id !== o.id), o]
                  : [o, ...items.filter((v) => v.id !== o.id)],
              )
            }
          />
        )}
      </div>
    </dialog>
  );
}
