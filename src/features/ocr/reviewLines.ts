import type { OcrProject } from './types';
export type Hit = {
  id: string;
  page: number;
  line: number;
  name: string;
  value: string;
  score: number;
};
export function uncertain(project: OcrProject, threshold: number) {
  const results: Hit[] = [];
  for (const p of project.pages)
    for (const [line, l] of (p.lines ?? []).entries()) {
      if (l.text !== l.original) continue;
      const score = l.words.reduce((min, w) => Math.min(min, w.confidence), l.confidence);
      if (score < threshold)
        results.push({ page: p.number, name: p.name, line, id: p.id, value: l.text, score });
    }
  return results.sort((a, b) => a.score - b.score);
}
export function correctMatch(project: OcrProject, hit: Hit, value: string, all: boolean) {
  if (!value.trim() || value.length > 4000 || /[\n\r\t]/.test(value))
    throw Error('Use one line of text, up to 4,000 characters.');
  const origin = project.pages.find((p) => p.id === hit.id)?.lines?.[hit.line];
  if (!origin || origin.text !== hit.value)
    throw Error('The line changed. Review the latest version.');
  return {
    ...project,
    pages: project.pages.map((p) =>
      !p.lines || (!all && p.id !== hit.id)
        ? p
        : {
            ...p,
            lines: p.lines.map((l, i) =>
              l.text === hit.value && l.original === l.text && (all || i === hit.line)
                ? { ...l, text: value }
                : l,
            ),
          },
    ),
  };
}
