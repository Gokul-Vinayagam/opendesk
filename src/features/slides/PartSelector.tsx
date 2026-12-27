import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { Source, Changes } from './preserve';
export default function PartSelector({
  source,
  slide,
  select,
  unit,
  changes,
  busy,
  dirty,
  fullEditor,
  excel,
}: {
  source: Source;
  slide: number;
  select: (i: number) => void;
  unit: string;
  changes: Changes;
  busy: boolean;
  dirty: boolean;
  fullEditor?: () => void;
  excel: boolean;
}) {
  return (
    <nav aria-label={unit + ' navigation'}>
      <button
        title={'Previous ' + unit}
        aria-label={'Previous ' + unit}
        disabled={!slide}
        onClick={() => select(slide - 1)}
      >
        <ChevronLeft size={18} />
      </button>
      <select
        aria-label={'Choose ' + unit}
        value={slide}
        onChange={(e) => select(Number(e.target.value))}
      >
        {source.paths.map((path, i) => (
          <option key={path} value={i}>
            {source.labels?.[i] ?? 'Slide ' + (i + 1) + ' of ' + source.paths.length}
            {changes.has(i) ? ' •' : ''}
          </option>
        ))}
      </select>
      <button
        title={'Next ' + unit}
        aria-label={'Next ' + unit}
        disabled={slide + 1 === source.paths.length}
        onClick={() => select(slide + 1)}
      >
        <ChevronRight size={18} />
      </button>
      {fullEditor && (
        <button className="secondary-button" disabled={busy || dirty} onClick={fullEditor}>
          Open original in {excel ? 'Sheets' : 'Writer'}
        </button>
      )}
      <span>
        {changes.size} {unit}
        {changes.size === 1 ? '' : 's'} edited
      </span>
    </nav>
  );
}
