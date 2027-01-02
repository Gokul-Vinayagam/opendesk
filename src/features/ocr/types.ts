export const projectType = 'application/x-opendesk-ocr+json';
export const languages = {
  eng: 'English',
  tam: 'Tamil',
  hin: 'Hindi',
  spa: 'Spanish',
  fra: 'French',
  deu: 'German',
  por: 'Portuguese',
  ita: 'Italian',
  nld: 'Dutch',
  rus: 'Russian',
  ukr: 'Ukrainian',
  ara: 'Arabic',
  heb: 'Hebrew',
  ben: 'Bengali',
  tel: 'Telugu',
  kan: 'Kannada',
  mal: 'Malayalam',
  mar: 'Marathi',
  guj: 'Gujarati',
  chi_sim: 'Chinese (simplified)',
  jpn: 'Japanese',
  kor: 'Korean',
} as const;
export type Language = keyof typeof languages;
export interface Processing {
  segmentation?: 'auto' | 'sparse' | 'block' | 'line';
  rotation: number;
  contrast: number;
  threshold: number;
  denoise: boolean;
  deskew: boolean;
  orientation: boolean;
}
export const defaults: Processing = {
  rotation: 0,
  contrast: 1,
  threshold: 0,
  denoise: false,
  deskew: true,
  orientation: false,
};
export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}
export interface OcrWord {
  text: string;
  confidence: number;
  box: Box;
}
export interface OcrLine {
  verified?: boolean;
  text: string;
  original: string;
  confidence: number;
  box: Box;
  words: OcrWord[];
  block: number;
  paragraph: number;
}
export interface OcrPage {
  id: string;
  source: string;
  name: string;
  number: number;
  selected: boolean;
  settings: Processing;
  image?: string;
  width?: number;
  height?: number;
  lines?: OcrLine[];
  confidence?: number;
  error?: string;
  angle?: number;
  detectedScript?: string;
}
export interface OcrProject {
  version: 1;
  id: string;
  name: string;
  languages: Language[];
  pages: OcrPage[];
  handwriting?: { label: string; pixels: number[] }[];
}
export const pageText = (page: OcrPage) => (page.lines ?? []).map((line) => line.text).join('\n');
export const corrected = (page: OcrPage) => page.lines?.some((line) => line.text !== line.original);
export function correctPage(page: OcrPage, text: string): OcrPage {
  const texts = text.split('\n');
  const old = page.lines ?? [];
  const height = page.height ?? 1000;
  return {
    ...page,
    lines: texts.map((value, i) => ({
      ...(old[i] ?? {
        original: '',
        confidence: 0,
        words: [],
        block: 0,
        paragraph: i,
        box: {
          x0: 0,
          y0: (i * height) / texts.length,
          x1: page.width ?? 1000,
          y1: ((i + 1) * height) / texts.length,
        },
      }),
      text: value,
      verified: old[i]?.text === value ? old[i].verified : undefined,
    })),
  };
}
