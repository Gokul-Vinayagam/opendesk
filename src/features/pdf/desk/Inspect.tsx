import { useState, useEffect } from 'react';
import type { Studio } from '../useStudio';
import { download } from './convert';
import { getSetting, putSetting } from '../../../lib/storage';
interface Row {
  title: string;
  open?: () => void;
  visible?: boolean;
}
export default function Inspect({ s }: { s: Studio }) {
  const [rows, set] = useState<Row[]>();
  const [message, show] = useState('');
  const { panel, pdf } = s;
  const { layers, setLayers, page, pages, selectPage } = s.reader;
  useEffect(
    () => () => {
      if (panel === 'Layers') setLayers(undefined);
    },
    [panel, setLayers],
  );
  useEffect(() => {
    let active = true;
    async function read(): Promise<Row[]> {
      if (!pdf) return [];
      if (panel === 'Bookmarks') {
        const list = await pdf.getOutline();
        const result: Row[] = [];
        function visit(nodes: typeof list) {
          for (const e of nodes ?? []) {
            const locate = async () => {
              const dest = typeof e.dest === 'string' ? await pdf!.getDestination(e.dest) : e.dest;
              if (!dest) throw Error();
              const n = typeof dest[0] === 'number' ? dest[0] : await pdf!.getPageIndex(dest[0]);
              const i = pages.findIndex((p) => p.index === n);
              if (i < 0) throw Error();
              selectPage(i);
            };
            result.push({
              title: e.title,
              open: e.dest
                ? () => void locate().catch(() => show('This destination is unavailable.'))
                : undefined,
            });
            if (e.items?.length) visit(e.items);
          }
        }
        visit(list);
        return result;
      }
      if (panel === 'Contents')
        return pages.map((_, i) => ({
          title: 'Page ' + (i + 1),
          open: () => selectPage(i),
        }));
      if (panel === 'Attachments') {
        const items = await pdf.getAttachments();
        return Array.from(items ?? []).map(([id, item]) => ({
          title: item.filename,
          open: () =>
            void pdf
              .getAttachmentContent(id)
              .then((data) => {
                const bytes = data ?? item.content;
                if (!bytes) throw Error();
                download(
                  new Blob([bytes.slice()], { type: 'application/octet-stream' }),
                  item.filename.replace(/[/\\]/g, '_'),
                );
              })
              .catch(() => show('Attachment unavailable.')),
        }));
      }
      if (panel === 'Layers') {
        const config = await (layers?.pdf === pdf ? layers.config : pdf.getOptionalContentConfig());
        return Array.from(config, ([id, g]) => ({
          title: String(g.name || id),
          visible: Boolean(g.visible),
          open: () => {
            config.setVisibility(id, !g.visible);
            setLayers({ pdf, config: Promise.resolve(config) });
          },
        }));
      }
      if (panel === 'File properties') {
        const m = await pdf.getMetadata();
        const info = m.info as Record<string, unknown>;
        const p = await pdf.getPage(page + 1);
        return [
          { title: pdf.numPages + ' pages · ' + s.blob.size.toLocaleString() + ' bytes' },
          {
            title:
              'Current page ' +
              p.view
                .slice(2)
                .map((v, i) => Math.round((v - p.view[i]) * p.userUnit))
                .join(' × ') +
              ' pt',
          },
          ...['Title', 'Author', 'Subject', 'Producer', 'Creator', 'PDFFormatVersion']
            .filter((k) => info[k])
            .map((k) => ({ title: k + ' · ' + String(info[k]) })),
        ];
      }
      if (panel === 'Signature status') {
        const fields = await pdf.getFieldObjects();
        const names = Array.from(fields ?? []).filter(([, v]) =>
          v.some((f) => 'type' in f && f.type === 'signature'),
        );
        return names.map(([title]) => ({ title: title + ' · signature field' }));
      }
      if (panel === 'Certificates') {
        const saved = JSON.parse((await getSetting('pdf-public-certificates')) ?? '[]') as string[];
        return saved.map((title) => ({ title }));
      }
      return [];
    }
    void read()
      .then((r) => {
        if (active) set(r);
      })
      .catch(() => {
        if (active) show('Could not read this document detail.');
      });
    return () => {
      active = false;
    };
  }, [panel, pdf, page, pages, selectPage, s.blob.size, layers, setLayers]);
  return (
    <>
      <strong>{panel}</strong>
      {panel === 'Attachments' && <small>Only download attachments you trust.</small>}
      {panel === 'Layers' && (
        <>
          <small>
            Preview only. Close Layers to restore the saved view. Hidden layers remain in the PDF
            and exports.
          </small>
          {layers && <button onClick={() => setLayers(undefined)}>Reset layers</button>}
        </>
      )}
      {panel === 'Signature status' && (
        <p>Signature fields do not establish validity. Drawn signatures are images.</p>
      )}
      {(panel === 'Validate signature' || panel === 'Signature status') && (
        <>
          <button
            onClick={() =>
              void s.run(async () => {
                try {
                  const { checkSignature } = await import('./certificate');
                  let details = '';
                  const saved = JSON.parse(
                    (await getSetting('pdf-public-certificates')) ?? '[]',
                  ) as string[];
                  const valid = await checkSignature(await s.blob.arrayBuffer(), (hash, date) => {
                    const known = saved.some((entry) => entry.endsWith(' · SHA-256 ' + hash));
                    details =
                      ' Signer certificate expires ' +
                      date.toLocaleDateString() +
                      '. ' +
                      (known ? 'Matches a saved fingerprint. ' : 'No saved fingerprint match. ') +
                      'SHA-256 ' +
                      hash;
                  });
                  show(
                    valid
                      ? 'Detached signature matches the covered bytes. Certificate trust has not been checked.' +
                          details
                      : 'Signature does not match this file.',
                  );
                } catch {
                  show('Cannot verify. Use a PDF with one supported detached PKCS#7 signature.');
                }
              })
            }
          >
            Check signed bytes
          </button>
          <p>
            This check does not establish identity, certificate trust, revocation or timestamp
            validity.
          </p>
        </>
      )}
      {panel === 'Certificates' && (
        <>
          <label>
            Inspect public certificate
            <input
              type="file"
              accept=".cer,.pem,.crt,.der"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                try {
                  const { readCertificate } = await import('./certificate');
                  const { name, cert, hash } = await readCertificate(f);
                  const entry =
                    name +
                    ' · expires ' +
                    cert.notAfter.value.toLocaleDateString() +
                    ' · SHA-256 ' +
                    hash;
                  const saved = [...new Set([entry, ...(rows ?? []).map((r) => r.title)])].slice(
                    0,
                    20,
                  );
                  await putSetting('pdf-public-certificates', JSON.stringify(saved));
                  set(saved.map((title) => ({ title })));
                } catch {
                  show('Invalid X.509 certificate.');
                }
              }}
            />
          </label>
          <button
            onClick={() => void putSetting('pdf-public-certificates', '[]').then(() => set([]))}
          >
            Forget public fingerprints
          </button>
          <small>
            Only names, expiry dates and fingerprints are saved locally. This list does not grant
            trust.
          </small>
        </>
      )}
      {message && (
        <p role="status" style={{ overflowWrap: 'anywhere' }}>
          {message}
        </p>
      )}
      {rows?.length === 0 && panel !== 'Validate signature' && <span>No entries found.</span>}
      {rows?.map(({ title, open, visible }, i) =>
        visible !== undefined ? (
          <label key={i}>
            <input type="checkbox" checked={visible} onChange={open} />
            {title}
          </label>
        ) : open ? (
          <button key={i} onClick={open}>
            {title}
          </button>
        ) : (
          <span key={i}>{title}</span>
        ),
      )}
    </>
  );
}
