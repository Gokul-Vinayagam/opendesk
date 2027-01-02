import { useEffect, useRef, useState } from 'react';
import { useWords } from '../../lib/locale';
import Peer from '../workbench/Peer';
import type { GroupRole } from '../workbench/peerCodes';
import type { Native } from './combine';
import { deviceChannel } from './deviceChannel';
import type { DeviceEditor } from './deviceExchange';

export default function ProjectGroup<T extends Native>({
  device,
  start,
  role,
  report,
}: {
  device: DeviceEditor<T>;
  start: T;
  role: GroupRole;
  report: (msg: string) => void;
}) {
  const t = useWords();
  const host = role === 'host';
  const next = useRef(2);
  const [slots, setSlots] = useState([{ id: 1, status: '' }]);
  const count = slots.filter((s) => s.status.startsWith('Paired')).length;
  const summary = host
    ? (count === slots.length ? 'Paired' : 'Check connections') +
      ' · ' +
      count +
      '/' +
      slots.length +
      ' guests connected'
    : slots[0].status || 'Waiting for a group invitation';
  useEffect(() => report(summary), [report, summary]);

  return (
    <>
      <p>
        {host
          ? 'Keep this editor open to forward saved changes. Give each guest the same original starting copy and a separate invitation.'
          : 'The host forwards your saved project to all guests. Keep this editor open and wait for the latest changes before editing.'}
      </p>
      <p>
        Close this dialog to edit. Overlapping changes can disconnect a guest. Keep separate copies
        for review.
      </p>
      {slots.map(({ id, status }) => {
        const label = host ? t('Guest') + ' ' + id : t('Host');
        function update(message: string) {
          setSlots((all) => all.map((s) => (s.id === id ? { ...s, status: message } : s)));
        }
        return (
          <fieldset key={id} aria-label={label}>
            <legend>{label}</legend>
            {host && status && <p role="status">{status}</p>}
            <Peer
              kind="native-group-v1"
              group={role}
              data={[]}
              receive={() => {}}
              direct={(dc, offering) => {
                update('Comparing starting files…');
                return deviceChannel(device, dc, offering, update, start);
              }}
            />
            {host && slots.length > 1 && (
              <button
                type="button"
                onClick={() => setSlots((all) => all.filter((s) => s.id !== id))}
              >
                {t('Remove guest')}
              </button>
            )}
          </fieldset>
        );
      })}
      {host && slots.length < 5 && (
        <button
          type="button"
          onClick={() => {
            const id = next.current++;
            setSlots((all) => (all.length >= 5 ? all : [...all, { id, status: '' }]));
          }}
        >
          {t('Add guest')}
        </button>
      )}
    </>
  );
}
