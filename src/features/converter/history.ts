import { getSetting, updateSetting } from '../../lib/storage';
import type { History } from './types';
const key = 'converter-history';
function read(raw?: string): History[] {
  if (!raw) return [];
  try {
    const list: unknown = JSON.parse(raw);
    if (Array.isArray(list))
      return list
        .filter((entry: unknown): entry is History => {
          if (!entry || typeof entry !== 'object') return false;
          const row = entry as Partial<History>;
          return (
            typeof row.id === 'string' &&
            typeof row.name === 'string' &&
            typeof row.source === 'string' &&
            typeof row.target === 'string' &&
            Number.isFinite(row.size) &&
            Number.isFinite(row.time) &&
            Array.isArray(row.files) &&
            row.files.every((id: unknown) => typeof id === 'string')
          );
        })
        .slice(0, 50);
  } catch {
    // A damaged history record must not prevent future conversions.
  }
  return [];
}
export async function loadHistory() {
  return read(await getSetting(key));
}
export async function recordConversion(item: History) {
  const next = await updateSetting(key, (raw) =>
    JSON.stringify([item, ...read(raw).filter((h) => h.id !== item.id)].slice(0, 50)),
  );
  return read(next);
}
