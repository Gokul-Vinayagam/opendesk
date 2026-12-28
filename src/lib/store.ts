import { create } from 'zustand';
import { getSetting, putSetting } from './storage';

export type Theme = 'light' | 'dark' | 'amoled' | 'contrast';
export type Accent = 'signal' | 'forest' | 'blue' | 'violet' | 'coral' | 'amber' | 'teal';

interface Preferences {
  theme: Theme;
  accent: Accent;
  setTheme: (theme: Theme) => void;
  setAccent: (accent: Accent) => void;
  hydrate: () => Promise<void>;
}

export const usePreferences = create<Preferences>((set) => ({
  theme: 'dark',
  accent: 'signal',
  setTheme: (theme) => {
    set({ theme });
    void putSetting('theme', theme);
  },
  setAccent: (accent) => {
    set({ accent });
    void putSetting('accent', accent);
  },
  hydrate: async () => {
    const [theme, accent] = await Promise.all([getSetting('theme'), getSetting('accent')]);
    if (theme && ['light', 'dark', 'amoled', 'contrast'].includes(theme))
      set({ theme: theme as Theme });
    if (accent && ['signal', 'forest', 'blue', 'violet', 'coral', 'amber', 'teal'].includes(accent))
      set({ accent: accent as Accent });
  },
}));
