import { deck, slide, item, readDeck } from '../../slides/model';
import { plainText, type WriterDocument } from '../model';
export function presentation(d: WriterDocument) {
  const result = deck(d.name);
  const parts: { title: string; body: string }[] = [];
  for (const n of d.body.content ?? []) {
    const t = plainText(n).trim();
    if (!t) continue;
    if (n.type === 'heading') {
      parts.push({ title: t, body: '' });
      continue;
    }
    if (!parts.length) parts.push({ title: d.name, body: '' });
    parts[parts.length - 1].body += t + '\n';
  }
  if (!parts.length) throw Error('Add text or headings first.');
  result.slides = parts.flatMap(({ title, body }) => {
    const lines = body
      .trim()
      .split('\n')
      .flatMap((l) => l.match(/.{1,58}(?:\s|$)|.{1,58}/gu) ?? ['']);
    if (title.length > 85)
      throw Error('Shorten very long headings to 85 characters before generating slides.');
    return Array.from({ length: Math.max(1, Math.ceil(lines.length / 9)) }, (_, i) => ({
      ...slide(),
      name: title,
      items: [
        {
          ...item(),
          text: title,
          width: 1120,
          height: 148,
          bold: true,
          fontSize: 44,
          color: '#214c9b',
        },
        {
          ...item(),
          text: lines.slice(i * 9, i * 9 + 9).join('\n'),
          y: 238,
          width: 1120,
          height: 420,
          fontSize: 28,
        },
      ],
    }));
  });
  return readDeck(JSON.stringify(result));
}
