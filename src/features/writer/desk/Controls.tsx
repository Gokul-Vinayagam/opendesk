import { Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTools, type Mode } from './context';
import { available, commands } from './commands';
import { paragraph, dimensions } from '../model';
import { useNavigate } from 'react-router-dom';
import { exportHtml } from '../exportHtml';
import { htmlExport } from '../export';
function useCommand() {
  const s = useTools();
  const { e, open, close, doc, actions, state, zoom } = s;
  const navigate = useNavigate();
  function command(name: string) {
    close();
    if (isView(name)) {
      s.toggle(name);
      return;
    }
    switch (name) {
      case 'Page layout':
        if (s.modes.includes('Web layout')) s.toggle('Web layout');
        zoom(100);
        return;
      case 'Full screen':
        void (
          document.fullscreenElement
            ? document.exitFullscreen()
            : document.documentElement.requestFullscreen()
        ).catch(() => actions.setError('Full screen unavailable.'));
        return;
      case 'Page width': {
        const wrap = document.querySelector('.writer-paper-wrap');
        if (wrap)
          zoom(
            Math.max(
              50,
              Math.min(
                200,
                Math.floor(
                  (((wrap.clientWidth - 40) * 25.4) / 96 / dimensions(doc.setup)[0]) * 100,
                ),
              ),
            ),
          );
        return;
      }
      case 'New window': {
        const url = URL.createObjectURL(htmlExport(doc, exportHtml(e)));
        window.open(url, '_blank', 'noopener,noreferrer');
        window.setTimeout(() => URL.revokeObjectURL(url), 90000);
        return;
      }
      case 'Single page':
      case 'Multiple pages':
        void actions.run('print', name === 'Multiple pages');
        return;
      case 'Task pane':
        open('Find a tool');
        return;
      case 'Image to text':
        navigate('/ocr/');
        return;
      case 'Resources':
        navigate('/writer/');
        return;
      case 'Export PDF':
        void actions.run('pdf');
        return;
      case 'Autosave':
        state.toggleAuto();
        return;
      case 'Blank page':
        e.chain()
          .focus()
          .insertContent([{ type: 'pageBreak' }, paragraph(), { type: 'pageBreak' }])
          .run();
        return;
      case 'Insert break':
        e.chain().focus().insertContent({ type: 'sectionBreak' }).run();
        return;
      case 'Auto format': {
        const tr = e.state.tr;
        e.state.doc.forEach((node, offset) => {
          if (node.type.name !== 'paragraph') return;
          const m = /^(#{1,6})\s+/.exec(node.textContent);
          if (m) {
            const pos = tr.mapping.map(offset);
            tr.delete(pos + 1, pos + 1 + m[0].length);
            tr.setNodeMarkup(pos, e.schema.nodes.heading, { level: m[1].length });
          }
        });
        if (tr.docChanged) e.view.dispatch(tr);
        else open(name);
        return;
      }
      default:
        open(name);
    }
  }
  return command;
}
const modes = [
  'Read mode',
  'Web layout',
  'Gridlines',
  'Table gridlines',
  'Show markers',
  'Eye protection',
  'Split window',
  'Hide markup',
];
const isView = (name: string): name is Mode => modes.includes(name);
export function Commands({ tab }: { tab: string }) {
  const s = useTools(),
    command = useCommand();
  return (
    <div className="wd-commands">
      {Object.entries(commands[tab])
        .filter(([name]) => available(name))
        .map(([name, Icon]) => {
          const on = isView(name)
            ? s.modes.includes(name)
            : name === 'Autosave'
              ? s.state.auto
              : name === 'Track changes'
                ? !!s.baseline
                : undefined;
          return (
            <button
              key={name}
              title={name}
              aria-pressed={on}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => command(name)}
            >
              <Icon size={19} />
              {name}
            </button>
          );
        })}
    </div>
  );
}
export function Finder() {
  const command = useCommand();
  const [query, set] = useState('');
  const rows = Object.entries(commands)
    .flatMap(([tab, list]) => Object.entries(list).map(([name, Icon]) => ({ tab, name, Icon })))
    .filter(
      ({ name, tab }) =>
        available(name) && (name + ' ' + tab).toLowerCase().includes(query.trim().toLowerCase()),
    )
    .filter((r, i, all) => all.findIndex((a) => a.name === r.name) === i);
  return (
    <>
      <input
        type="search"
        autoFocus
        aria-label="Search Writer tools"
        placeholder="Search by tool or tab"
        value={query}
        onChange={(v) => set(v.target.value)}
        onKeyDown={(v) => {
          if (v.key === 'Enter' && rows[0]) command(rows[0].name);
        }}
      />
      <div className="wd-results">
        {rows.map(({ name, tab, Icon }) => (
          <button
            key={name}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => command(name)}
          >
            <Icon size={17} />
            {name}
            <small>{tab}</small>
          </button>
        ))}
        {!rows.length && <p>No matching tools.</p>}
      </div>
    </>
  );
}
export function SearchTools() {
  const { open, reading } = useTools();
  useEffect(() => {
    const key = (v: KeyboardEvent) => {
      if (!reading && v.altKey && v.code === 'Slash' && !document.querySelector('dialog[open]')) {
        v.preventDefault();
        open('Find a tool');
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });
  return (
    <button
      className="w-command wd-search"
      aria-label="Find a tool"
      title="Find a tool (Alt + /)"
      onClick={() => open('Find a tool')}
    >
      <Search size={17} />
    </button>
  );
}
