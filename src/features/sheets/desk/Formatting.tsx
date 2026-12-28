import Numbers from './Numbers';
import {
  Bold,
  Italic,
  Underline,
  Strikethrough,
  WrapText,
  Grid2x2,
  Merge,
  Split,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignVerticalJustifyStart,
  AlignVerticalJustifyCenter,
  AlignVerticalJustifyEnd,
  IndentDecrease,
  IndentIncrease,
  RemoveFormatting,
  CaseUpper,
  CaseLower,
  PaintBucket,
  Baseline,
} from 'lucide-react';
import { useStudio } from './studio';
import { Tool } from './Button';
import { fonts } from './properties';
import { addresses } from '../model';
import { changeCells } from '../operations';
export default function Formatting() {
  const { e, s, r, c, change } = useStudio(),
    a = c.style ?? {},
    apply = e.style;
  return (
    <>
      <fieldset className="sh-group" disabled={s.protected}>
        <div className="sh-stack">
          <div>
            <select
              aria-label="Font family"
              value={a.font ?? 'Calibri'}
              onChange={(v) => apply({ font: v.target.value })}
            >
              {fonts.map((f) => (
                <option key={f}>{f}</option>
              ))}
            </select>
            <select
              aria-label="Size"
              value={a.size ?? 11}
              onChange={(v) => apply({ size: +v.target.value })}
            >
              {[
                ...new Set([
                  8,
                  9,
                  10,
                  11,
                  12,
                  14,
                  16,
                  18,
                  20,
                  24,
                  28,
                  32,
                  36,
                  48,
                  60,
                  72,
                  a.size ?? 11,
                ]),
              ]
                .sort((a, b) => a - b)
                .map((n) => (
                  <option key={n}>{n}</option>
                ))}
            </select>
            <Tool
              name="Increase font size"
              compact
              icon={CaseUpper}
              action={() => apply({ size: Math.min(72, (a.size ?? 11) + 1) })}
            />
            <Tool
              name="Decrease font size"
              compact
              icon={CaseLower}
              action={() => apply({ size: Math.max(8, (a.size ?? 11) - 1) })}
            />
          </div>
          <div>
            {(
              [
                ['bold', Bold],
                ['italic', Italic],
                ['underline', Underline],
                ['strike', Strikethrough],
                ['border', Grid2x2],
              ] as const
            ).map(([k, icon]) => (
              <Tool
                compact
                key={k}
                name={k === 'strike' ? 'Strikethrough' : k[0].toUpperCase() + k.slice(1)}
                icon={icon}
                pressed={!!a[k]}
                action={() => apply({ [k]: !a[k] })}
              />
            ))}
            {(['background', 'color'] as const).map((k) => (
              <label
                className="sh-color"
                key={k}
                title={k === 'color' ? 'Text color' : 'Fill color'}
              >
                {k === 'color' ? <Baseline size={16} /> : <PaintBucket size={16} />}
                <input
                  aria-label={k === 'color' ? 'Text color' : 'Fill color'}
                  type="color"
                  value={a[k] ?? (k === 'color' ? '#243d35' : '#fff2b8')}
                  onChange={(v) => apply({ [k]: v.target.value })}
                />
              </label>
            ))}
            <Tool
              compact
              name="Clear formatting"
              icon={RemoveFormatting}
              action={() =>
                change((sheet) =>
                  changeCells(sheet, addresses(r), (cell) => ({ ...cell, style: undefined })),
                )
              }
            />
          </div>
        </div>
      </fieldset>
      <fieldset className="sh-group" disabled={s.protected}>
        <div className="sh-stack">
          <div>
            {(['top', 'center', 'bottom'] as const).map((v, i) => (
              <Tool
                compact
                key={v}
                icon={
                  [AlignVerticalJustifyStart, AlignVerticalJustifyCenter, AlignVerticalJustifyEnd][
                    i
                  ]
                }
                name={'Vertical ' + v}
                pressed={(a.vertical ?? 'center') === v}
                action={() => apply({ vertical: v })}
              />
            ))}
            <Tool
              compact
              name="Decrease indent"
              icon={IndentDecrease}
              action={() => apply({ indent: Math.max(0, (a.indent ?? 0) - 1) })}
            />
            <Tool
              compact
              name="Increase indent"
              icon={IndentIncrease}
              action={() => apply({ indent: Math.min(15, (a.indent ?? 0) + 1) })}
            />
          </div>
          <div>
            {(['left', 'center', 'right'] as const).map((v, i) => (
              <Tool
                compact
                key={v}
                icon={[AlignLeft, AlignCenter, AlignRight][i]}
                name={'Align ' + v}
                pressed={a.align === v}
                action={() => apply({ align: v })}
              />
            ))}
            <select
              aria-label="Text orientation"
              value={a.rotation ?? 0}
              onChange={(v) => apply({ rotation: +v.target.value })}
            >
              {[0, 30, 45, 90, -30, -45, -90].map((n) => (
                <option key={n} value={n}>
                  {n}°
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="sh-stack">
          <button aria-pressed={!!a.wrap} onClick={() => apply({ wrap: !a.wrap })}>
            <WrapText size={16} />
            Wrap text
          </button>
          <div>
            <button aria-label="Merge selection" onClick={e.merge}>
              <Merge size={16} />
              Merge
            </button>
            <Tool compact name="Unmerge" icon={Split} action={e.unmerge} />
          </div>
        </div>
      </fieldset>
      <Numbers />{' '}
    </>
  );
}
