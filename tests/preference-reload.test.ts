import { afterEach, expect, it, vi } from 'vitest';
const storage = vi.hoisted(() => ({ getSetting: vi.fn(), putSetting: vi.fn() }));
vi.mock('../src/lib/storage', () => storage);
afterEach(() => {
  localStorage.clear();
  vi.resetAllMocks();
  vi.resetModules();
});
it('replays interrupted settings on reload and clears committed choices only', async () => {
  const original = (await import('../src/lib/store')).usePreferences.getState();
  storage.putSetting.mockImplementation(() => new Promise(() => {}));
  original.setLocale('ta');
  original.setTheme('contrast');
  original.setAccent('teal');
  vi.resetModules();
  storage.putSetting.mockResolvedValue(undefined);
  const reloaded = (await import('../src/lib/store')).usePreferences;
  await reloaded.getState().hydrate();
  expect(reloaded.getState()).toMatchObject({ locale: 'ta', theme: 'contrast', accent: 'teal' });
  expect(localStorage.length).toBe(0);
});
it('ignores stale startup reads and never drops a newer pending language', async () => {
  let finish!: () => void;
  storage.getSetting.mockResolvedValue('en');
  storage.putSetting
    .mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    )
    .mockImplementation(() => new Promise(() => {}));
  const store = (await import('../src/lib/store')).usePreferences;
  const load = store.getState().hydrate();
  store.getState().setLocale('ta');
  store.getState().setLocale('hi');
  finish();
  await load;
  expect(store.getState().locale).toBe('hi');
  expect(localStorage.getItem('opendesk:pending:workspace-language')).toBe('hi');
});
