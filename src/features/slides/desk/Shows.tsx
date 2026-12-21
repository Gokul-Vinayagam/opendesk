import { useState } from 'react';
import { useDesk } from './context';
import { showOrder } from '../show';
import { customDeck } from './custom';
export function Shows() {
  const { d, s, panel, play, close, change } = useDesk();
  const [name, set] = useState(''),
    [seconds, time] = useState(300),
    [ids, pick] = useState(() => d.slides.filter((v) => !v.hidden).map((v) => v.id));
  const shows = d.shows ?? [];
  function start(chosen: string[]) {
    const deck = customDeck(d, chosen);
    if (deck.slides.length) {
      close();
      play({ deck, start: 0 });
    }
  }
  if (panel === 'Countdown')
    return (
      <>
        <label>
          Presentation limit in seconds
          <input
            type="number"
            min="1"
            max="86400"
            value={seconds}
            onChange={(e) => time(+e.target.value)}
          />
        </label>
        <button
          disabled={seconds < 1 || seconds > 86400 || !showOrder(d).length}
          onClick={() => {
            close();
            play({ deck: d, start: d.slides.indexOf(s), countdown: seconds });
          }}
        >
          Start countdown
        </button>
      </>
    );
  return (
    <>
      <p>Build a playback order without rearranging the deck. Hidden slides are skipped.</p>
      {shows.map((v, i) => (
        <div key={i} className="sd-line">
          <button
            onClick={() => {
              set(v.name);
              pick(v.ids);
            }}
          >
            Edit {v.name}
          </button>
          <button disabled={!customDeck(d, v.ids).slides.length} onClick={() => start(v.ids)}>
            Play {v.name}
          </button>
          <button onClick={() => change((d) => ({ ...d, shows: shows.filter((a) => a !== v) }))}>
            Remove {v.name}
          </button>
        </div>
      ))}
      <label>
        Show name
        <input maxLength={100} value={name} onChange={(e) => set(e.target.value)} />
      </label>
      <div className="sd-line">
        <button onClick={() => pick([])}>Clear order</button>
        <button onClick={() => pick(d.slides.filter((a) => !a.hidden).map((a) => a.id))}>
          Select visible
        </button>
      </div>
      {d.slides.map((v, i) => (
        <label key={v.id}>
          <input
            type="checkbox"
            disabled={v.hidden}
            checked={ids.includes(v.id)}
            onChange={(e) =>
              pick(e.target.checked ? [...ids, v.id] : ids.filter((a) => a !== v.id))
            }
          />
          {i + 1}. {v.name}
          {v.hidden ? ' (hidden)' : ids.includes(v.id) ? ' · plays ' + (ids.indexOf(v.id) + 1) : ''}
        </label>
      ))}
      <button disabled={!customDeck(d, ids).slides.length} onClick={() => start(ids)}>
        Play selection
      </button>
      <button
        disabled={!name.trim() || !customDeck(d, ids).slides.length}
        onClick={() => {
          if (
            change((d) => ({
              ...d,
              shows: [...shows.filter((v) => v.name !== name.trim()), { name: name.trim(), ids }],
            }))
          )
            close();
        }}
      >
        Save custom show
      </button>
    </>
  );
}
