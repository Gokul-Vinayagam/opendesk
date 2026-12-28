import Stage from './Stage';
import { useMemo, useState } from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import { deck, saveDeck } from './model';
import ImportPanel from './ImportPanel';
import DeckEditor from './DeckEditor';
import './slides.css';
import './workspace.css';
import { templates, fromTemplate } from './templates';
export default function SlidesStudio() {
  const [params] = useSearchParams(),
    navigate = useNavigate(),
    [error, setError] = useState('');
  const gallery = useMemo(
    () =>
      (Object.keys(templates) as (keyof typeof templates)[]).map((name) => ({
        name,
        first: fromTemplate(name).slides[0],
      })),
    [],
  );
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
        <ImportPanel key={params.get('source')} source={params.get('source')} />
      </div>
      <h2>Start from a template</h2>
      <div className="deck-gallery">
        {gallery.map(({ name, first }) => (
          <button
            key={name}
            aria-label={name}
            onClick={() =>
              void (async () => {
                const d = fromTemplate(name);
                await saveDeck(d);
                navigate('/slides/?id=' + d.id);
              })().catch((e) => setError(String(e)))
            }
          >
            <span aria-hidden="true">
              <Stage readonly miniature slide={first} />
            </span>
            <strong>{name}</strong>
            <small>{templates[name].length} slides</small>
          </button>
        ))}
      </div>
      {error && <p role="alert">{error}</p>}
      <p>
        PPTX exports contain editable text, images and shapes. Basic PPTX and ODP import creates
        editable copies with a compatibility review. Save a native project to keep animation timing,
        transitions and synchronized captions. Export silent slideshows as GIF or MP4 on supported
        browsers.
      </p>
      <Link to="/">All files</Link>
    </section>
  );
}
