// Tipos de gifenc (https://github.com/mattdesl/gifenc, MIT), que no trae los suyos: solo lo que usa ReplayGif.tsx.
declare module 'gifenc' {
  export type Palette = number[][];
  type Format = 'rgb565' | 'rgb444' | 'rgba4444';
  export interface FrameOptions {
    palette?: Palette;
    /** ms (en el archivo van en centésimas) */
    delay?: number;
    /** -1 una vez, 0 siempre, >0 tantas veces */
    repeat?: number;
    transparent?: boolean;
    transparentIndex?: number;
    dispose?: number;
  }
  export interface Encoder {
    writeFrame(index: Uint8Array, width: number, height: number, opts?: FrameOptions): void;
    finish(): void;
    bytes(): Uint8Array;
  }
  export function GIFEncoder(opts?: { initialCapacity?: number; auto?: boolean }): Encoder;
  export function quantize(rgba: Uint8Array | Uint8ClampedArray, maxColors: number, opts?: { format?: Format }): Palette;
  export function applyPalette(rgba: Uint8Array | Uint8ClampedArray, palette: Palette, format?: Format): Uint8Array;
}
