declare module 'gifenc' {
  export function GIFEncoder(): {
    writeFrame(
      indices: Uint8Array,
      width: number,
      height: number,
      options: { palette: number[][]; delay: number; repeat: number },
    ): void;
    bytesView(): Uint8Array;
    bytes(): Uint8Array<ArrayBuffer>;
    finish(): void;
  };
  export function quantize(
    data: Uint8ClampedArray,
    n: number,
    opts: { format: 'rgb444' },
  ): number[][];
  export function applyPalette(
    data: Uint8ClampedArray,
    palette: number[][],
    format: 'rgb444',
  ): Uint8Array;
}
