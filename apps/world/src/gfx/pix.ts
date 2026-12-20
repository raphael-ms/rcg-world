import type Phaser from "phaser";
import { PAL, type PalKey } from "./palette.ts";

/** A tiny palette-indexed bitmap for drawing pixel art in code (after orla/src/gfx/pixels.ts). */
export class Pix {
  readonly w: number;
  readonly h: number;
  private data: (PalKey | null)[];

  constructor(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.data = new Array(w * h).fill(null);
  }

  get(x: number, y: number): PalKey | null {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return null;
    return this.data[y * this.w + x] ?? null;
  }

  px(x: number, y: number, c: PalKey | null): this {
    x = Math.round(x);
    y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return this;
    this.data[y * this.w + x] = c;
    return this;
  }

  rect(x: number, y: number, w: number, h: number, c: PalKey | null): this {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.px(x + i, y + j, c);
    return this;
  }

  /** Copy another bitmap in at (x, y), skipping its transparent pixels. */
  stamp(p: Pix, x: number, y: number): this {
    for (let j = 0; j < p.h; j++) for (let i = 0; i < p.w; i++) {
      const c = p.get(i, j);
      if (c) this.px(x + i, y + j, c);
    }
    return this;
  }

  /** Add a 1px outline around every opaque pixel (4-neighbour). */
  outline(c: PalKey = "outline"): this {
    const copy = this.data.slice();
    const at = (x: number, y: number) => x >= 0 && y >= 0 && x < this.w && y < this.h && copy[y * this.w + x] !== null;
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      if (copy[y * this.w + x] !== null) continue;
      if (at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1)) this.data[y * this.w + x] = c;
    }
    return this;
  }

  flipped(): Pix {
    const p = new Pix(this.w, this.h);
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) p.px(this.w - 1 - x, y, this.get(x, y));
    return p;
  }

  drawTo(ctx: CanvasRenderingContext2D, ox: number, oy: number): void {
    const img = ctx.createImageData(this.w, this.h);
    this.data.forEach((c, i) => {
      if (!c) return;
      const v = parseInt(PAL[c].slice(1), 16);
      img.data.set([(v >> 16) & 255, (v >> 8) & 255, v & 255, 255], i * 4);
    });
    ctx.putImageData(img, ox, oy);
  }
}

/** Register frames laid out in rows of `perRow` as a texture with frames named 0..n-1. */
export function registerSheet(scene: Phaser.Scene, key: string, frames: Pix[], perRow = frames.length): void {
  if (scene.textures.exists(key)) scene.textures.remove(key);
  const fw = frames[0]!.w;
  const fh = frames[0]!.h;
  const rows = Math.ceil(frames.length / perRow);
  const tex = scene.textures.createCanvas(key, fw * perRow, fh * rows);
  if (!tex) throw new Error(`could not create texture ${key}`);
  const ctx = tex.getContext();
  frames.forEach((f, i) => f.drawTo(ctx, (i % perRow) * fw, Math.floor(i / perRow) * fh));
  tex.refresh();
  frames.forEach((_, i) => tex.add(i, 0, (i % perRow) * fw, Math.floor(i / perRow) * fh, fw, fh));
}

/** Draw a bitmap to a fresh canvas at an integer scale (for DOM previews). */
export function toCanvas(p: Pix, scale = 1): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = p.w;
  c.height = p.h;
  p.drawTo(c.getContext("2d")!, 0, 0);
  if (scale === 1) return c;
  const big = document.createElement("canvas");
  big.width = p.w * scale;
  big.height = p.h * scale;
  const ctx = big.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(c, 0, 0, big.width, big.height);
  return big;
}
