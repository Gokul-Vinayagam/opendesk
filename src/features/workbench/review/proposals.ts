export function choices(raw: string, match: string, size: number) {
  if (raw.length > 40000) throw Error('Use a review file under 40 KB.');
  const data = JSON.parse(raw) as { version: number; match: string; items: number[] };
  if (
    data?.version !== 1 ||
    data.match !== match ||
    !Array.isArray(data.items) ||
    !data.items.length ||
    data.items.length > size ||
    data.items.some((i) => !Number.isSafeInteger(i) || i < 0 || i >= size) ||
    new Set(data.items).size !== data.items.length
  )
    throw Error('Use choices for these exact two versions, in this order.');
  return data.items;
}
