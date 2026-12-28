import type { LucideIcon } from 'lucide-react';
import { useStudio } from './studio';
export function Tool({
  icon: Icon,
  name,
  action,
  pressed,
  disabled,
  compact,
  help,
}: {
  icon: LucideIcon;
  name: string;
  action?: () => void;
  pressed?: boolean;
  disabled?: boolean;
  compact?: boolean;
  help?: string;
}) {
  const { open, panel } = useStudio();
  return (
    <button
      type="button"
      className={compact ? 'sh-mini' : 'sh-tool'}
      onClick={action ?? (() => open(panel === name ? '' : name))}
      disabled={disabled}
      title={help ?? name}
      aria-label={name}
      aria-pressed={pressed ?? (action ? undefined : panel === name)}
    >
      <Icon size={compact ? 17 : 21} strokeWidth={1.7} />
      {!compact && <span>{name}</span>}
    </button>
  );
}
