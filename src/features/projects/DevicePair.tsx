import { useState } from 'react';
import { Link } from 'react-router-dom';
import { downloadFile } from '../../lib/storage';
import { fileRoute } from '../../lib/fileRoute';
import { useWords } from '../../lib/locale';
import Peer from '../workbench/Peer';
import { deviceChannel } from './deviceChannel';
import { serializeProject, deviceLimit } from './deviceExchange';
import type { Native } from './combine';
import type { useProject } from './useProject';

export default function DevicePair<T extends Native>({
  device,
  pair,
  setPair,
  notice,
  report,
}: {
  device: ReturnType<typeof useProject<T>>['live']['device'];
  pair: boolean;
  setPair: (active: boolean) => void;
  notice: string;
  report: (msg: string) => void;
}) {
  const [route, link] = useState('');
  const t = useWords();
  function ready() {
    const doc = device.current();
    if (!doc) throw Error('Finish editing and save before pairing.');
    serializeProject(doc);
  }
  function start(download: boolean) {
    try {
      ready();
      report('');
      if (download) {
        const file = device.file();
        if (file) downloadFile(file);
      } else setPair(true);
    } catch (e) {
      report(e instanceof Error ? e.message : 'Save the project first.');
    }
  }
  async function open(file: File) {
    try {
      link('');
      if (file.size > deviceLimit) throw Error('Select a project of up to 8 MiB.');
      const doc = device.read(await file.text());
      serializeProject(doc);
      const copy = await device.open(doc);
      link(fileRoute(copy));
      report('');
    } catch (e) {
      report(e instanceof Error ? e.message : 'Could not read this project.');
    }
  }
  return (
    <div className="native-device">
      {pair ? (
        <>
          <p>
            Keep both editors open. Closing this dialog keeps sharing active. Wait for “Paired”
            before editing. If edits overlap, both files stay separate.
          </p>
          <Peer
            kind="native-v1"
            data={[]}
            receive={() => {}}
            direct={(dc, host) => {
              report('Comparing starting files…');
              const stop = deviceChannel(device, dc, host, report);
              return stop;
            }}
          />
          <button
            type="button"
            onClick={() => {
              setPair(false);
              report('');
            }}
          >
            {t('End device session')}
          </button>
        </>
      ) : (
        <details>
          <summary>{t('Edit across devices')}</summary>
          <p>
            Start from identical native files. Transfer the unencrypted starting copy privately. On
            the other device, open any project of the same type here and load that copy.
          </p>
          <button type="button" onClick={() => start(true)}>
            {t('Download starting copy')}
          </button>
          <label>
            {t('Load starting copy')}
            <input
              type="file"
              aria-label={t('Load starting copy')}
              accept={
                { writer: '.opendoc', sheets: '.opensheet', slides: '.openslides' }[device.kind]
              }
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void open(f);
                e.target.value = '';
              }}
            />
          </label>
          {route && <Link to={route}>{t('Open saved copy')}</Link>}
          <p>
            Pair only with someone you trust. Both devices automatically save the full project
            including hidden content, comments and notes. Updates clear undo history. Linked
            attachments are unsupported. Maximum 8 MiB.
          </p>
          {typeof RTCPeerConnection !== 'undefined' ? (
            <button type="button" onClick={() => start(false)}>
              {t('Set up pairing')}
            </button>
          ) : (
            <p>This browser only supports file transfer.</p>
          )}
        </details>
      )}
      {notice && <p role="status">{notice}</p>}
    </div>
  );
}
