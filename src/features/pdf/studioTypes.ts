export type MarkKind =
  | 'highlight'
  | 'underline'
  | 'strike'
  | 'ink'
  | 'text'
  | 'note'
  | 'rectangle'
  | 'ellipse'
  | 'line'
  | 'arrow'
  | 'image'
  | 'stamp'
  | 'redact';
export interface Point {
  x: number;
  y: number;
}
export interface Mark {
  id: string;
  page: number;
  kind: MarkKind;
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
  text: string;
  fontSize: number;
  points?: Point[];
  image?: string;
}
export interface FormValue {
  name: string;
  value: string | boolean | string[];
}
export interface FormField extends FormValue {
  required?: boolean;
  multi?: boolean;
  maxLength?: number;
  multiline?: boolean;
  kind: 'text' | 'checkbox' | 'radio' | 'dropdown' | 'unsupported';
  options: string[];
  readOnly: boolean;
}
export interface SecurityOptions {
  userPassword: string;
  ownerPassword: string;
  print: boolean;
  copy: boolean;
  modify: boolean;
}
export interface RasterPage {
  width: number;
  height: number;
  image: ArrayBuffer;
  png: boolean;
}
export type Replacement =
  | {
      kind: 'text';
      page: number;
      pages?: number[];
      find: string;
      text: string;
      all?: boolean;
      partial?: boolean;
      occurrence?: number;
      fit?: boolean;
    }
  | {
      kind: 'transform';
      page: number;
      ordinal: number;
      scale: number;
      x: number;
      y: number;
      rotation: 0 | 90 | 180 | 270;
    }
  | { kind: 'image'; page: number; image: string; ordinal?: number; allUses?: boolean };
export type StudioTask =
  | {
      kind: 'batchForms';
      combined?: boolean;
      flatten?: boolean;
      input: ArrayBuffer;
      rows: FormValue[][];
      start: number;
    }
  | {
      kind: 'reviewReplacement';
      input: ArrayBuffer;
      change: Extract<Replacement, { kind: 'text' }>;
    }
  | { kind: 'replace'; input: ArrayBuffer; change: Replacement }
  | { kind: 'fields'; input: ArrayBuffer }
  | { kind: 'edit'; flatten?: boolean; input: ArrayBuffer; marks: Mark[]; values: FormValue[] }
  | { kind: 'optimize'; input: ArrayBuffer }
  | { kind: 'encrypt'; input: ArrayBuffer; options: SecurityOptions }
  | { kind: 'decrypt'; input: ArrayBuffer; password: string }
  | { kind: 'raster'; pages: RasterPage[] };
export type StudioResult = ArrayBuffer | FormField[] | { report: string };
export const clamp = (value: number, min = 0, max = 1) => Math.max(min, Math.min(max, value));
export const safeText = (text: string) => /^[\x20-\x7e\xa0-\xff\n\r]*$/.test(text);
export function newMark(kind: MarkKind, page: number): Mark {
  return {
    id: crypto.randomUUID(),
    kind,
    page,
    x: 0.15,
    y: 0.2,
    width: 0.35,
    height: 0.08,
    color: kind === 'highlight' ? '#f5cb42' : '#243f35',
    text: kind === 'stamp' ? 'APPROVED' : '',
    fontSize: 0.025,
  };
}
