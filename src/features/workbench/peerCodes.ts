export type GroupRole = 'host' | 'guest';
const groupMode = 'native-group-v1';

export function connectionCode(description: RTCSessionDescriptionInit, group?: GroupRole) {
  const { type, sdp } = description;
  return JSON.stringify({ type, sdp, mode: group && groupMode });
}

export function readCode(input: string, group?: GroupRole): RTCSessionDescriptionInit {
  const { type, sdp, mode } = JSON.parse(input) as Record<string, unknown>;
  if (
    mode !== (group && groupMode) ||
    (type !== 'offer' && type !== 'answer') ||
    typeof sdp !== 'string' ||
    (group === 'host' && type !== 'answer') ||
    (group === 'guest' && type !== 'offer')
  )
    throw Error('Wrong connection code.');
  return { type, sdp };
}
