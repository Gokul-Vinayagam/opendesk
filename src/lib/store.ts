import { create } from 'zustand';
import { getSetting, putSetting } from './storage';

export type Theme = 'light' | 'dark' | 'amoled' | 'contrast';
export type Accent = 'signal' | 'forest' | 'blue' | 'violet' | 'coral' | 'amber' | 'teal';

export type Locale = 'en' | 'ta' | 'hi';
interface Preferences {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  theme: Theme;
  accent: Accent;
  setTheme: (theme: Theme) => void;
  setAccent: (accent: Accent) => void;
  hydrate: () => Promise<void>;
}

export const usePreferences = create<Preferences>((set) => ({
  locale: 'en',
  setLocale: (locale) => {
    set({ locale });
    void putSetting('workspace-language', locale);
  },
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
    const [locale, theme, accent] = await Promise.all([
      getSetting('workspace-language'),
      getSetting('theme'),
      getSetting('accent'),
    ]);
    if (locale === 'ta' || locale === 'hi' || locale === 'en') set({ locale });
    if (theme && ['light', 'dark', 'amoled', 'contrast'].includes(theme))
      set({ theme: theme as Theme });
    if (accent && ['signal', 'forest', 'blue', 'violet', 'coral', 'amber', 'teal'].includes(accent))
      set({ accent: accent as Accent });
  },
}));
