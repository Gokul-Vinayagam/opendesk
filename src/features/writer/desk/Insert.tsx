import { useState, useEffect } from 'react';
import { useTools, insertText, selected } from './context';
import { getSetting, putSetting } from '../../../lib/storage';
import { importWriter } from '../import';
import { paragraph } from '../model';
const templates: Record<string, string[]> = {
  'Project brief': ['Objective', 'Audience', 'Deliverables', 'Timeline', 'Measures of success'],
  'Research paper': ['Abstract', 'Introduction', 'Methods', 'Results', 'Discussion', 'References'],
  'Business report': ['Executive summary', 'Findings', 'Risks', 'Recommendations', 'Next steps'],
  'Meeting agenda': ['Attendees', 'Topics', 'Decisions', 'Action items'],
};
export function Structure() {
  const { e, doc, panel, close } = useTools();
  const [title, set] = useState(panel === 'Cover page' ? doc.name : '');
  const [subtitle, change] = useState('');
  const [template, pick] = useState('Project brief');
  const [color, paint] = useState('#215ba8');
  const cover = panel === 'Cover page',
    envelope = panel === 'Envelopes';
  return (
    <>
      {panel === 'Create outline' ? (
        <>
          <select
            aria-label="Outline style"
            value={template}
            onChange={(v) => pick(v.target.value)}
          >
            {Object.keys(templates).map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
          <p>{templates[template].join(' · ')}</p>
        </>
      ) : (
        <>
          <label>
            {envelope ? 'Sender' : 'Title'}
            <input maxLength={160} value={title} onChange={(v) => set(v.target.value)} />
          </label>
          <label>
            {envelope ? 'Recipient address' : 'Subtitle and author'}
            <textarea value={subtitle} onChange={(v) => change(v.target.value)} />
          </label>
          {envelope ? (
            <p>Use Envelope DL in Layout for a dedicated envelope document.</p>
          ) : (
            <label>
              Title color
              <input type="color" value={color} onChange={(v) => paint(v.target.value)} />
            </label>
          )}
        </>
      )}
      <button
        disabled={panel !== 'Create outline' && !(envelope ? subtitle : title).trim()}
        onClick={() => {
          const heading = (text: string) => ({
            type: 'heading',
            attrs: { level: 1, textAlign: cover ? 'center' : 'left' },
            content: [{ type: 'text', marks: [{ type: 'textStyle', attrs: { color } }], text }],
          });
          if (cover)
            e.commands.insertContentAt(0, [
              paragraph(),
              paragraph(),
              heading(title),
              ...subtitle
                .split('\n')
                .map((t) => ({ ...paragraph(t), attrs: { textAlign: 'center' } })),
              { type: 'pageBreak' },
            ]);
          else if (envelope)
            e.commands.insertContent([
              paragraph(title),
              paragraph(),
              paragraph(),
              ...subtitle.split('\n').map((t) => ({ ...paragraph(t), attrs: { indent: 5 } })),
            ]);
          else
            e.commands.insertContent(templates[template].flatMap((t) => [heading(t), paragraph()]));
          close();
        }}
      >
        Insert {panel.toLowerCase()}
      </button>
    </>
  );
}
export function Parts() {
  const { e, work, close } = useTools();
  const [items, set] = useState<string[]>([]),
    [text, write] = useState(selected(e));
  useEffect(() => {
    void getSetting('writer-parts')
      .then((r) => set(JSON.parse(r ?? '[]')))
      .catch(() => set([]));
  }, []);
  const save = (next: string[]) =>
    void work(async () => {
      await putSetting('writer-parts', JSON.stringify(next));
      set(next);
    });
  return (
    <>
      <label>
        Reusable text
        <textarea maxLength={8000} value={text} onChange={(v) => write(v.target.value)} />
      </label>
      <button
        disabled={!text.trim() || items.length >= 80}
        onClick={() => save([...new Set([text, ...items])])}
      >
        Save quick part
      </button>
      {items.map((t, i) => (
        <div className="wd-row" key={i}>
          <button
            onClick={() => {
              insertText(e, t);
              close();
            }}
          >
            {t.slice(0, 80)}
          </button>
          <button onClick={() => save(items.filter((_, j) => i !== j))}>Remove</button>
        </div>
      ))}
    </>
  );
}
export function Document() {
  const { e, work, close, say } = useTools();
  const [body, set] = useState<Awaited<ReturnType<typeof importWriter>>>();
  return (
    <>
      <label>
        Insert document
        <input
          type="file"
          accept=".txt,.md,.docx,.odt,.rtf,.htm,.html"
          onChange={(v) => {
            const f = v.target.files?.[0];
            set(undefined);
            if (f)
              void work(async () => {
                const b = await importWriter(f, new AbortController().signal);
                set(b);
                say(b.warnings.join(' '));
              });
          }}
        />
      </label>
      <p>Inserts supported content into the current layout. Review imported formatting.</p>
      <button
        disabled={!body}
        onClick={() => {
          if (body) e.commands.insertContent(body.body.content ?? []);
          close();
        }}
      >
        Insert document content
      </button>
    </>
  );
}
