/** A tiny pixel canvas on top of pngjs, for generating placeholder art. */
import { PNG } from "pngjs";

export type RGBA = [number, number, number, number];

export function hex(c: string, alpha = 255): RGBA {
  const n = parseInt(c.replace("#", ""), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, alpha];
}

export function shade(c: string, f: number): string {
  const [r, g, b] = hex(c);
  const m = (v: number) => Math.max(0, Math.min(255, Math.round(f < 0 ? v * (1 + f) : v + (255 - v) * f)));
  return "#" + [m(r), m(g), m(b)].map((v) => v.toString(16).padStart(2, "0")).join("");
}

export const OUTLINE = "#1a1220";

export class Canvas {
  readonly png: PNG;
  ox = 0;
  oy = 0;
  /** Clip rectangle of the current frame (absolute), so drawing never spills into a neighbour. */
  private clip = { x: 0, y: 0, w: Infinity, h: Infinity };

  constructor(readonly width: number, readonly height: number) {
    this.png = new PNG({ width, height });
    this.png.data.fill(0);
  }

  /** Draw into a 24x24 frame of a sheet with `columns` frames per row. */
  frame(index: number, columns: number, size = 24): this {
    this.ox = (index % columns) * size;
    this.oy = Math.floor(index / columns) * size;
    this.clip = { x: this.ox, y: this.oy, w: size, h: size };
    return this;
  }

  px(x: number, y: number, c: string | RGBA): void {
    const X = Math.round(x) + this.ox;
    const Y = Math.round(y) + this.oy;
    if (X < 0 || Y < 0 || X >= this.width || Y >= this.height) return;
    const k = this.clip;
    if (X < k.x || Y < k.y || X >= k.x + k.w || Y >= k.y + k.h) return;
    const [r, g, b, a] = typeof c === "string" ? hex(c) : c;
    const i = (Y * this.width + X) * 4;
    this.png.data[i] = r;
    this.png.data[i + 1] = g;
    this.png.data[i + 2] = b;
    this.png.data[i + 3] = a;
  }

  rect(x: number, y: number, w: number, h: number, c: string | RGBA): void {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.px(x + i, y + j, c);
  }

  box(x: number, y: number, w: number, h: number, fill: string, outline = OUTLINE): void {
    this.rect(x, y, w, h, outline);
    this.rect(x + 1, y + 1, w - 2, h - 2, fill);
  }

  /** Bevelled block: light top-left edge, dark bottom-right edge, outline. */
  bevel(x: number, y: number, w: number, h: number, fill: string, outline = OUTLINE): void {
    this.box(x, y, w, h, fill, outline);
    this.rect(x + 1, y + 1, w - 2, 1, shade(fill, 0.35));
    this.rect(x + 1, y + 1, 1, h - 2, shade(fill, 0.2));
    this.rect(x + 1, y + h - 2, w - 2, 1, shade(fill, -0.3));
    this.rect(x + w - 2, y + 1, 1, h - 2, shade(fill, -0.2));
  }

  circle(cx: number, cy: number, r: number, c: string | RGBA): void {
    for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r + r * 0.6) this.px(cx + x, cy + y, c);
  }

  disc(cx: number, cy: number, r: number, fill: string, outline = OUTLINE): void {
    this.circle(cx, cy, r + 1, outline);
    this.circle(cx, cy, r, fill);
  }

  line(x0: number, y0: number, x1: number, y1: number, c: string): void {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= n; i++) this.px(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, c);
  }

  /** Copy a rectangle from another canvas (absolute coordinates). */
  blitFrom(src: Canvas, sx: number, sy: number, w: number, h: number, dx: number, dy: number): void {
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const k = ((sy + j) * src.width + sx + i) * 4;
        const d = src.png.data;
        if (d[k + 3]! > 0) this.px(dx + i, dy + j, [d[k]!, d[k + 1]!, d[k + 2]!, d[k + 3]!]);
      }
  }

  encode(): Buffer {
    return PNG.sync.write(this.png);
  }
}
