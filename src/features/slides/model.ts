import { validCrop, validFlips, type Crop, type PictureFlip } from './crop';
import { validateRuns, type Run } from '../converter/richText';
import {
  validateExtras,
  validateLook,
  validateSlide,
  type Appearance,
  type SlideExtras,
  type DeckExtras,
} from './desk/extras';
import { transitions, type Transition } from './transitions';
import { validateCaptions, type Caption } from './captions';
import { isMedia, validateMedia } from './media';
import { validateRows, chartKinds } from './dataObjects';
import { putFile, type StoredFile } from '../../lib/storage';
export const mime = 'application/x-opendesk-slides+json';
export interface Item extends Appearance, PictureFlip {
  runs?: Run[];
  crop?: Crop;
  animation?: {
    order?: number;
    easing?: 'linear' | 'ease' | 'ease-in' | 'ease-out' | 'ease-in-out';
    effect: Exclude<Transition, 'none'> | 'slide';
    trigger: 'click' | 'auto' | 'with' | 'after';
    delay: number;
    duration: number;
  };
  poster?: string;
  transcript?: string;
  captions?: Caption[];
  captionLanguage?: string;
  id: string;
  kind: 'text' | 'rect' | 'ellipse' | 'image' | 'table' | 'chart' | 'audio' | 'video';
  rows?: string[][];
  chartKind?: 'column' | 'line' | 'pie';
  x: number;
  y: number;
  width: number;
  height: number;
  text: string;
  src: string;
  color: string;
  fill: string;
  face?: string;
  vertical?: 'top' | 'middle' | 'bottom';
  italic?: boolean;
  transparent?: boolean;
  fontSize: number;
  bold: boolean;
  align: 'left' | 'center' | 'right';
  rotation: number;
}
export interface Slide extends SlideExtras {
  hideMaster?: boolean;
  hidden?: boolean;
  advance?: number;
  id: string;
  name: string;
  background: string;
  notes: string;
  transition: Transition;
  duration?: number;
  items: Item[];
}
export interface Deck extends DeckExtras {
  loop?: boolean;
  master?: Item[];
  version: 1;
  id: string;
  name: string;
  slides: Slide[];
}
export const item = (kind: Item['kind'] = 'text'): Item => ({
  id: crypto.randomUUID(),
  kind,
  x: 80,
  y: 80,
  width: 600,
  height: 120,
  ...(kind === 'table' || kind === 'chart'
    ? {
        rows: [
          ['Category', 'Value'],
          ['First', '10'],
          ['Second', '20'],
        ],
        chartKind: 'column' as const,
        height: 360,
        fontSize: 24,
      }
    : {}),
  text: kind === 'text' ? 'Your text' : '',
  src: '',
  color: '#202824',
  fill: kind === 'text' ? '#ffffff' : '#d3eadc',
  fontSize: kind === 'table' || kind === 'chart' ? 24 : 40,
  bold: false,
  align: 'left',
  rotation: 0,
});
export const slide = (): Slide => ({
  id: crypto.randomUUID(),
  name: 'Untitled slide',
  background: '#ffffff',
  notes: '',
  transition: 'fade',
  items: [],
});
export function deck(name = 'Untitled presentation'): Deck {
  const s = slide();
  s.items = [{ ...item(), text: name, fontSize: 56, bold: true }];
  return { version: 1, id: crypto.randomUUID(), name, slides: [s] };
}
export function readDeck(text: string): Deck {
  if (text.length > 30_000_000) throw new Error('Presentation exceeds 30 MB.');
  const d = JSON.parse(text) as Deck;
  if (
    !d ||
    (d.loop !== undefined && typeof d.loop !== 'boolean') ||
    d.version !== 1 ||
    typeof d.name !== 'string' ||
    !Array.isArray(d.slides) ||
    !d.slides.length ||
    d.slides.length > 100
  )
    throw new Error('Invalid presentation.');
  validateExtras(d);
  const color = (s: unknown) => typeof s === 'string' && /^#[0-9a-f]{6}$/i.test(s);
  if (d.master !== undefined && (!Array.isArray(d.master) || d.master.length > 100))
    throw new Error('Invalid presentation master.');
  for (const s of [...d.slides, ...(d.master ? [{ ...slide(), items: d.master }] : [])]) {
    if (
      !s ||
      (s.hideMaster !== undefined && typeof s.hideMaster !== 'boolean') ||
      (s.hidden !== undefined && typeof s.hidden !== 'boolean') ||
      (s.advance !== undefined &&
        (!Number.isFinite(s.advance) || s.advance < 1 || s.advance > 3600)) ||
      typeof s.id !== 'string' ||
      typeof s.name !== 'string' ||
      typeof s.notes !== 'string' ||
      s.notes.length > 32767 ||
      !color(s.background) ||
      !transitions.includes(s.transition) ||
      (s.duration !== undefined &&
        (!Number.isFinite(s.duration) || s.duration < 0.1 || s.duration > 3)) ||
      !Array.isArray(s.items) ||
      s.items.length > 200
    )
      throw new Error('Invalid slide.');
    validateSlide(s);
    for (const o of s.items) {
      validateRuns(o?.runs);
      if (
        !o ||
        typeof o.id !== 'string' ||
        !['text', 'rect', 'ellipse', 'image', 'table', 'chart', 'audio', 'video'].includes(
          o.kind,
        ) ||
        typeof o.text !== 'string' ||
        o.text.length > 32767 ||
        !validFlips(o) ||
        (o.crop !== undefined && (o.kind !== 'image' || !validCrop(o.crop))) ||
        typeof o.src !== 'string' ||
        !color(o.color) ||
        (o.vertical !== undefined && !['top', 'middle', 'bottom'].includes(o.vertical)) ||
        (o.italic !== undefined && typeof o.italic !== 'boolean') ||
        (o.transparent !== undefined && typeof o.transparent !== 'boolean') ||
        (o.face !== undefined &&
          (typeof o.face !== 'string' || !/^[-\p{L}\p{N} ._]{1,80}$/u.test(o.face))) ||
        !color(o.fill) ||
        typeof o.bold !== 'boolean' ||
        !['left', 'center', 'right'].includes(o.align)
      )
        throw new Error('Invalid slide object.');
      if (
        ![o.x, o.y, o.width, o.height, o.fontSize, o.rotation].every(Number.isFinite) ||
        o.x < 0 ||
        o.y < 0 ||
        o.width < 10 ||
        o.height < 10 ||
        o.x + o.width > 1280 ||
        o.y + o.height > 720 ||
        o.fontSize < 8 ||
        o.fontSize > 144 ||
        Math.abs(o.rotation) > 360
      )
        throw new Error('Slide object is outside the supported bounds.');
      if (
        o.animation &&
        (!(
          o.animation.effect === 'slide' ||
          transitions.some((t) => t !== 'none' && t === o.animation?.effect)
        ) ||
          !['click', 'auto', 'with', 'after'].includes(o.animation.trigger) ||
          (o.animation.easing !== undefined &&
            !['linear', 'ease', 'ease-in', 'ease-out', 'ease-in-out'].includes(
              o.animation.easing,
            )) ||
          !Number.isFinite(o.animation.delay) ||
          !Number.isFinite(o.animation.duration) ||
          o.animation.delay < 0 ||
          o.animation.delay > 30 ||
          o.animation.duration < 0.1 ||
          o.animation.duration > 30)
      )
        throw new Error('Invalid object animation.');
      validateLook(o);
      if (isMedia(o)) validateMedia(o);
      if (
        o.transcript !== undefined &&
        (typeof o.transcript !== 'string' || o.transcript.length > 20000)
      )
        throw new Error('Media transcript exceeds 20,000 characters.');
      if (o.captions !== undefined) validateCaptions(o.captions);
      if (
        o.captionLanguage !== undefined &&
        !/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(o.captionLanguage)
      )
        throw new Error('Invalid caption language.');
      if (
        o.animation?.order !== undefined &&
        (!Number.isInteger(o.animation.order) || o.animation.order < 0 || o.animation.order > 300)
      )
        throw new Error('Invalid animation order.');
      if (o.kind === 'table' || o.kind === 'chart') validateRows(o.rows);
      if (o.kind === 'chart' && !chartKinds.includes(o.chartKind!))
        throw new Error('Invalid chart type.');
      if (o.kind === 'image' && !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(o.src))
        throw new Error('Images must be local PNG, JPEG or WEBP data.');
    }
  }
  return d;
}
export async function saveDeck(d: Deck, previous?: StoredFile) {
  const blob = new Blob([JSON.stringify(d)], { type: mime });
  const f = {
    id: d.id,
    name: d.name + '.openslides',
    blob,
    type: mime,
    size: blob.size,
    updatedAt: Date.now(),
    revision: crypto.randomUUID(),
    starred: previous?.starred ?? false,
  };
  await putFile(f, previous);
  return f;
}
