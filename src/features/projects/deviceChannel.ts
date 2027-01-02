import type { Native } from './combine';
import { Exchange, type DeviceEditor } from './deviceExchange';
export function deviceChannel<T extends Native>(
  editor: DeviceEditor<T>,
  channel: RTCDataChannel,
  host: boolean,
  report: (s: string) => void,
  startingCopy?: T,
) {
  let stopped = false;
  let tick: number | undefined;
  const stop = () => {
    stopped = true;
    window.clearInterval(tick);
    channel.onmessage = null;
    channel.onbufferedamountlow = null;
  };
  const fail = (e: unknown) => {
    if (stopped) return;
    stop();
    report(e instanceof Error ? e.message : 'Device connection interrupted.');
    channel.close();
  };
  try {
    channel.binaryType = 'arraybuffer';
    channel.bufferedAmountLowThreshold = 65536;
    const exchange = new Exchange(
      editor,
      host,
      (frame) => {
        if (stopped) return;
        if (typeof frame === 'string') channel.send(frame);
        else channel.send(frame);
      },
      (status) => {
        if (!stopped) report(status);
      },
      startingCopy,
    );
    channel.onmessage = (e) => {
      try {
        exchange.receive(e.data);
      } catch (err) {
        fail(err);
      }
    };
    const run = () => {
      if (stopped || channel.readyState !== 'open') return;
      try {
        exchange.step(() => channel.bufferedAmount);
      } catch (err) {
        fail(err);
      }
    };
    tick = window.setInterval(run, 400);
    channel.onbufferedamountlow = run;
    void exchange.hello().catch(fail);
  } catch (e) {
    fail(e);
  }
  return () => {
    if (!stopped) report('Disconnected. Check both copies before resuming.');
    stop();
  };
}
