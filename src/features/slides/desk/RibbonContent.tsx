import { useDesk } from './context';
import Ribbon from '../Ribbon';
import SlideTools from '../SlideTools';
import DeckDesign from '../DeckDesign';
import Layers from '../Layers';
import ShowSettings from '../ShowSettings';
import SlideSettings from '../SlideSettings';
import ExportControls from '../ExportControls';
import SlideSorter from '../SlideSorter';
import { Tools, Gallery } from './Bar';
import { Effects } from './Effects';
import { Home } from './Home';
export default function RibbonContent() {
  const c = useDesk();
  const { tab, s, d, change, selected, edit, say, setSelected, options, toggle, scale, zoom } = c;
  const insert = (
    <div className="deck-tool-row">
      <SlideTools {...c} />
    </div>
  );
  return (
    <Ribbon
      panels={{
        Home: (
          <>
            {tab === 'Home' && insert}
            <Home />
            <Tools tab="Home" />
          </>
        ),
        Insert: (
          <>
            {tab === 'Insert' && insert}
            <Tools tab="Insert" />
          </>
        ),
        Design: (
          <>
            <Gallery small />
            <Tools tab="Design" />
            <DeckDesign {...c} />
            <SlideSettings
              s={s}
              edit={edit}
              apply={() =>
                change((d) => ({
                  ...d,
                  slides: d.slides.map((v) => ({
                    ...v,
                    transition: s.transition,
                    duration: s.duration,
                  })),
                }))
              }
            />
          </>
        ),
        Layers: (
          <Layers notify={say} slide={s} selected={selected} select={setSelected} edit={edit} />
        ),
        Transitions: tab === 'Transitions' && <Effects />,
        Animations: tab === 'Animations' && (
          <>
            <Effects objects />
            <Tools tab="Animations" />
          </>
        ),
        Show: (
          <>
            <ShowSettings d={d} s={s} change={change} start={() => c.start(d.slides.indexOf(s))} />
            <Tools tab="Show" />
          </>
        ),
        Review: (
          <>
            <Tools tab="Review" />
            <button
              aria-pressed={options.includes('Show marks')}
              onClick={() => toggle('Show marks')}
            >
              Show marks
            </button>
          </>
        ),
        View: tab === 'View' && (
          <>
            <SlideSorter deck={d} current={s} change={change} />
            <Tools tab="View" />
            {['Gridlines', 'Ruler', 'Guides', 'Snap to grid'].map((v) => (
              <label key={v}>
                <input type="checkbox" checked={options.includes(v)} onChange={() => toggle(v)} />
                {v}
              </label>
            ))}
            <label>
              Zoom {zoom}%
              <input
                type="range"
                min="50"
                max="200"
                step="5"
                value={zoom}
                onChange={(e) => scale(+e.target.value)}
              />
            </label>
          </>
        ),
        Tools: <Tools tab="Tools" />,
        Assist: <Tools tab="Assist" />,
        Export: (
          <>
            <ExportControls {...c} setMessage={say} />
            <Tools tab="Export" />
            <p>
              PPTX retains supported transitions, visibility and timing. Native projects keep
              comments, sounds and custom shows. PDF includes searchable text. PDF and PNG use video
              posters and audio labels.
            </p>
          </>
        ),
      }}
    />
  );
}
