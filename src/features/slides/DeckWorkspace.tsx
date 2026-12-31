import { useDesk } from './desk/context';
import { PanelRightClose } from 'lucide-react';
import type { Deck, Slide, Item } from './model';
import Stage from './Stage';
import Filmstrip from './Filmstrip';
import Properties from './Properties';
import AnimationTimeline from './AnimationTimeline';
import { visibleSlide } from './master';
export default function DeckWorkspace({
  d,
  s,
  selected,
  setSelected,
  setActive,
  edit,
  update,
}: {
  d: Deck;
  s: Slide;
  selected: string;
  setSelected: (id: string) => void;
  setActive: (id: string) => void;
  edit: (fn: (s: Slide) => Slide) => void;
  update: (key: string, patch: Partial<Item>) => void;
}) {
  const { options, zoom, open } = useDesk();
  const o = s.items.find((o) => o.id === selected);
  const canvas = (
    <Stage
      snap={options.includes('Snap to grid')}
      slide={visibleSlide(d, s)}
      locked={(d.master ?? []).map((o) => 'master:' + o.id)}
      selected={selected}
      select={setSelected}
      update={update}
    >
      {['Ruler', 'Gridlines', 'Guides'].map(
        (v) => options.includes(v) && <div key={v} className={'sd-' + v} aria-hidden="true" />,
      )}
      {options.includes('Show marks') && !!s.comments?.length && (
        <button className="sd-badge" onClick={() => open('Comments')}>
          {s.comments.length} comments
        </button>
      )}
    </Stage>
  );
  return (
    <div className="deck-body">
      <Filmstrip
        deck={d}
        active={s.id}
        select={(id) => {
          setActive(id);
          setSelected('');
        }}
      />
      <div className="deck-main">
        <div className="slide-workspace">
          {zoom === 100 ? (
            canvas
          ) : (
            <div className="sd-scroll">
              <div className="sd-canvas" style={{ width: zoom + '%' }}>
                {canvas}
              </div>
            </div>
          )}
          {o && (
            <div className="deck-inspector">
              <button
                className="deck-done"
                onClick={() => setSelected('')}
                title="Close properties"
                aria-label="Close properties"
              >
                <PanelRightClose size={18} />
              </button>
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
            </div>
          )}
        </div>
        <label className="deck-notes">
          Speaker notes
          <textarea
            rows={1}
            aria-label="Speaker notes"
            placeholder="Add speaker notes"
            value={s.notes}
            onChange={(e) => edit((s) => ({ ...s, notes: e.target.value }))}
          />
        </label>
        <AnimationTimeline deck={d} slide={s} edit={edit} select={setSelected} />
      </div>
    </div>
  );
}
