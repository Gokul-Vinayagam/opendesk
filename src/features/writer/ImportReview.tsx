import { CheckCircle2, FilePlus2 } from 'lucide-react';
import { editors, onIntent } from '../../app/intent';

interface Props {
  name: string;
  warnings: string[];
  creating: boolean;
  confirm: () => void;
  dismiss: () => void;
}
export default function ImportReview({ name, warnings, creating, confirm, dismiss }: Props) {
  return (
    <section className="writer-import-review import-review" aria-labelledby="review-heading">
      <h2 id="review-heading">
        <CheckCircle2 aria-hidden size={22} /> Import ready
      </h2>
      <p className="review-name" dir="auto">
        {name}
      </p>
      <p>Your original file is unchanged. You can edit the new copy in Writer.</p>
      {warnings.length > 0 && (
        <div className="review-notes">
          <strong>Compatibility notes</strong>
          <ul>
            {warnings.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </div>
      )}
      <div className="review-actions">
        <button
          className="primary-button"
          disabled={creating}
          onClick={confirm}
          {...onIntent(editors.writer)}
        >
          <FilePlus2 size={18} aria-hidden />
          {creating ? 'Creating copy…' : 'Create imported copy'}
        </button>
        <button disabled={creating} onClick={dismiss}>
          Dismiss import
        </button>
      </div>
    </section>
  );
}
