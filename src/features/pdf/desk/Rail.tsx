import {
  Bookmark,
  MessageSquare,
  Paperclip,
  Layers,
  PenLine,
  BookOpen,
  PanelLeft,
  type LucideIcon,
} from 'lucide-react';
import type { Studio } from '../useStudio';
export default function Rail({ s, toggle }: { s: Studio; toggle: () => void }) {
  const icons: [string, LucideIcon][] = [
    ['Toggle sidebar', PanelLeft],
    ['Bookmarks', Bookmark],
    ['Contents', BookOpen],
    ['Manage comments', MessageSquare],
    ['Attachments', Paperclip],
    ['Signature status', PenLine],
    ['Layers', Layers],
  ];
  return (
    <nav className="desk-rail" aria-label="Document sidebar">
      {icons.map(([title, Icon]) => (
        <button
          key={title}
          title={title}
          aria-label={title + ' sidebar'}
          aria-pressed={s.panel === title}
          disabled={!!s.progress || s.sanitizing}
          onClick={() =>
            title === 'Toggle sidebar' ? toggle() : s.show(s.panel === title ? '' : title)
          }
        >
          <Icon size={18} />
        </button>
      ))}
    </nav>
  );
}
