import { GIFEncoder, applyPalette, quantize } from 'gifenc';
import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import { blend, type MovieSize, frameTimes, type Format, type MovieRequest } from './movie';

const sizeLimit = 32_000_000;
function checkSize(size: number) {
  if (size > sizeLimit) throw new Error('Movie exceeds 32 MB. Split the presentation or use Cut.');
}
function config(format: Format, size: MovieSize): VideoEncoderConfig {
  const avc = format === 'avc';
  return {
    ...size,
    codec: avc ? 'avc1.42001f' : 'vp09.00.31.08',
    bitrate: 3_000_000,
    framerate: 16,
    ...(avc ? { avc: { format: 'avc' as const } } : {}),
  };
}
async function probe(size: MovieSize) {
  if (typeof VideoEncoder !== 'undefined' && typeof VideoFrame !== 'undefined') {
    for (const codec of ['avc', 'vp9'] as const) {
      try {
        if ((await VideoEncoder.isConfigSupported(config(codec, size))).supported) return codec;
      } catch {
        /* Try the next browser codec. */
      }
    }
  }
  return 'gif';
}

function mp4(format: 'avc' | 'vp9', { width, height }: MovieSize) {
  const target = new ArrayBufferTarget();
  const mux = new Muxer({
    target,
    video: { codec: format, width, height },
    fastStart: 'in-memory',
  });
  let failure: Error | undefined;
  let size = 0,
    time = 0,
    received = 0;
  const expected = new Map<number, number>();
  const encoder = new VideoEncoder({
    output: (chunk, meta) => {
      if (failure) return;
      try {
        checkSize((size += chunk.byteLength));
        const duration = expected.get(chunk.timestamp);
        if (!duration || chunk.timestamp !== received)
          throw new Error('This device changed frame timing. Try GIF.');
        const bytes = new Uint8Array(chunk.byteLength);
        chunk.copyTo(bytes);
        mux.addVideoChunkRaw(bytes, chunk.type, chunk.timestamp, duration, meta);
        expected.delete(chunk.timestamp);
        received += duration;
      } catch (e) {
        failure = e instanceof Error ? e : new Error('Frame encoding failed.');
      }
    },
    error: () => {
      failure = new Error('MP4 encoding failed. Try GIF on this device.');
    },
  });
  encoder.configure(config(format, { width, height }));
  return {
    async add(data: Uint8ClampedArray<ArrayBuffer>, duration: number, keyFrame: boolean) {
      if (failure) throw failure;
      const frame = new VideoFrame(data, {
        format: 'RGBA',
        codedWidth: width,
        codedHeight: height,
        timestamp: time,
        duration: duration * 1000,
      });
      try {
        expected.set(time, duration * 1000);
        time += duration * 1000;
        encoder.encode(frame, { keyFrame });
      } finally {
        frame.close();
      }
      if (encoder.encodeQueueSize >= 5) await encoder.flush();
    },
    async finish() {
      await encoder.flush();
      encoder.close();
      if (failure) throw failure;
      if (expected.size || received !== time)
        throw new Error('Incomplete video. Try GIF on this device.');
      mux.finalize();
      return target.buffer;
    },
  };
}
let video: ReturnType<typeof mp4> | undefined;
let gif: ReturnType<typeof GIFEncoder> | undefined;
let previous: Uint8ClampedArray<ArrayBuffer> | undefined;
self.onmessage = async ({ data }: MessageEvent<MovieRequest>) => {
  try {
    if (data.type === 'probe') {
      self.postMessage({ codec: await probe(data.size) });
      return;
    }
    const { options, pixels, duration, transition, last } = data;
    const { width, height } = data.size;
    if (pixels.length !== width * height * 4) throw Error('Movie frame size changed.');
    const times = frameTimes(duration, transition, options.format === 'gif');
    const count = transition === 'Cut' ? 0 : options.format === 'gif' ? 3 : 6;
    for (const [i, delay] of times.entries()) {
      const rgba =
        i < count && previous
          ? blend(previous, pixels, width, transition, (i + 1) / (count + 1))
          : pixels;
      if (options.format === 'gif') {
        gif ??= GIFEncoder();
        const palette = quantize(rgba, 256, { format: 'rgb444' });
        if (palette.length === 1) palette.push(palette[0]);
        gif.writeFrame(applyPalette(rgba, palette, 'rgb444'), width, height, {
          palette,
          delay,
          repeat: options.loop ? 0 : -1,
        });
        checkSize(gif.bytesView().length);
      } else {
        video ??= mp4(options.format, data.size);
        await video.add(rgba, delay, i === 0);
      }
    }
    previous = pixels;
    if (!last) {
      self.postMessage({});
      return;
    }
    gif?.finish();
    const result = gif ? gif.bytes().buffer : await video!.finish();
    checkSize(result.byteLength);
    self.postMessage({ result }, { transfer: [result] });
  } catch (error) {
    self.postMessage({
      error:
        error instanceof Error && error.name === 'Error'
          ? error.message
          : 'Could not encode the movie locally. Try a shorter GIF.',
    });
  }
};
