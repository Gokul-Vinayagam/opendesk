function describe(value: unknown, depth: number): string {
  if (value === undefined) return 'Removed or empty';
  if (value === null) return 'None';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'string')
    return value.startsWith('data:')
      ? 'Embedded media'
      : value.length > 240
        ? value.slice(0, 240) + '…'
        : value || 'Empty';
  if (typeof value !== 'object') return String(value);
  if (depth > 5) return '…';
  if (Array.isArray(value)) {
    return value.length
      ? value
          .slice(0, 5)
          .map((item) => describe(item, depth + 1))
          .join(' · ') + (value.length > 5 ? ' …' : '')
      : 'Empty';
  }
  const item = value as Record<string, unknown>;
  const priority = [
    'input',
    'text',
    'content',
    'notes',
    'style',
    'marks',
    'name',
    'type',
    'kind',
    'color',
    'x',
    'y',
    'width',
    'height',
  ];
  const keys = [...new Set([...priority, ...Object.keys(item)])].filter(
    (key) => Object.hasOwn(item, key) && key !== 'id' && key !== 'src',
  );
  const parts: string[] = [];
  for (const key of keys.slice(0, 14)) {
    const text = describe(item[key], depth + 1);
    if (!text) continue;
    parts.push(
      ['text', 'input', 'content'].includes(key)
        ? text
        : key.replace(/([A-Z])/g, ' $1').toLowerCase() + ' · ' + text,
    );
    if (parts.join(' ').length > 490) break;
  }
  return parts.join('  /  ').slice(0, 520) || 'Empty';
}
export const quote = (value: unknown) => describe(value, 0);
