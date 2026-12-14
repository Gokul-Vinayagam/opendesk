import { useState } from 'react';
import type { Editor } from '@tiptap/core';
import type { PageSetup } from './model';
import HomeTools from './HomeTools';
import InsertTools from './InsertTools';
import ContextTools from './ContextTools';
import LayoutTools from './LayoutTools';
import FindReplace from './FindReplace';
export default function WriterRibbon({
  editor,
  setup,
  change,
  error,
  zoom,
  setZoom,
  focus,
  setFocus,
}: {
  editor: Editor;
  setup: PageSetup;
  change: (s: PageSetup) => void;
  error: (s: string) => void;
  zoom: number;
  setZoom: (n: number) => void;
  focus: boolean;
  setFocus: (v: boolean) => void;
}) {
  const [tab, setTab] = useState('Home');
  const [collapsed, setCollapsed] = useState(false);
  return (
    <div className="writer-ribbon">
      <div className="writer-tabs" role="tablist" aria-label="Writer ribbon">
        {['Home', 'Insert', 'Layout', 'Review', 'View'].map((name, index) => (
          <button
            key={name}
            role="tab"
            id={'writer-tab-' + name}
            aria-controls="writer-tools"
            aria-selected={tab === name}
            tabIndex={tab === name ? 0 : -1}
            onKeyDown={(e) => {
              if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                e.preventDefault();
                const names = ['Home', 'Insert', 'Layout', 'Review', 'View'];
                const next = names[(index + (e.key === 'ArrowRight' ? 1 : 4)) % 5];
                setTab(next);
                document.getElementById('writer-tab-' + next)?.focus();
              }
            }}
            onClick={() => {
              setTab(name);
              setCollapsed(false);
            }}
          >
            {name}
          </button>
        ))}
        <button
          role="tab"
          aria-selected={collapsed}
          aria-label={collapsed ? 'Expand ribbon' : 'Collapse ribbon'}
          onClick={() => setCollapsed(!collapsed)}
        >
          {collapsed ? 'Expand' : 'Collapse'}
        </button>
      </div>
      {!collapsed && (
        <div
          id="writer-tools"
          role="tabpanel"
          aria-labelledby={'writer-tab-' + tab}
          className="writer-tools"
        >
          {tab === 'Home' && <HomeTools editor={editor} />}{' '}
          {tab === 'Insert' && <InsertTools editor={editor} error={error} />}{' '}
          {tab === 'Layout' && <LayoutTools setup={setup} change={change} />}{' '}
          {tab === 'Review' && (
            <>
              <FindReplace editor={editor} />
              <p>
                Browser spell check is enabled where available. Notes export as DOCX footnotes and
                as endnotes in PDF/HTML. TOC entries update when you select the contents block and
                choose Table of contents again.
              </p>
            </>
          )}{' '}
          {tab === 'View' && (
            <>
              <label>
                Zoom
                <select value={zoom} onChange={(e) => setZoom(Number(e.target.value))}>
                  {[50, 75, 100, 125, 150].map((n) => (
                    <option key={n} value={n}>
                      {n}%
                    </option>
                  ))}
                </select>
              </label>
              <button aria-pressed={focus} onClick={() => setFocus(!focus)}>
                Focus mode
              </button>
              <p>Paper width fits smaller screens. Print preview shows final page boundaries.</p>
            </>
          )}
        </div>
      )}
      <ContextTools editor={editor} />
    </div>
  );
}
