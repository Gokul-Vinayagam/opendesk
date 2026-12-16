import { useState } from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import { deck, readDeck, saveDeck } from './model';
import DeckEditor from './DeckEditor';
import './slides.css';
import { templates, fromTemplate } from './templates';
export default function SlidesStudio() {
  const [params] = useSearchParams(),
    navigate = useNavigate(),
    [error, setError] = useState('');
  const id = params.get('id');
  const create = async (name: string) => {
    const d = deck(name);
    await saveDeck(d);
    navigate('/slides/?id=' + d.id);
  };
  if (id) return <DeckEditor key={id} id={id} />;
  return (
    <section className="content slides-home">
      <h1>Slides</h1>
      <p>Create presentations locally. Your slides, images and notes stay on this device.</p>
      <div className="slide-tools">
        <button
          className="primary-button"
          onClick={() => void create('Untitled presentation').catch((e) => setError(String(e)))}
        >
          New presentation
        </button>
        <label>
          Open OpenDesk presentation
          <input
            type="file"
            accept=".openslides"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              void (async () => {
                if (f.size > 30_000_000) throw new Error('Presentation exceeds 30 MB.');
                const d = readDeck(await f.text());
                d.id = crypto.randomUUID();
                await saveDeck(d);
                navigate('/slides/?id=' + d.id);
              })().catch((e) =>
                setError(e instanceof Error ? e.message : 'Cannot import presentation.'),
              );
            }}
          />
        </label>
      </div>
      <h2>Start from a template</h2>
      <div className="slide-tools">
        {(Object.keys(templates) as (keyof typeof templates)[]).map((name) => (
          <button
            key={name}
            onClick={() =>
              void (async () => {
                const d = fromTemplate(name);
                await saveDeck(d);
                navigate('/slides/?id=' + d.id);
              })().catch((e) => setError(String(e)))
            }
          >
            {name}
          </button>
        ))}
      </div>
      {error && <p role="alert">{error}</p>}
      <p>
        PPTX exports contain editable text, images and shapes. Imported PowerPoint/ODP conversion
        remains available in Converter; exact editable import, advanced animations and video export
        are still planned.
      </p>
      <Link to="/">All files</Link>
    </section>
  );
}
