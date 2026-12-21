import { viewCommands } from './viewCommands';
import { ChevronsLeft, ChevronsRight, ChevronLeft, ChevronRight } from 'lucide-react';
import type { Studio } from '../useStudio';
export function Stepper({ s }: { s: Studio }) {
  const { pages, selected, selectPage } = s.reader;
  const last = pages.length - 1;
  return (
    <div className="desk-steps">
      <button
        title="First page"
        aria-label="First page"
        onClick={() => selectPage(0)}
        disabled={!selected}
      >
        <ChevronsLeft />
      </button>
      <button
        title="Previous page"
        aria-label="Previous page"
        onClick={() => selectPage(selected - 1)}
        disabled={!selected}
      >
        <ChevronLeft />
      </button>
      <input
        aria-label="Jump to page"
        key={selected}
        defaultValue={selected + 1}
        inputMode="numeric"
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
        }}
        onBlur={(e) => {
          const n = Number(e.target.value);
          if (Number.isInteger(n) && n > 0 && n <= pages.length) selectPage(n - 1);
          else e.target.value = String(selected + 1);
        }}
      />
      <button
        title="Next page"
        aria-label="Next page"
        onClick={() => selectPage(selected + 1)}
        disabled={selected >= last}
      >
        <ChevronRight />
      </button>
      <button
        title="Last page"
        aria-label="Last page"
        onClick={() => selectPage(last)}
        disabled={selected >= last}
      >
        <ChevronsRight />
      </button>
    </div>
  );
}
export function ViewKeys({ s }: { s: Studio }) {
  return (
    <div className="desk-views">
      {viewCommands(s).map(([label, Icon, click, active]) => (
        <button
          title={label}
          key={label}
          aria-label={label + ' view control'}
          aria-pressed={active}
          onClick={click}
        >
          <Icon />
        </button>
      ))}
    </div>
  );
}
