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

const allowed = {
  'workspace-language': ['en', 'ta', 'hi'],
  theme: ['light', 'dark', 'amoled', 'contrast'],
  accent: ['signal', 'forest', 'blue', 'violet', 'coral', 'amber', 'teal'],
};
type Key = keyof typeof allowed;
const changed = new Set<Key>();
const marker = (key: Key) => 'opendesk:pending:' + key;

// A reload can interrupt the asynchronous IndexedDB write after the UI has
// already changed. Retain only the pending choice until the transaction commits.
function persist(key: Key, value: string) {
  changed.add(key);
  const name = marker(key);
  try {
    localStorage.setItem(name, value);
  } catch {
    /* IndexedDB may still be available. */
  }
  void putSetting(key, value)
    .then(() => {
      if (localStorage.getItem(name) === value) localStorage.removeItem(name);
    })
    .catch(() => {
      /* A pending choice can be replayed on the next load. */
    });
}
async function read(key: Key) {
  if (changed.has(key)) return;
  let pending: string | null = null;
  try {
    pending = localStorage.getItem(marker(key));
  } catch {
    /* Storage disabled. */
  }
  if (pending && allowed[key].includes(pending)) {
    persist(key, pending);
    return pending;
  }
  const value = await getSetting(key).catch(() => undefined);
  if (!changed.has(key) && value && allowed[key].includes(value)) return value;
}
export const usePreferences = create<Preferences>((set) => ({
  locale: 'en',
  setLocale: (locale) => {
    persist('workspace-language', locale);
    set({ locale });
  },
  theme: 'dark',
  accent: 'signal',
  setTheme: (theme) => {
    persist('theme', theme);
    set({ theme });
  },
  setAccent: (accent) => {
    persist('accent', accent);
    set({ accent });
  },
  hydrate: async () => {
    await Promise.all([
      read('workspace-language').then((locale) => {
        if (locale) set({ locale: locale as Locale });
      }),
      read('theme').then((theme) => {
        if (theme) set({ theme: theme as Theme });
      }),
      read('accent').then((accent) => {
        if (accent) set({ accent: accent as Accent });
      }),
    ]);
  },
}));
