import { transitions } from './transitions';
import type { Item } from './model';
export default function AnimationProperties({
  object,
  update,
  labelPrefix = '',
}: {
  labelPrefix?: string;
  object: Item;
  update: (p: Partial<Item>) => void;
}) {
  const a = object.animation;
  return (
    <fieldset>
      <legend>Presentation animation</legend>
      <label>
        Animation effect
        <select
          aria-label={labelPrefix + 'Animation effect'}
          value={a?.effect ?? 'none'}
          onChange={(e) =>
            update({
              animation:
                e.target.value === 'none'
                  ? undefined
                  : {
                      ...(a?.easing ? { easing: a.easing } : {}),
                      ...(a?.order !== undefined ? { order: a.order } : {}),
                      effect: e.target.value as NonNullable<Item['animation']>['effect'],
                      trigger: a?.trigger ?? 'click',
                      delay: a?.delay ?? 0,
                      duration: a?.duration ?? 0.5,
                    },
            })
          }
        >
          {['none', 'slide', ...transitions.filter((t) => t !== 'none')].map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </label>
      {a && (
        <>
          <label>
            Animation trigger
            <select
              aria-label={labelPrefix + 'Animation trigger'}
              value={a.trigger}
              onChange={(e) =>
                update({ animation: { ...a, trigger: e.target.value as typeof a.trigger } })
              }
            >
              <option value="click">On next click</option>
              <option value="auto">When slide opens</option>
              <option value="with">With previous</option>
              <option value="after">After previous</option>
            </select>
          </label>
          <label>
            Timing curve
            <select
              aria-label={labelPrefix + 'Timing curve'}
              value={a.easing ?? 'ease'}
              onChange={(e) =>
                update({ animation: { ...a, easing: e.target.value as typeof a.easing } })
              }
            >
              {['ease', 'linear', 'ease-in', 'ease-out', 'ease-in-out'].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          {(['delay', 'duration'] as const).map((k) => (
            <label key={k}>
              Animation {k} (seconds)
              <input
                aria-label={labelPrefix + 'Animation ' + k}
                type="number"
                min={k === 'delay' ? 0 : 0.1}
                max="30"
                step="0.1"
                value={a[k]}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  if (n >= (k === 'delay' ? 0 : 0.1) && n <= 30)
                    update({ animation: { ...a, [k]: n } });
                }}
              />
            </label>
          ))}
        </>
      )}
    </fieldset>
  );
}
