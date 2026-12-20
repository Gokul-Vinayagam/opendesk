import { plainText, type WriterNode } from './model';
export default function TemplatePreview({
  body,
  category,
}: {
  body: WriterNode;
  category: string;
}) {
  return (
    <span className="w-proof-sheet" aria-hidden data-category={category}>
      <span>
        {body.content?.slice(0, 10).map((n, i) => {
          if (n.type === 'heading') return <b key={i}>{plainText(n).slice(0, 75)}</b>;
          if (n.type === 'table') return <span key={i} className="mini-table" />;
          return (
            <span key={i} className="mini-text">
              {plainText(n).slice(0, 88)}
            </span>
          );
        })}
      </span>
    </span>
  );
}
