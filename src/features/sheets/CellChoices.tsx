import { editable } from './desk/properties';
import { choiceInput, listChoices } from './cellRules';
import { setCells } from './operations';
import type { useSheetEditor } from './useSheetEditor';
export default function CellChoices({ editor: e }: { editor: ReturnType<typeof useSheetEditor> }) {
  const ref = e.selection.split(':')[0];
  const list = listChoices(e.sheet!, ref);
  if (!list?.length) return null;
  return (
    <label className="cell-choices">
      List
      <select
        aria-label={'Choose value for ' + ref}
        disabled={!editable(e.sheet!, ref) || e.busy}
        value=""
        onChange={(event) => {
          const value = event.target.value;
          e.act(() => {
            e.write((s) => setCells(s, { [ref]: choiceInput(value) }));
            e.select(e.selection);
          });
        }}
      >
        <option value="" disabled>
          Choose…
        </option>
        {list.map((value, i) => (
          <option key={i} value={value}>
            {value}
          </option>
        ))}
      </select>
    </label>
  );
}
