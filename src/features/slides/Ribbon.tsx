import { useState, type ReactNode } from 'react';
import { ChevronUp, ChevronDown } from 'lucide-react';
export default function Ribbon({ panels }: { panels: Record<string, ReactNode> }) {
  const [active, setActive] = useState(0),
    [closed, setClosed] = useState(false);
  const tabs = Object.keys(panels);
  return (
    <div className="deck-ribbon">
      <div className="deck-tab-row">
        <div
          role="tablist"
          aria-label="Presentation tools"
          onKeyDown={(e) => {
            const next = (
              {
                ArrowLeft: (active + tabs.length - 1) % tabs.length,
                ArrowRight: (active + 1) % tabs.length,
                Home: 0,
                End: tabs.length - 1,
              } as Record<string, number>
            )[e.key];
            if (typeof next === 'number') {
              e.preventDefault();
              setClosed(false);
              setActive(next);
              e.currentTarget.querySelectorAll('button')[next].focus();
            }
          }}
        >
          {tabs.map((tab, i) => (
            <button
              key={tab}
              role="tab"
              id={'deck-tab-' + i}
              aria-selected={active === i}
              aria-controls={'deck-panel-' + i}
              tabIndex={active === i ? 0 : -1}
              onClick={() => {
                setActive(i);
                setClosed(false);
              }}
            >
              {tab}
            </button>
          ))}
        </div>
        <button
          aria-expanded={!closed}
          onClick={() => setClosed(!closed)}
          aria-label={closed ? 'Show ribbon' : 'Collapse ribbon'}
          title={closed ? 'Show ribbon' : 'Collapse ribbon'}
        >
          {closed ? <ChevronDown size={18} /> : <ChevronUp size={18} />}
        </button>
      </div>
      {tabs.map((tab, i) => (
        <div
          key={tab}
          hidden={closed || i !== active}
          role="tabpanel"
          id={'deck-panel-' + i}
          aria-labelledby={'deck-tab-' + i}
        >
          {panels[tab]}
        </div>
      ))}
    </div>
  );
}
