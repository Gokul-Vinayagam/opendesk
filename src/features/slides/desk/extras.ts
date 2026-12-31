import { isGeometry, type Geometry } from './shapes';
export type SlideExtras = {
  section?: string;
  comments?: { id: string; text: string; author: string; resolved?: boolean }[];
  sound?: 'Bell' | 'Pop' | 'Click';
  noClick?: boolean;
};
export type DeckExtras = {
  shows?: { name: string; ids: string[] }[];
  attachments?: { id: string; name: string }[];
  printStyle?: { title: string; footer: string; count: number; notes: boolean };
  widthInches?: number;
  heightInches?: number;
  restoreFrame?: boolean;
};
export type Appearance = {
  link?: string;
  jump?: string;
  underline?: boolean;
  strike?: boolean;
  tracking?: number;
  leading?: number;
  shadow?: boolean;
  shape?: Geometry;
  reveal?: 'words' | 'paragraphs';
};
export function safeLink(value: string) {
  try {
    const u = new URL(value);
    return (
      ['https:', 'http:', 'mailto:'].includes(u.protocol) &&
      !u.username &&
      !u.password &&
      value.length <= 2048 &&
      !/[\s<>"'\\]/.test(value)
    );
  } catch {
    return false;
  }
}
const str = (v: unknown, n = 256) => typeof v === 'string' && v.length <= n;
const bool = (v: unknown) => v === undefined || typeof v === 'boolean';
const metric = (v: number | undefined, min: number, max: number) =>
  v === undefined || (Number.isFinite(v) && v >= min && v <= max);
export function validateExtras(d: DeckExtras) {
  const { shows, attachments, printStyle: p } = d;
  if (
    !metric(d.widthInches, 4, 40) ||
    !metric(d.heightInches, 2, 40) ||
    !bool(d.restoreFrame) ||
    (d.restoreFrame && (!d.widthInches || !d.heightInches)) ||
    (shows !== undefined &&
      (!Array.isArray(shows) ||
        shows.length > 32 ||
        shows.some(
          (x) =>
            !x ||
            !str(x.name) ||
            !Array.isArray(x.ids) ||
            x.ids.length > 100 ||
            x.ids.some((id: unknown) => !str(id)),
        ))) ||
    (attachments !== undefined &&
      (!Array.isArray(attachments) ||
        attachments.length > 100 ||
        attachments.some((x) => !x || !str(x.id) || !str(x.name, 512)))) ||
    (p !== undefined &&
      (!p ||
        !str(p.title) ||
        !str(p.footer) ||
        ![1, 2, 4, 6].includes(p.count) ||
        typeof p.notes !== 'boolean'))
  )
    throw Error('Invalid show or handout settings.');
}
export function validateSlide(s: SlideExtras) {
  if (
    !bool(s.noClick) ||
    (s.sound !== undefined && !['Click', 'Bell', 'Pop'].includes(s.sound)) ||
    (s.section !== undefined && !str(s.section)) ||
    (s.comments !== undefined &&
      (!Array.isArray(s.comments) ||
        s.comments.length > 200 ||
        s.comments.some(
          (c) => !c || !str(c.id) || !str(c.text, 4000) || !str(c.author) || !bool(c.resolved),
        )))
  )
    throw Error('Invalid slide settings or too many comments.');
}
export function validateLook(o: Appearance) {
  if (
    !bool(o.underline) ||
    !bool(o.strike) ||
    !bool(o.shadow) ||
    (o.shape !== undefined && (typeof o.shape !== 'string' || !isGeometry(o.shape))) ||
    (o.reveal !== undefined && !['words', 'paragraphs'].includes(o.reveal)) ||
    !metric(o.tracking, -2, 16) ||
    !metric(o.leading, 0.8, 3) ||
    (o.link !== undefined && (typeof o.link !== 'string' || !safeLink(o.link))) ||
    (o.jump !== undefined && !str(o.jump))
  )
    throw Error('Invalid formatting or unsafe slide link.');
}
