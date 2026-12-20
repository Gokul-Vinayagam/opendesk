const tabs = ['Home', 'Insert', 'Layout', 'Review', 'View'];
export default function RibbonTabs({ tab, open }: { tab: string; open: (tab: string) => void }) {
  return (
    <div className="writer-tabs" role="tablist" aria-label="Writer ribbon">
      {tabs.map((name, i) => (
        <button
          key={name}
          role="tab"
          aria-selected={tab === name}
          id={'writer-tab-' + name}
          aria-controls="writer-tools"
          tabIndex={tab === name ? 0 : -1}
          onClick={() => open(name)}
          onKeyDown={(e) => {
            if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) return;
            e.preventDefault();
            const next =
              tabs[
                e.key === 'Home'
                  ? 0
                  : e.key === 'End'
                    ? tabs.length - 1
                    : (i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length
              ];
            open(next);
            document.getElementById('writer-tab-' + next)?.focus();
          }}
        >
          {name}
        </button>
      ))}
    </div>
  );
}
