import { useDesk } from './context';
import { transitions, playTransition, type Transition } from '../transitions';
import { sound } from './playback';
import AnimationProperties from '../AnimationProperties';
export function Effects({ objects = false }: { objects?: boolean }) {
  const { s, edit, change, patch, o, paint, motion, setSelected } = useDesk();
  const name = objects ? (o?.animation?.effect ?? 'none') : s.transition;
  function preview(effect: Transition) {
    const el = document.querySelector<HTMLElement>(
      objects
        ? '.slide-workspace .slide-object.selected .slide-object-content'
        : '.slide-workspace .slide-stage',
    );
    if (el) {
      el.getAnimations().forEach((a) => a.cancel());
      playTransition(
        el,
        effect,
        objects ? o?.animation?.duration : s.duration,
        objects ? (o?.animation?.easing ?? 'ease') : undefined,
      );
    }
    if (!objects && s.sound) sound(s.sound);
  }
  function apply(t: Transition) {
    if (objects)
      patch({
        animation:
          t === 'none'
            ? undefined
            : { trigger: 'click', duration: 0.5, delay: 0, ...o?.animation, effect: t },
      });
    else edit((a) => ({ ...a, transition: t }));
    preview(t);
  }
  return (
    <>
      {objects && (
        <select
          aria-label="Animate object"
          value={o?.id ?? ''}
          onChange={(e) => setSelected(e.target.value)}
        >
          <option value="">Choose object</option>
          {s.items.map((v, i) => (
            <option key={v.id} value={v.id}>
              {i + 1} · {v.text.slice(0, 24) || v.kind}
            </option>
          ))}
        </select>
      )}
      <button disabled={objects && !o} onClick={() => preview(name === 'slide' ? 'push' : name)}>
        Preview effect
      </button>
      <select
        aria-label={objects ? 'Entrance gallery' : 'Transition gallery'}
        value={name}
        disabled={objects && !o}
        onChange={(e) => apply(e.target.value as Transition)}
      >
        {name === 'slide' && <option disabled>slide</option>}
        {transitions.map((t) => (
          <option key={t} value={t}>
            {t === 'none' ? 'None · cut' : t}
          </option>
        ))}
      </select>
      <div className="sd-gallery sd-fx">
        {transitions.map((t) => (
          <button
            disabled={objects && !o}
            key={t}
            aria-pressed={t === name}
            onClick={() => apply(t)}
            title={t}
          >
            <span className={'sd-icon sd-' + t.split(' ')[0]} />
            {t}
          </button>
        ))}
      </div>
      {objects ? (
        <>
          {o && <AnimationProperties object={o} labelPrefix="Ribbon " update={patch} />}
          {o?.kind === 'text' && o.animation && (
            <label>
              Text animation
              <select
                value={o.reveal ?? ''}
                onChange={(e) =>
                  patch({ reveal: (e.target.value || undefined) as typeof o.reveal })
                }
              >
                <option value="">As one box</option>
                <option value="words">By word</option>
                <option value="paragraphs">By paragraph</option>
              </select>
            </label>
          )}
          <button disabled={!o?.animation} onClick={() => paint(o?.animation)}>
            Copy animation
          </button>
          <button
            disabled={!motion || !o}
            onClick={() => patch({ animation: { ...motion!, order: o?.animation?.order } })}
          >
            Animation painter
          </button>
          <button disabled={!o?.animation} onClick={() => apply('none')}>
            Delete animation
          </button>
        </>
      ) : (
        <>
          <label>
            Speed (s)
            <input
              key={s.id}
              type="number"
              min=".1"
              max="3"
              step=".1"
              value={s.duration ?? 0.4}
              onChange={(v) => {
                const n = +v.target.value;
                if (n >= 0.1 && n <= 3) edit((a) => ({ ...a, duration: n }));
              }}
            />
          </label>
          <label>
            Sound
            <select
              value={s.sound ?? ''}
              onChange={(e) => {
                const value = e.target.value as typeof s.sound;
                edit((a) => ({ ...a, sound: value || undefined }));
                if (value) sound(value);
              }}
            >
              <option value="">No sound</option>
              {['Click', 'Bell', 'Pop'].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <label>
            <input
              type="checkbox"
              checked={!s.noClick}
              onChange={() => edit((a) => ({ ...a, noClick: !a.noClick }))}
            />{' '}
            Click to advance
          </label>
          <label>
            Auto seconds
            <input
              aria-label="Slide auto seconds"
              type="number"
              min="0"
              max="3600"
              title="0 turns automatic advance off"
              value={s.advance ?? 0}
              onChange={(v) => {
                const n = +v.target.value;
                if (n >= 0 && n <= 3600) edit((a) => ({ ...a, advance: n || undefined }));
              }}
            />
          </label>
          <button
            onClick={() =>
              change((d) => ({
                ...d,
                slides: d.slides.map((v) => ({
                  ...v,
                  transition: s.transition,
                  duration: s.duration,
                  noClick: s.noClick,
                  advance: s.advance,
                  sound: s.sound,
                })),
              }))
            }
          >
            Apply all settings
          </button>
        </>
      )}
    </>
  );
}
