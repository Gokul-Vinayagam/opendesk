import { useState } from 'react';
import { item, slide, type Slide } from '../model';
import { templates } from '../templates';
import { useDesk } from './context';
import { plainText } from '../../writer/model';
import { arrange, titlePage } from './layout';
export function Generate() {
  const { d, s, panel, change, close, go, task, add } = useDesk();
  const [title, set] = useState(
      panel === 'Create cover' ? d.name : panel === 'Sections' ? (s.section ?? '') : '',
    ),
    [body, write] = useState('');
  const [kind, pick] = useState<keyof typeof templates>('Project proposal');
  const [numbers, toggle] = useState(true);
  const [prepared, show] = useState<Slide[]>([]),
    [warning, warn] = useState('');
  if (panel === 'Generate from file')
    return (
      <>
        <p>
          Build editable text pages from headings and paragraphs. Pictures, tables and formatting
          are not transferred.
        </p>
        <label>
          Source document
          <input
            type="file"
            accept=".txt,.docx,.html,.md"
            onChange={(v) => {
              const file = v.target.files?.[0];
              if (!file) return;
              show([]);
              warn('');
              void task(async (signal) => {
                const { importWriter } = await import('../../writer/import');
                const { presentation } = await import('../../writer/desk/slides');
                const { defaultSetup } = await import('../../writer/model');
                const { body, warnings } = await importWriter(file, signal);
                const content = body.content
                  ?.filter((n) => ['paragraph', 'heading'].includes(n.type))
                  .map((n) =>
                    plainText(n).startsWith('#')
                      ? {
                          type: 'heading',
                          content: [{ type: 'text', text: plainText(n).replace(/^#+\s*/, '') }],
                        }
                      : n,
                  );
                const p = presentation({
                  body: { ...body, content },
                  name: file.name.slice(0, 80),
                  id: 'draft',
                  setup: defaultSetup,
                  version: 1,
                });
                warn(warnings.join(' '));
                show(p.slides);
              });
            }}
          />
        </label>
        {warning && <p>{warning}</p>}
        {prepared.map((v) => (
          <p key={v.id}>
            {v.name} · {v.items[1]?.text.slice(0, 70)}
          </p>
        ))}
        <button disabled={!prepared.length} onClick={() => add(...prepared)}>
          Insert {prepared.length} slides
        </button>
      </>
    );
  const footer = panel === 'Header and footer',
    topic = panel === 'Generate from topic',
    cover = panel === 'Create cover';
  function build() {
    if (footer) {
      if (
        change((d) => ({
          ...d,
          slides: d.slides.map((s, i) => {
            const label = (text: string, y: number, id: string) => ({
              ...item(),
              id: 'od-' + id + '-' + s.id,
              text,
              width: 1170,
              height: 38,
              fontSize: 19,
              x: 55,
              y,
              color: s.items.find((v) => v.kind === 'text')?.color ?? '#475569',
              transparent: true,
              align: 'right' as const,
            });
            return {
              ...s,
              items: [
                ...s.items.filter(
                  (v) => !['od-header-' + s.id, 'od-footer-' + s.id].includes(v.id),
                ),
                ...(title ? [label(title, 12, 'header')] : []),
                ...(body || numbers
                  ? [
                      label(
                        [body, numbers ? String(i + 1) : ''].filter(Boolean).join('   ·   '),
                        672,
                        'footer',
                      ),
                    ]
                  : []),
              ],
            };
          }),
        }))
      )
        close();
    } else if (cover) {
      const page = titlePage(title, body);
      if (change((d) => ({ ...d, slides: [page, ...d.slides] }))) {
        go(page.id);
        close();
      }
    } else if (topic)
      add(
        titlePage(title, kind),
        ...templates[kind].map((t) => ({
          ...arrange(slide(), 'Title and body'),
          name: t,
          items: arrange(slide(), 'Title and body').items.map((a, i) => ({
            ...a,
            text: i ? title : t,
          })),
        })),
      );
    else
      add(
        ...body
          .trim()
          .split(/\n\s*\n/)
          .map((part) => {
            const [t, ...lines] = part.split('\n');
            const page = arrange(slide(), 'Title and body');
            page.name = t.slice(0, 80);
            page.items[0].text = t;
            page.items[1].text = lines.join('\n');
            return page;
          }),
      );
  }
  return (
    <>
      {panel !== 'Generate pages' && (
        <label>
          {footer ? 'Header' : topic ? 'Topic' : 'Cover title'}
          <input value={title} maxLength={120} onChange={(e) => set(e.target.value)} />
        </label>
      )}
      {topic ? (
        <>
          <p>Create a structured outline to fill in. No facts are generated.</p>
          <label>
            Story structure
            <select value={kind} onChange={(v) => pick(v.target.value as typeof kind)}>
              {Object.keys(templates).map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <p>{templates[kind].join(' · ')}</p>
        </>
      ) : (
        <label>
          {footer
            ? 'Footer'
            : cover
              ? 'Subtitle'
              : 'First line is the title. Leave a blank line between slides.'}
          <textarea
            rows={4}
            maxLength={footer || cover ? 110 : 30000}
            value={body}
            onChange={(e) => write(e.target.value)}
          />
        </label>
      )}
      {footer && (
        <>
          <label>
            <input type="checkbox" checked={numbers} onChange={() => toggle(!numbers)} />
            Slide numbers
          </label>
          <p>
            Replaces generated labels with editable text boxes on every slide. Reapply after
            reordering.
          </p>
        </>
      )}
      <button disabled={!footer && !(cover || topic ? title : body).trim()} onClick={build}>
        {footer
          ? 'Apply labels'
          : cover
            ? 'Insert cover'
            : topic
              ? 'Create outline'
              : 'Insert pages'}
      </button>
    </>
  );
}
