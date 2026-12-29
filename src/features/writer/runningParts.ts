import { xmlDocument, attribute, children, descendants } from '../converter/xml';
import { runningText, footerInfo } from './docxSetup';
import type { PageSetup } from './model';
export function readRunning(
  setup: PageSetup,
  source: string,
  relations: string,
  parts: Record<string, string>,
) {
  const sections = descendants(xmlDocument(source), 'sectPr');
  if (sections.length !== 1) return;
  const section = sections[0];
  const links = relations ? descendants(xmlDocument(relations), 'Relationship') : [];
  function text(kind: string, type: string) {
    const ref = children(section, kind + 'Reference').find((n) => attribute(n, 'type') === type);
    if (!ref) return;
    const id = attribute(ref, 'id');
    const rel = links.find((n) => attribute(n, 'Id') === id);
    if (!rel || attribute(rel, 'TargetMode') === 'External') return;
    const target = attribute(rel, 'Target').replace(/^(?:\/?word\/|\.\/)/, '');
    if (!new RegExp('^' + kind + '\\d+\\.xml$').test(target)) return;
    return parts['word/' + target];
  }
  function read(type: string) {
    const info = footerInfo(text('footer', type));
    return {
      header: runningText(text('header', type)),
      footer: info.text,
      numbers: info.numbers,
      totalPages: 'totalPages' in info && info.totalPages === true,
    };
  }
  Object.assign(setup, read('default'));
  const settings = parts['word/settings.xml'];
  const alternating = settings && descendants(xmlDocument(settings), 'evenAndOddHeaders')[0];
  if (alternating && !['0', 'off', 'false'].includes(attribute(alternating, 'val'))) {
    const { header, footer, numbers, totalPages } = read('even');
    setup.even = { header, footer, numbers };
    if (totalPages) setup.totalPages = true;
  }
  const first = children(section, 'titlePg')[0];
  if (first && !['0', 'false', 'off'].includes(attribute(first, 'val'))) {
    const { header, footer, numbers, totalPages } = read('first');
    if (totalPages) setup.totalPages = true;
    setup.first = { header, footer, numbers };
  }
}
