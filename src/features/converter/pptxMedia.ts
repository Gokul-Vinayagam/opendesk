import { attribute, descendants } from './xml';
import { imageData, type SlideItem } from './slideModel';
import { mediaTypes } from '../slides/media';
function supportedPoster(bytes?: Uint8Array) {
  if (!bytes || bytes.length < 24 || bytes.length > 1_499_900) return false;
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  return (
    v.getUint32(0) === 0x89504e47 &&
    v.getUint32(4) === 0x0d0a1a0a &&
    v.getUint32(12) === 0x49484452 &&
    v.getUint32(16) * v.getUint32(20) <= 20_000_000
  );
}
export function embeddedMedia(
  el: Element,
  rels: Map<string, { path: string; type: string }>,
  entries: Record<string, Uint8Array>,
  reserve: (size: number) => void,
): Pick<SlideItem, 'kind' | 'src' | 'poster' | 'text'> {
  const link = descendants(el, 'media')[0],
    video = descendants(el, 'videoFile')[0],
    audio = descendants(el, 'audioFile')[0];
  const id =
    (link && attribute(link, 'embed')) ||
    (video ? attribute(video, 'link') : audio ? attribute(audio, 'link') : '');
  const rel = rels.get(id);
  if (!rel || !/\/(media|audio|video)$/.test(rel.type))
    throw new Error('external or missing media relationship');
  const bytes = entries[rel.path],
    ext = rel.path.split('.').pop()?.toLowerCase() ?? '',
    mime = Object.hasOwn(mediaTypes, ext) ? mediaTypes[ext as keyof typeof mediaTypes] : undefined;
  if (!bytes || !mime)
    throw new Error('missing or unsupported embedded media (WAV, MP3, OGG, MP4 or WEBM required)');
  if (!bytes.length || bytes.length > 8_000_000)
    throw new Error('embedded media exceeds the 8 MB limit or is empty');
  if (
    descendants(el, 'srcRect').some((node) =>
      Array.from(node.attributes).some((a) => Number(a.value) !== 0),
    )
  )
    throw new Error('cropped media');
  // PptxGenJS writes a:videoFile even for audio. Use the packaged type and browser decoder.
  if (
    (rel.type.endsWith('/video') && !mime.startsWith('video/')) ||
    (rel.type.endsWith('/audio') && !mime.startsWith('audio/'))
  )
    throw new Error('inconsistent media format');
  reserve(bytes.length);
  const chunks: string[] = [];
  for (let i = 0; i < bytes.length; i += 16384)
    chunks.push(String.fromCharCode(...bytes.subarray(i, i + 16384)));
  const src = 'data:' + mime + ';base64,' + btoa(chunks.join(''));
  const blip = descendants(el, 'blip')[0],
    posterRel = blip && rels.get(attribute(blip, 'embed'));
  const poster =
    posterRel && /\.png$/i.test(posterRel.path) && supportedPoster(entries[posterRel.path])
      ? (reserve(entries[posterRel.path].length), imageData(entries, posterRel.path))
      : undefined;
  const props = descendants(el, 'cNvPr')[0];
  return {
    kind: mime.startsWith('video/') ? 'video' : 'audio',
    src,
    poster,
    text: props
      ? attribute(props, 'descr') || attribute(props, 'name') || 'Imported media'
      : 'Imported media',
  };
}
