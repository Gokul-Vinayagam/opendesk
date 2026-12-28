import type { Source } from './preserve';
export default function PackageReport({ source }: { source: Source }) {
  const paths = Object.keys(source.entries);
  const groups: [string, RegExp][] = [
    ['Images and media', /\/media\//i],
    ['Charts', /\/charts\/chart\d+\.xml$/i],
    ['Embedded objects', /\/embeddings\//i],
    ['Comments', /\/comments[^/]*\.xml$/i],
    ['Headers and footers', /\/(header|footer)\d+\.xml$/i],
    ['Slide masters and layouts', /\/(slideMasters|slideLayouts)\/[^/]+\.xml$/i],
    ['Pivot definitions', /\/pivotTables\/[^/]+\.xml$/i],
    ['External link parts', /\/externalLinks\/[^/]+\.xml$/i],
    ['Notes', /\/(notesSlides\/[^/]+|footnotes|endnotes)\.xml$/i],
  ];
  const report = groups
    .map(([label, pattern]) => ({ label, count: paths.filter((p) => pattern.test(p)).length }))
    .filter((row) => row.count);
  return (
    <details>
      <summary>Compatibility report · {paths.length} package parts</summary>
      <p>
        These parts travel with the edited copy, including content outside the editor. Full
        conversion can change their appearance or remove them. Review the copy in the destination
        app.
      </p>
      <ul>
        {report.map(({ label, count }) => (
          <li key={label}>
            {label} · {count}
          </li>
        ))}
      </ul>
      <p>
        Counts describe stored parts. They do not guarantee visual fidelity. Each saved part is
        checked after repacking.
      </p>
    </details>
  );
}
