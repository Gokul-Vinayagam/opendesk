import type { OcrProject } from './types';
export type Hit = {
  id: string;
  page: number;
  line: number;
  name: string;
  value: string;
  score: number;
};
export function uncertain(project: OcrProject, threshold: number, verified = false) {
  const results: Hit[] = [];
  for (const p of project.pages)
    for (const [line, l] of (p.lines ?? []).entries()) {
      if (l.text !== l.original || !!l.verified !== verified) continue;
      const score = l.words.reduce((min, w) => Math.min(min, w.confidence), l.confidence);
      if (verified || score < threshold)
        results.push({ page: p.number, name: p.name, line, id: p.id, value: l.text, score });
    }
  return results.sort((a, b) => a.score - b.score);
}
export function correctMatch(project: OcrProject, hit: Hit, value: string, all: boolean) {
  if (!value.trim() || value.length > 4000 || /[\n\r\t]/.test(value))
    throw Error('Use one line of text, up to 4,000 characters.');
  const origin = project.pages.find((p) => p.id === hit.id)?.lines?.[hit.line];
  if (!origin || origin.verified || origin.text !== hit.value || origin.text !== origin.original)
    throw Error('The line changed. Review the latest version.');
  return {
    ...project,
    pages: project.pages.map((p) =>
      !p.lines || (!all && p.id !== hit.id)
        ? p
        : {
            ...p,
            lines: p.lines.map((l, i) =>
              !l.verified &&
              l.text === hit.value &&
              l.original === l.text &&
              (all || i === hit.line)
                ? { ...l, text: value }
                : l,
            ),
          },
    ),
  };
}

export function verifyLine(project: OcrProject, hit: Hit, verified: boolean) {
  const p = project.pages.find((page) => page.id === hit.id),
    line = p?.lines?.[hit.line];
  if (!p || !line || line.text !== hit.value || line.text !== line.original)
    throw Error('The line changed. Review the latest version.');
  return {
    ...project,
    pages: project.pages.map((page) =>
      page !== p
        ? page
        : {
            ...page,
            lines: page.lines?.map((v, i) =>
              i === hit.line ? { ...v, verified: verified || undefined } : v,
            ),
          },
    ),
  };
}
