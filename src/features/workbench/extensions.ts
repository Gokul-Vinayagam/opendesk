import { translatePatterns, conflictingFigures } from './patternTranslation';
import { cleanRows, defaults } from './cleanRows';
import { csvToTabs } from './incoming';
import { transformTable } from './transformTable';
import { auditLines } from './audit';
import { joinSplit, removeExtraSpaces } from './ocrLines';
import { translationChecks, translateSentences, auditTranslations, translateSaved } from './memory';
import { topics } from './query';
import { gloss } from './gloss';
import { brief } from './brief';
import { proof } from './language';
import { analyze } from './analysis';
import { operations, type Extension } from './operations';
export { operations, type Extension } from './operations';
export const sample: Extension = {
  version: 1,
  name: 'Clean checklist',
  steps: ['trim', 'remove blank lines', 'unique lines', 'number lines'],
};
export function parseExtension(raw: string): Extension {
  const ext = JSON.parse(raw) as Extension;
  if (
    !ext ||
    ext.version !== 1 ||
    typeof ext.name !== 'string' ||
    !ext.name.trim() ||
    ext.name.length > 50 ||
    !Array.isArray(ext.steps) ||
    !ext.steps.length ||
    ext.steps.length > 12 ||
    !ext.steps.every((s) => operations.includes(s)) ||
    Object.keys(ext).some((k) => !['version', 'name', 'steps'].includes(k))
  )
    throw Error('Choose a version 1 extension with a name and 1–12 supported steps.');
  return { name: ext.name.trim(), steps: ext.steps, version: 1 };
}
export function applyExtension(source: string, ext: Extension, terms = '', pairs = '') {
  let lines = source.split(/\r?\n/);
  for (const step of ext.steps) {
    if (step.endsWith(' terms')) {
      const [from, , to] = step.split(' ');
      const languages = ['English', 'Tamil', 'Hindi'];
      lines = gloss(
        lines.join('\n'),
        languages.indexOf(from),
        languages.indexOf(to),
        terms,
      ).text.split('\n');
    }
    switch (step) {
      case 'fill fields in saved translations':
        lines = translatePatterns(lines.join('\n'), pairs).result.split('\n');
        break;
      case 'flag inconsistent numbers':
        lines = conflictingFigures(lines);
        break;
      case 'CSV to TSV':
        lines = csvToTabs(lines.join('\n'));
        break;
      case 'remove repeated TSV headings':
      case 'remove soft hyphens and zero-width spaces from TSV records':
      case 'normalize Unicode in TSV records':
      case 'pad short TSV rows':
      case 'collapse repeated TSV spaces': {
        const data = lines.map((line) => line.split('\t'));
        lines = cleanRows(data, 1, {
          ...defaults,
          repeated: step === 'remove repeated TSV headings',
          artifacts: step === 'remove soft hyphens and zero-width spaces from TSV records',
          unicode: step === 'normalize Unicode in TSV records',
          pad: step === 'pad short TSV rows',
          spaces: step === 'collapse repeated TSV spaces',
        }).output.map((row) => row.join('\t'));
        break;
      }
      case 'fill down first TSV column':
      case 'sort TSV records by first column':
      case 'trim TSV cells':
      case 'remove exact duplicate TSV records':
      case 'list conflicting TSV keys':
      case 'transpose TSV table':
        lines = transformTable(lines, step);
        break;
      case 'match sentences with saved translations':
        lines = translateSentences(lines.join('\n'), pairs).result.split('\n');
        break;
      case 'join split OCR words':
        lines = joinSplit(lines);
        break;
      case 'remove repeated spaces before punctuation':
        lines = lines.map(removeExtraSpaces);
        break;
      case 'check values in saved translations':
        lines = translationChecks(lines.join('\n'), pairs).result.split('\n');
        break;
      case 'audit saved translations':
        lines = auditTranslations(lines.join('\n'), pairs).result.split('\n');
        break;
      case 'translate saved lines':
      case 'reverse saved translations':
        lines = translateSaved(
          lines.join('\n'),
          pairs,
          step === 'reverse saved translations',
        ).result.split('\n');
        break;
      case 'prepare brief':
        lines = brief(lines.join('\n')).split('\n');
        break;
      case 'number sentences':
      case 'extract questions':
      case 'extract action statements':
      case 'extract amount statements':
      case 'extract risks':
      case 'extract decisions': {
        const sentences = lines
          .flatMap((line) => line.split(/(?<=[.!?。！？।])\s+/u))
          .map((s) => s.trim())
          .filter(Boolean);
        if (step === 'number sentences') lines = sentences.map((s, i) => '[' + (i + 1) + '] ' + s);
        else {
          const rule =
            topics[
              step === 'extract risks'
                ? 'risk'
                : step === 'extract decisions'
                  ? 'decision'
                  : step === 'extract questions'
                    ? 'question'
                    : step === 'extract action statements'
                      ? 'action'
                      : 'amount'
            ];
          lines = sentences.filter((s) => rule.test(s));
        }
        break;
      }
      case 'extract tasks':
        lines = analyze(lines.join('\n')).actions.split('\n');
        break;
      case 'extract topics':
        lines = analyze(lines.join('\n')).topics;
        break;
      case 'proofread English':
        lines = lines.map(proof);
        break;
      case 'extract dates':
        lines = lines.flatMap(
          (v) =>
            v.match(/\b(?:\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]\d{2,4})\b/g) ?? [],
        );
        break;
      case 'extract amounts':
        lines = lines.flatMap(
          (v) => v.match(/(?:[₹€£$¥]|\b(?:INR|EUR|GBP|USD))\s?\d+(?:,\d+)*(?:\.\d+)?/gi) ?? [],
        );
        break;
      case 'extract emails':
        lines = lines.flatMap((l) => l.match(/[\w.+-]{1,128}@[\w.-]{1,255}\.[a-z]{2,63}/gi) ?? []);
        break;
      case 'extract web links':
        lines = lines.flatMap((l) =>
          (l.match(/https?:\/\/[^\s<>"']+/giu) ?? []).map((v) => v.replace(/[.,;!]+$/, '')),
        );
        break;
      case 'sort by length':
        lines.sort((a, b) => a.length - b.length);
        break;
      case 'count occurrences': {
        const tally = new Map<string, number>();
        for (const line of lines) tally.set(line, (tally.get(line) ?? 0) + 1);
        lines = [...tally].sort((a, b) => b[1] - a[1]).map(([s, n]) => n + '\t' + s);
        break;
      }
      case 'trim columns':
        lines = lines.map((l) =>
          l
            .split('\t')
            .map((x) => x.trim())
            .join('\t'),
        );
        break;
      case 'TSV to quoted CSV':
        lines = lines.map((l) =>
          l
            .split('\t')
            .map((x) => '"' + x.replaceAll('"', '""') + '"')
            .join(','),
        );
        break;
      case 'Markdown checklist':
        lines = lines.map((s) => (s.trim() ? '- [ ] ' + s : s));
        break;
      case 'remove bullets':
        lines = lines.map((s) => s.replace(/^\s*[-*•+]\s+(?:\[[ xX]\]\s+)?/u, ''));
        break;
      case 'reverse lines':
        lines.reverse();
        break;
      case 'remove numbering':
        lines = lines.map((s) => s.replace(/^\s*\d+[.)]\s+/u, ''));
        break;
      case 'normalize Unicode':
        lines = lines.map((s) => s.normalize('NFC'));
        break;
      case 'quote CSV fields':
        lines = lines.map((s) => '"' + s.replaceAll('"', '""') + '"');
        break;
      case 'keep complete TSV rows with unique keys (with header)':
        lines = auditLines(lines, true, true);
        break;
      case 'audit all required TSV columns (with header)':
        lines = auditLines(lines, true);
        break;
      case 'audit TSV by first column (with header)':
        lines = auditLines(lines);
        break;
      case 'sentence case':
        lines = lines.map((s) => s.replace(/\p{L}/u, (c) => c.toUpperCase()));
        break;
      case 'trim':
        lines = lines.map((s) => s.trim());
        break;
      case 'remove blank lines':
        lines = lines.filter((s) => s.trim());
        break;
      case 'collapse spaces':
        lines = lines.map((s) => s.replace(/\s+/gu, ' '));
        break;
      case 'unique lines':
        lines = [...new Set(lines)];
        break;
      case 'sort lines':
        lines.sort(new Intl.Collator(undefined, { numeric: true }).compare);
        break;
      case 'uppercase':
        lines = lines.map((s) => s.toUpperCase());
        break;
      case 'lowercase':
        lines = lines.map((s) => s.toLowerCase());
        break;
      case 'number lines':
        lines = lines.map((s, i) => i + 1 + '. ' + s);
        break;
    }
    if (lines.join('\n').length > 200000) throw Error('The result is too large. Use fewer lines.');
  }
  return lines.join('\n');
}
