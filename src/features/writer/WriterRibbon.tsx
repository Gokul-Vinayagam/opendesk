import Overflow from './desk/Overflow';
import { Commands, SearchTools } from './desk/Controls';
import { useState, useEffect } from 'react';

import {
  ChevronDown,
  ChevronUp,
  Save,
  Undo2,
  Redo2,
  Printer,
  Search,
  PanelLeft,
  Ruler,
  Maximize2,
  SpellCheck,
} from 'lucide-react';
import type { Editor } from '@tiptap/core';
import type { PageSetup } from './model';
import type { useWriterExports } from './useWriterExports';
import HomeTools from './HomeTools';
import InsertTools from './InsertTools';
import ContextTools from './ContextTools';
import LayoutTools from './LayoutTools';
import FindReplace from './FindReplace';
import FileMenu from './FileMenu';
import Tool from './Tool';
import RibbonTabs from './RibbonTabs';
export default function WriterRibbon({
  editor,
  setup,
  change,
  actions,
  save,
  zoom,
  setZoom,
  setFocus,
  outline,
  toggleOutline,
  ruler,
  toggleRuler,
}: {
  editor: Editor;
  setup: PageSetup;
  change: (s: PageSetup) => void;
  actions: ReturnType<typeof useWriterExports>;
  save: () => void;
  zoom: number;
  setZoom: (n: number) => void;
  setFocus: (v: boolean) => void;
  outline: boolean;
  toggleOutline: () => void;
  ruler: boolean;
  toggleRuler: () => void;
}) {
  const [tab, setTab] = useState('Home');
  const [collapsed, setCollapsed] = useState(false);
  const [spell, setSpell] = useState(true);

  const toggleSpell = () => {
    editor.view.dom.setAttribute('spellcheck', String(!spell));
    setSpell(!spell);
  };
  const open = (name: string) => {
    setTab(name);
    setCollapsed(false);
  };
  const find = () => {
    open('Review');
    requestAnimationFrame(() => document.getElementById('writer-find')?.focus());
  };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === 'f' &&
        !document.querySelector('dialog[open]')
      ) {
        e.preventDefault();
        setFocus(false);
        find();
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });
  return (
    <div className="writer-ribbon">
      <div className="w-strip">
        <FileMenu />{' '}
        <div className="w-quick">
          <Tool icon={Save} label="Save" press={save} shortcut="Ctrl+S" />
          <Tool
            icon={Undo2}
            label="Undo"
            disabled={!editor.can().undo()}
            press={() => editor.chain().focus().undo().run()}
            shortcut="Ctrl+Z"
          />
          <Tool
            icon={Redo2}
            label="Redo"
            disabled={!editor.can().redo()}
            press={() => editor.chain().focus().redo().run()}
            shortcut="Ctrl+Y"
          />
          <Tool
            icon={Printer}
            label="Print preview"
            disabled={!!actions.busy}
            press={() => void actions.run('print')}
            shortcut="Ctrl+P"
          />
        </div>
        <div className="wd-tabwrap">
          <RibbonTabs tab={tab} open={open} />
        </div>
        <div className="w-strip-end">
          <SearchTools />
          <Tool icon={Search} label="Find and replace" shortcut="Ctrl+F" press={find} />
          <Tool
            icon={collapsed ? ChevronDown : ChevronUp}
            label={collapsed ? 'Expand ribbon' : 'Collapse ribbon'}
            press={() => setCollapsed(!collapsed)}
          />
        </div>
      </div>
      <div className="w-deck" hidden={collapsed}>
        <Overflow tab={tab}>
          <div
            key={tab}
            id="writer-tools"
            role="tabpanel"
            aria-labelledby={'writer-tab-' + tab}
            className={'writer-tools w-' + tab.toLowerCase() + '-tools'}
          >
            {tab === 'Home' && (
              <HomeTools
                editor={editor}
                find={find}
                error={actions.setError}
                spell={spell}
                toggleSpell={toggleSpell}
              />
            )}
            {tab === 'Insert' && <InsertTools editor={editor} error={actions.setError} />}
            {tab === 'Layout' && <LayoutTools setup={setup} change={change} />}
            {tab === 'Review' && (
              <>
                <FindReplace editor={editor} />
                <Tool
                  icon={SpellCheck}
                  caption
                  label="Spelling"
                  active={spell}
                  press={toggleSpell}
                />
              </>
            )}
            {tab === 'View' && (
              <>
                <Tool
                  icon={PanelLeft}
                  caption
                  label="Outline"
                  active={outline}
                  press={toggleOutline}
                />
                <span className="w-ruler-option">
                  <Tool icon={Ruler} caption label="Ruler" active={ruler} press={toggleRuler} />
                </span>
                <Tool icon={Maximize2} caption label="Focus" press={() => setFocus(true)} />
                <label>
                  Zoom
                  <select value={zoom} onChange={(v) => setZoom(Number(v.target.value))}>
                    {[...new Set([50, 75, 100, 125, 150, 175, 200, zoom])]
                      .sort((a, b) => a - b)
                      .map((n) => (
                        <option key={n} value={n}>
                          {n}%
                        </option>
                      ))}
                  </select>
                </label>
              </>
            )}
            {tab !== 'Home' && <Commands tab={tab} />}
          </div>
        </Overflow>
        <ContextTools editor={editor} />
      </div>
    </div>
  );
}
