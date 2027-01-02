import { useState, Suspense, lazy } from 'react';
import { Link } from 'react-router-dom';
import { downloadFile } from '../../lib/storage';
import { fileRoute } from '../../lib/fileRoute';
import { useWords } from '../../lib/locale';
import Peer from '../workbench/Peer';
import ProjectGroup from './ProjectGroup';
import type { GroupRole } from '../workbench/peerCodes';
import { deviceChannel } from './deviceChannel';
import { serializeProject, deviceLimit } from './deviceExchange';
import type { Native } from './combine';
import type { useProject } from './useProject';

import { localLinks } from './projectLinks';
const PackageTransfer = lazy(() => import('./PackageTransfer'));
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
  const [group, setGroup] = useState<{ role: GroupRole; start: T }>();
  const [expanded, expand] = useState(false);
  const [route, link] = useState('');
  const t = useWords();
  function ready() {
    const doc = device.current();
    if (!doc) throw Error('Finish editing and save before pairing.');
    const clean = localLinks(doc);
    serializeProject(clean);
    return clean;
  }
  function start(download: boolean, role?: GroupRole) {
    try {
      const clean = ready();
      report('');
      if (download) {
        const file = device.file();
        if (file) {
          const blob = new Blob([JSON.stringify(clean)], { type: file.type });
          if (blob.size > deviceLimit) throw Error('The export exceeds 24 MiB.');
          downloadFile({ ...file, blob, size: blob.size });
        }
      } else {
        setGroup(role ? { role, start: clean } : undefined);
        setPair(true);
      }
    } catch (e) {
      report(e instanceof Error ? e.message : 'Save the project first.');
    }
  }
  async function open(file: File) {
    try {
      link('');
      if (file.size > deviceLimit) throw Error('Select a project of up to 24 MiB.');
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
          {group ? (
            <ProjectGroup device={device} {...group} report={report} />
          ) : (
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
            </>
          )}
          <button
            type="button"
            onClick={() => {
              setGroup(undefined);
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
            Start from identical native files. The unencrypted starting copy excludes linked files.
            Transfer it privately. On the other device, open any project of the same type here and
            load that copy.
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
          <details onToggle={(e) => expand(e.currentTarget.open)}>
            <summary>{t('Protected package')}</summary>
            {expanded && (
              <Suspense fallback={<p>Loading…</p>}>
                <PackageTransfer device={device} />
              </Suspense>
            )}
          </details>
          {route && <Link to={route}>{t('Open saved copy')}</Link>}
          <p>
            Pair only with someone you trust. Both devices automatically save the full project
            including hidden content, comments and notes. Updates clear undo history. Attachment
            links stay local. Use a protected package to transfer their files. Maximum 24 MiB.
          </p>
          {typeof RTCPeerConnection !== 'undefined' ? (
            <>
              {' '}
              <button type="button" onClick={() => start(false)}>
                {t('Set up pairing')}
              </button>
              <p>
                In a group, the host shares the entire project and saved changes with up to three
                guests, including people who join later. Only join a host you trust.
              </p>
              <button type="button" onClick={() => start(false, 'host')}>
                {t('Host a group')}
              </button>
              <button type="button" onClick={() => start(false, 'guest')}>
                {t('Join a group')}
              </button>
            </>
          ) : (
            <p>This browser only supports file transfer.</p>
          )}
        </details>
      )}
      {notice && <p role="status">{notice}</p>}
    </div>
  );
}
