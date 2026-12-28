import type { Slide } from './model';
export default function Transcripts({ current }: { current: Slide }) {
  return (
    <section aria-label="Media transcripts">
      {!current.items.some((o) => o.transcript || o.captions?.length) && (
        <p>No transcript or captions have been added to this slide.</p>
      )}
      {current.items
        .filter((o) => o.transcript || o.captions?.length)
        .map((o) => (
          <div key={o.id}>
            <h3>{o.text}</h3>
            <p style={{ whiteSpace: 'pre-wrap' }}>
              {o.transcript || o.captions?.map((c) => c.text).join('\n')}
            </p>
          </div>
        ))}
    </section>
  );
}
