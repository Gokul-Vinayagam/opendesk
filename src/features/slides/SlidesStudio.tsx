import { lazy } from 'react';
import { editors, onIntent } from '../../app/intent';
import { StudioTitle } from '../../components/Suite';
import { Plus } from 'lucide-react';
import Stage from './Stage';
import { useMemo, useState } from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import { deck, saveDeck } from './model';
import ImportPanel from './ImportPanel';

import './slides.css';
import './workspace.css';
import { templates, fromTemplate } from './templates';
const DeckEditor = lazy(editors.slides);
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
    <section className="content suite-page slides-home">
      <div className="suite-head">
        <StudioTitle app="slides">Start a deck or import a presentation to edit.</StudioTitle>{' '}
        <div className="slide-tools">
          <button
            className="primary-button"
            {...onIntent(editors.slides)}
            onClick={() => void create('Untitled presentation').catch((e) => setError(String(e)))}
          >
            <Plus size={18} /> New presentation
          </button>
          <ImportPanel key={params.get('source')} source={params.get('source')} />
        </div>
      </div>
      <h2>Start from a template</h2>
      <div className="deck-gallery" {...onIntent(editors.slides)}>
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
      <details>
        <summary>Format compatibility</summary>
        <p>
          PPTX exports contain editable text, images and shapes. Basic PPTX and ODP import creates
          editable copies with a compatibility review. Save a native project to keep animation
          timing, transitions and synchronized captions. Export silent slideshows as GIF or MP4 on
          supported browsers.
        </p>
      </details>
      <Link to="/">All files</Link>
    </section>
  );
}
