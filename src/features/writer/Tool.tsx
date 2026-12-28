import type { LucideIcon } from 'lucide-react';
export default function Tool({
  icon: Icon,
  label,
  press,
  active,
  disabled,
  shortcut,
  caption,
}: {
  icon: LucideIcon;
  label: string;
  press: () => void;
  active?: boolean;
  disabled?: boolean;
  shortcut?: string;
  caption?: boolean;
}) {
  return (
    <button
      type="button"
      className={caption ? 'w-command caption' : 'w-command'}
      aria-label={label}
      title={label + (shortcut ? ' (' + shortcut + ')' : '')}
      aria-pressed={active}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={press}
    >
      <Icon size={caption ? 22 : 17} strokeWidth={1.8} aria-hidden />
      {caption && <span>{label}</span>}
    </button>
  );
}
