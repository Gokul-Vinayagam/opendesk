import { useEffect, useState } from 'react';
import {
  Command,
  ChevronLeft,
  ChevronRight,
  MessageSquare,
  Play,
  LayoutGrid,
  StickyNote,
  Maximize2,
} from 'lucide-react';
import { useDesk } from './context';
import { commands, group } from './commands';
import { themes, applyTheme } from '../templates';
import { slide } from '../model';
import { showOrder } from '../show';
export function Tools({ tab }: { tab: string }) {
  const { run, d, s } = useDesk();
  return (
    <div className="sd-tools">
      {group(tab).map(([key, Icon]) => (
        <button
          key={key}
          title={key}
          disabled={
            key === 'From current'
              ? s.hidden
              : ['From beginning', 'Speaker view', 'Narrated show', 'Rehearse timings'].includes(
                  key,
                ) && !showOrder(d).length
          }
          onClick={() => run(key)}
        >
          <Icon size={20} />
          <span>{key}</span>
        </button>
      ))}
    </div>
  );
}
export function Palette() {
  const { run, choose, close } = useDesk();
  const [q, set] = useState('');
  const entries = Object.keys(commands)
    .flatMap((tab) => group(tab).map(([key, Icon]) => ({ tab, key, Icon })))
    .filter(({ key }, i, arr) => arr.findIndex((a) => a.key === key) === i);
  return (
    <>
      <label>
        Search tools
        <input
          autoFocus
          value={q}
          onChange={(e) => set(e.target.value)}
          placeholder="Try handouts or layout"
        />
      </label>
      <div className="sd-choices">
        {['Insert', 'Design', 'Layers', 'Transitions', 'Animations', 'Export']
          .filter((t) => t.toLowerCase().includes(q.toLowerCase()))
          .map((t) => (
            <button
              key={t}
              onClick={() => {
                choose(t);
                close();
              }}
            >
              {t} tab
            </button>
          ))}
        {entries
          .filter((e) => (e.key + ' ' + e.tab).toLowerCase().includes(q.toLowerCase()))
          .map(({ key, Icon }) => (
            <button key={key} onClick={() => run(key)}>
              <Icon size={16} />
              {key}
            </button>
          ))}
      </div>
    </>
  );
}
export function Gallery({ small = false }: { small?: boolean }) {
  const { change, s, close } = useDesk();
  const [only, set] = useState(false);
  return (
    <>
      {!small && (
        <label>
          <input type="checkbox" checked={only} onChange={(v) => set(v.target.checked)} /> Style
          current slide only
        </label>
      )}
      <div className="sd-gallery">
        {Object.entries(themes)
          .slice(0, small ? 4 : undefined)
          .map(([name, [bg, ink, accent]]) => (
            <button
              title={name}
              aria-label={'Apply ' + name}
              key={name}
              style={{ background: bg, color: ink, borderBottom: '5px solid ' + accent }}
              onClick={() => {
                change((d) => {
                  const n = applyTheme(d, name as keyof typeof themes);
                  return only
                    ? { ...d, slides: d.slides.map((v, i) => (v.id === s.id ? n.slides[i] : v)) }
                    : n;
                });
                close();
              }}
            >
              <b>Aa</b>
              {name}
            </button>
          ))}
      </div>
    </>
  );
}
export function Quick() {
  const { run, add, busy } = useDesk();
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (document.querySelector('dialog[open]') || busy) return;
      if (e.altKey && e.key === '/') {
        e.preventDefault();
        run('Find a tool');
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'm') {
        e.preventDefault();
        add(slide());
      }
      if (e.key === 'F5' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        run(e.shiftKey ? 'From current' : 'From beginning');
      }
    };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  });
  return (
    <button
      aria-label="Find a tool"
      title="Find a tool (Alt + /)"
      onClick={() => run('Find a tool')}
    >
      <Command size={18} />
    </button>
  );
}
export function Status() {
  const { s, d, go, run, scale, zoom, choose } = useDesk();
  const i = d.slides.indexOf(s);
  return (
    <footer className="sd-status">
      <button
        title="Previous slide"
        aria-label="Previous slide"
        disabled={!i}
        onClick={() => go(d.slides[i - 1].id)}
      >
        <ChevronLeft size={16} />
      </button>
      <button title="Go to slide" onClick={() => run('Sections')}>
        Slide {i + 1} of {d.slides.length}
      </button>
      <button
        title="Next slide"
        aria-label="Next slide"
        disabled={i === d.slides.length - 1}
        onClick={() => go(d.slides[i + 1].id)}
      >
        <ChevronRight size={16} />
      </button>
      <span>{s.section}</span>
      <button onClick={() => run('Theme gallery')}>Themes</button>
      <button onClick={() => run('Notes page')}>
        <StickyNote size={16} /> Notes
      </button>
      <button aria-label="Open slide comments" onClick={() => run('Comments')}>
        <MessageSquare size={16} />
        {s.comments?.length ?? 0}
      </button>
      <button aria-label="Show settings" title="Show settings" onClick={() => choose('Show')}>
        <LayoutGrid size={16} />
      </button>
      <button
        aria-label="Play this slide"
        title="Play this slide"
        disabled={s.hidden}
        onClick={() => run('From current')}
      >
        <Play size={16} />
      </button>
      <button onClick={() => scale(100)} title="Reset zoom">
        {zoom}%
      </button>
      <input
        type="range"
        aria-label="Slide zoom"
        min="50"
        max="200"
        step="5"
        value={zoom}
        onChange={(e) => scale(+e.target.value)}
      />
      <button aria-label="Fit slide" title="Fit slide" onClick={() => scale(100)}>
        <Maximize2 size={16} />
      </button>
    </footer>
  );
}
