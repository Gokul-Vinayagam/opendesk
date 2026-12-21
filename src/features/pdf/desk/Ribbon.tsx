import { FileTools } from './FileTools';
import { tabs } from './tabs';
import { Link } from 'react-router-dom';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { useState } from 'react';
import { icons } from './catalog';
import { tools } from '../toolIcons';
import { viewCommands } from './viewCommands';
import type { Studio } from '../useStudio';
import type { MarkKind } from '../studioTypes';
const aliases: Record<string, string> = {
  'Edit content': 'Edit',
  'Add signature': 'Sign',
  'Add initials': 'Sign',
  'Replace text': 'Edit',
  'Find and replace': 'Edit',
  'Fill form': 'Forms',
  'Detect fields': 'Forms',
  'Check fields': 'Forms',
  'Highlight fields': 'Forms',
  'Mark for redaction': 'Redact',
  'Wipe off': 'Redact',
  Encrypt: 'Security',
  Shapes: 'Markup',
  'Insert picture': 'Markup',
  'Note mode': 'Manage comments',
  'Read mode': 'View',
  'Signature field': 'Create field',
};
const marks: Record<string, MarkKind> = {
  'Add text': 'text',
  'Insert text': 'text',
  'Text box': 'text',
  'Highlight area': 'highlight',
  Underline: 'underline',
  Strikethrough: 'strike',
  Note: 'note',
  Stamp: 'stamp',
  'Date and time': 'text',
};
export default function Ribbon({ s, home }: { s: Studio; home: string[] }) {
  const { reader: r } = s;
  const [fold, collapse] = useState(false);
  const { tab, setTab } = r;
  const names = Object.keys(tabs);
  function switchTo(name: string) {
    setTab(name);
    s.show('');
    s.report('');
    collapse(false);
  }
  function press(name: string) {
    s.report('');
    r.setPan(false);
    const panel = aliases[name] ?? name;
    if (marks[name]) {
      s.add(
        marks[name],
        r.page,
        name === 'Date and time'
          ? { text: new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC' }
          : {},
      );
      return;
    }
    if (name === 'Hide comments') {
      r.hideMarks(!r.hide);
      return;
    }
    if (panel === 'Forms') {
      s.inspect();
      if (name === 'Highlight fields') r.highlightFields(!r.highlight);
    }
    if (panel === 'Create field') r.setFieldType(name === 'Signature field' ? 'Signature' : 'Text');
    s.show(s.panel === panel && name === panel ? '' : panel);
  }
  function command(name: string) {
    const Icon = icons[name] ?? tools[name];
    const label = name === 'Hide comments' && r.hide ? 'Show comments' : name;
    const link = ['OCR PDF', 'Recognize scans'].includes(name)
      ? '/ocr/?source=' + encodeURIComponent(s.fileId)
      : name === 'Converter'
        ? '/convert/?source=' + encodeURIComponent(s.fileId)
        : undefined;
    if (link)
      return (
        <Link to={link} key={name} title={name}>
          <Icon size={18} />
          {name}
        </Link>
      );
    return (
      <button key={name} title={name} aria-expanded={s.panel === name} onClick={() => press(name)}>
        <Icon size={18} />
        {label}
      </button>
    );
  }
  const groups = s.locked || s.sanitizing || tab === 'Home' ? [home] : tabs[tab];
  return (
    <>
      <div className="desk-tabs">
        <FileTools s={s} />
        <div role="tablist" aria-label="PDF tools">
          {names.map((name, i) => (
            <button
              key={name}
              id={'pdf-tab-' + i}
              role="tab"
              aria-selected={tab === name}
              tabIndex={name === tab ? 0 : -1}
              aria-controls="desk-commands"
              disabled={(s.locked || s.sanitizing) && name !== 'Home'}
              onClick={() => switchTo(name)}
              onKeyDown={(e) => {
                if (s.locked || s.sanitizing) return;
                const next = (
                  {
                    Home: 0,
                    End: names.length - 1,
                    ArrowLeft: (i + names.length - 1) % names.length,
                    ArrowRight: (i + 1) % names.length,
                  } as Record<string, number>
                )[e.key];
                if (next !== undefined) {
                  e.preventDefault();
                  switchTo(names[next]);
                  document.getElementById('pdf-tab-' + next)?.focus();
                }
              }}
            >
              {name}
            </button>
          ))}
        </div>
        <button
          aria-label={fold ? 'Expand PDF ribbon' : 'Collapse PDF ribbon'}
          title="Toggle ribbon"
          onClick={() => collapse(!fold)}
        >
          {fold ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
        </button>
      </div>
      <div
        role="tabpanel"
        id="desk-commands"
        hidden={fold}
        className="desk-commands"
        aria-labelledby={'pdf-tab-' + names.indexOf(tab)}
      >
        {!s.sanitizing && (
          <div className="desk-pointer">
            {viewCommands(s)
              .slice(0, 2)
              .map(([label, Icon, click, active]) => (
                <button key={label} onClick={click} aria-pressed={active} title={label}>
                  <Icon size={16} />
                  {label}
                </button>
              ))}
          </div>
        )}
        {groups.map((group, i) => (
          <div key={i}>
            {group
              .filter(
                (n) =>
                  (n !== 'Screen recorder' ||
                    (typeof navigator.mediaDevices?.getDisplayMedia === 'function' &&
                      typeof MediaRecorder !== 'undefined')) &&
                  (n !== 'Translate' || 'Translator' in window),
              )
              .map(command)}
          </div>
        ))}
        {tab === 'Home' && !s.locked && !s.sanitizing && (
          <div>
            {['OCR PDF', 'Extract text', 'Snip and pin', 'Compare', 'Print', 'Converter'].map(
              command,
            )}
          </div>
        )}
      </div>
    </>
  );
}
