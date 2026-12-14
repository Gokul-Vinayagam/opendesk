import { attr, plainText, type WriterNode } from '../writer/model';
const escape = (text: string) => text.replace(/([\\`*_{}[\]<>])/g, '\\$1');
export function toMarkdown(node: WriterNode): string {
  const children = () => node.content?.map(toMarkdown).join('') ?? '';
  switch (node.type) {
    case 'text': {
      let text = escape(node.text ?? '');
      for (const mark of node.marks ?? []) {
        if (mark.type === 'bold') text = '**' + text + '**';
        if (mark.type === 'italic') text = '*' + text + '*';
        if (mark.type === 'strike') text = '~~' + text + '~~';
        if (mark.type === 'code') text = '`' + (node.text ?? '').replaceAll('`', '\\`') + '`';
        if (mark.type === 'link')
          text =
            '[' +
            text +
            '](' +
            encodeURI(String(mark.attrs?.href ?? '')).replaceAll(')', '%29') +
            ')';
      }
      return text;
    }
    case 'heading':
      return '#'.repeat(Number(node.attrs?.level) || 1) + ' ' + children() + '\n\n';
    case 'paragraph':
      return children() + '\n\n';
    case 'hardBreak':
      return '  \n';
    case 'bulletList':
    case 'orderedList':
      return (
        (node.content ?? [])
          .map(
            (n, i) =>
              (node.type === 'bulletList' ? '- ' : i + 1 + '. ') +
              toMarkdown(n).trim().replaceAll('\n', '\n  '),
          )
          .join('\n') + '\n\n'
      );
    case 'table': {
      const rows = (node.content ?? []).map((r) =>
        (r.content ?? []).map((c) =>
          plainText(c).trim().replaceAll('|', '\\|').replaceAll('\n', '<br>'),
        ),
      );
      if (!rows.length) return '';
      return (
        '| ' +
        rows[0].join(' | ') +
        ' |\n| ' +
        rows[0].map(() => '---').join(' | ') +
        ' |\n' +
        rows
          .slice(1)
          .map((row) => '| ' + row.join(' | ') + ' |')
          .join('\n') +
        '\n\n'
      );
    }
    case 'image':
      return '![' + escape(attr(node, 'alt')) + '](' + attr(node, 'src') + ')\n\n';
    case 'horizontalRule':
      return '---\n\n';
    case 'blockquote':
      return (
        children()
          .trim()
          .split('\n')
          .map((l) => '> ' + l)
          .join('\n') + '\n\n'
      );
    case 'note':
      return '[' + escape(attr(node, 'text')) + ']';
    default:
      return children();
  }
}
