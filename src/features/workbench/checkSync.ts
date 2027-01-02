import { incomingRows } from './incoming';
import { loadProfile } from './columnChecks';
import { auditRows } from './audit';

// A rule file is a session-only opt-in. Do not persist it or add it to the linked data.
export async function checkSync(source: Blob, local: string, device: string, profile: File) {
  if (
    !/\.(csv|tsv)$/i.test(local) ||
    local.slice(-4).toLowerCase() !== device.slice(-4).toLowerCase()
  )
    throw Error('Link two CSV files or two TSV files.');
  if (profile.size > 60000 || source.size > 2000000)
    throw Error('Use checks up to 60 KB and a table up to 2 MB.');
  const decode = async (file: Blob) =>
    new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
  const raw = await decode(source);
  if (raw.length > 500000) throw Error('Use up to 500,000 characters with sync checks.');
  const csv = /\.csv$/i.test(local);
  if (!csv && raw.split(/\r\n?|\n/, 8002).length > 8001) throw Error('Use up to 8,000 rows.');
  const rows = incomingRows(raw, csv);
  const names = rows[0];
  if (
    rows.length < 2 ||
    rows.length > 8000 ||
    !names?.length ||
    names.length > 100 ||
    names.some((v) => !v.trim()) ||
    new Set(names).size !== names.length ||
    rows.length * names.length > 50000 ||
    rows.some((r) => r.length !== names.length)
  )
    throw Error(
      'Use distinct headings and equal-width data rows within 8,000 rows, 100 columns and 50,000 cells.',
    );
  let checks: ReturnType<typeof loadProfile>;
  try {
    checks = loadProfile(await decode(profile), names, true);
  } catch {
    throw Error('Load a checks file saved for these exact headings.');
  }
  if (checks.key === undefined)
    throw Error('Save the column checks again with a key and headings.');
  const findings = auditRows(rows, checks.key, 1, 0, checks.rules);
  if (findings.length)
    throw Error(
      'Sync stopped before writing. ' +
        findings.length +
        ' flagged rows. Row ' +
        findings[0].row +
        ' · ' +
        findings[0].issue,
    );
}
