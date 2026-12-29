import { readWriter, defaultSetup } from '../features/writer/model';
import { parseExtension } from '../features/workbench/extensions';
import { memoryPairs, mergePairs } from '../features/workbench/memory';
import { gloss } from '../features/workbench/gloss';
import type { Layout } from '../features/workbench/Layouts';
import type { IDBPTransaction } from 'idb';
import type { DeskDB } from './database';
const preferences = {
  'workspace-language': ['en', 'ta', 'hi'],
  theme: ['light', 'dark', 'amoled', 'contrast'],
  accent: ['signal', 'forest', 'blue', 'violet', 'coral', 'amber', 'teal'],
};
const keys = [
  'workspace-language',
  'theme',
  'accent',
  'office-glossary',
  'translation-pairs',
  'writer-templates',
  'editor-layouts-v1',
  'workbench-extensions',
] as const;
export type Profile = Partial<Record<(typeof keys)[number], string>>;
function invalid(): never {
  throw Error(
    'Check templates, glossary, layouts and recipes. Invalid or oversized workspace settings.',
  );
}
function named(value: unknown, limit: number) {
  if (
    !Array.isArray(value) ||
    value.length > limit ||
    !value.every((v) => typeof v?.name === 'string' && v.name.trim() && v.name.length <= 120)
  )
    invalid();
}
export function validateProfile(data: unknown, ids: Set<string>): Profile {
  if (
    !data ||
    typeof data !== 'object' ||
    Array.isArray(data) ||
    JSON.stringify(data).length > 1300000
  )
    invalid();
  const clean: Profile = {};
  for (const key of keys) {
    const raw = (data as Profile)[key];
    if (raw === undefined || raw === '') continue;
    if (typeof raw !== 'string') invalid();
    if (key === 'theme' || key === 'accent' || key === 'workspace-language') {
      if (!preferences[key].includes(raw)) invalid();
      clean[key] = raw;
      continue;
    }
    if (key === 'translation-pairs') {
      memoryPairs(raw);
      clean[key] = raw;
      continue;
    }
    if (key === 'office-glossary') {
      if (raw.length > 12000) invalid();
      for (let i = 0; i < 3; i++) gloss('', i, (i + 1) % 3, raw);
      clean[key] = raw;
      continue;
    }
    const rows: unknown = JSON.parse(raw);
    named(rows, key === 'editor-layouts-v1' ? 12 : key === 'workbench-extensions' ? 50 : 100);
    if (!Array.isArray(rows) || !rows.length) continue;
    if (key === 'writer-templates') {
      const items = rows as { name: string; body: unknown }[];
      clean[key] = JSON.stringify(
        items.map(({ name, body }) => ({
          name,
          body: readWriter(
            JSON.stringify({ name, body, version: 1, id: 'template', setup: defaultSetup }),
          ).body,
        })),
      );
    } else if (key === 'workbench-extensions') {
      clean[key] = JSON.stringify(rows.map((v) => parseExtension(JSON.stringify(v))));
    } else {
      const layouts = (rows as { name: string; layout: Layout }[]).flatMap(
        ({ name, layout: l }) => {
          if (
            !Array.isArray(l?.ids) ||
            l.ids.length > 4 ||
            typeof l.dual !== 'boolean' ||
            !l.ids.every((id) => typeof id === 'string')
          )
            invalid();
          const selected = l.ids.filter((id) => ids.has(id));
          if (!selected.length) return [];
          const layout: Layout = {
            ids: selected,
            active: selected.includes(l.active) ? l.active : selected[0],
            dual: l.dual,
            pin: l.pin && selected.includes(l.pin) ? l.pin : '',
            ratio: Math.max(25, Math.min(75, Number(l.ratio) || 50)),
          };
          return [{ name, layout }];
        },
      );
      if (layouts.length) clean[key] = JSON.stringify(layouts);
    }
  }
  return clean;
}
export async function gatherProfile(
  get: (key: string) => Promise<string | undefined>,
  ids: Set<string>,
  includeTranslations = false,
) {
  const pairs = await Promise.all(
    keys
      .filter((k) => includeTranslations || k !== 'translation-pairs')
      .map(async (k) => [k, await get(k)]),
  );
  return validateProfile(Object.fromEntries(pairs), ids);
}
export async function restoreProfile(
  tx: IDBPTransaction<DeskDB, ('files' | 'settings')[], 'readwrite'>,
  raw: Profile,
  ids: Set<string>,
  mergeNamed = false,
) {
  const data = validateProfile(raw, ids);
  const store = tx.objectStore('settings');
  for (const key of keys) {
    const value = data[key];
    if (!value) continue;
    const current = await store.get(key);
    if (key === 'translation-pairs') {
      if (!current) await store.put(value, key);
      else if (mergeNamed) await store.put(mergePairs(current, value), key);
      continue;
    }
    if (!current || (key !== 'office-glossary' && current === '[]')) await store.put(value, key);
    else if (mergeNamed && key !== 'office-glossary' && !Object.hasOwn(preferences, key)) {
      const combined = combineNamed(
        current,
        value,
        key === 'writer-templates' ? 100 : key === 'editor-layouts-v1' ? 12 : 50,
      );
      if (combined !== current) await store.put(combined, key);
    }
  }
}

export function combineNamed(current: string, incoming: string, limit: number) {
  const rows = JSON.parse(current) as { name: string }[],
    add = JSON.parse(incoming) as { name: string }[];
  if (!Array.isArray(rows) || !Array.isArray(add)) invalid();
  const key = (v: { name: string }) => v.name.trim().normalize('NFC').toLowerCase();
  const seen = new Set(rows.map(key));
  for (const row of add) {
    if (rows.length >= limit) break;
    const k = key(row);
    if (seen.has(k)) continue;
    rows.push(row);
    seen.add(k);
  }
  const joined = JSON.stringify(rows);
  if (joined.length > 1300000)
    throw Error('Combined settings exceed the backup limit. Restore without merging.');
  return joined;
}
