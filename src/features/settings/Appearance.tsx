import { Check } from 'lucide-react';
import { usePreferences, type Accent, type Theme } from '../../lib/store';
const themes: { value: Theme; label: string }[] = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'amoled', label: 'AMOLED' },
  { value: 'contrast', label: 'High contrast' },
];
const accents: { value: Accent; label: string; hex: string }[] = [
  { value: 'signal', label: 'Signal red', hex: '#ed382e' },
  { value: 'forest', label: 'Forest', hex: '#254d41' },
  { value: 'blue', label: 'Blue', hex: '#315da8' },
  { value: 'violet', label: 'Violet', hex: '#7150a0' },
  { value: 'coral', label: 'Coral', hex: '#af5747' },
  { value: 'amber', label: 'Amber', hex: '#936419' },
  { value: 'teal', label: 'Teal', hex: '#167982' },
];
export default function Appearance() {
  const { theme, accent, setTheme, setAccent } = usePreferences();
  return (
    <>
      <div className="theme-options" role="group" aria-label="Color theme">
        {themes.map((option) => (
          <button
            key={option.value}
            className={`theme-option ${theme === option.value ? 'selected' : ''}`}
            onClick={() => setTheme(option.value)}
            aria-pressed={theme === option.value}
          >
            <span className={`theme-preview ${option.value}`}>
              <span />
            </span>
            {option.label}
            {theme === option.value && <Check size={16} />}
          </button>
        ))}
      </div>
      <h3>Accent color</h3>
      <div className="accent-options" role="group" aria-label="Accent color">
        {accents.map((option) => (
          <button
            key={option.value}
            className={`accent-choice ${accent === option.value ? 'selected' : ''}`}
            style={{ '--swatch': option.hex } as React.CSSProperties}
            onClick={() => setAccent(option.value)}
            title={option.label}
            aria-label={option.label}
            aria-pressed={accent === option.value}
          >
            {accent === option.value && <Check size={16} />}
          </button>
        ))}
      </div>
    </>
  );
}
