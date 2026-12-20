/**
 * Generates the placeholder art that is not character sprites: one tile set per arena and
 * a shared effects sheet (bombs, blasts, items, falling block). Everything is drawn here in
 * code, in the game's own style, so it can be redrawn by hand later.
 * Output: apps/client/public/assets/gen/tiles-<arena>.png and fx.png
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { ARENAS, FX, ITEM_KINDS, TILESET, type ArenaDef, type ItemKind } from "../packages/data/src/index.ts";
import { Canvas, OUTLINE, shade } from "./pixel.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = join(root, "apps/client/public/assets/gen");
const S = 24;

type Drawer = (c: Canvas, a: ArenaDef) => void;

// ---------- floors ----------

function floor(c: Canvas, a: ArenaDef, alt: boolean): void {
  const base = alt ? a.palette.floorAlt : a.palette.floor;
  c.rect(0, 0, S, S, base);
  const line = shade(base, -0.12);
  switch (a.id) {
    case "quadra": // court paint lines on alternating tiles
      c.rect(0, 0, S, 1, shade(base, -0.08));
      if (alt) c.rect(0, 11, S, 1, shade(a.palette.accent, -0.1));
      break;
    case "extra": // asphalt grit and parking stripes
      for (let i = 0; i < 14; i++) c.px((i * 7 + (alt ? 3 : 0)) % S, (i * 11) % S, shade(base, 0.12));
      if (alt) c.rect(11, 2, 2, 8, a.palette.accent);
      break;
    case "rodo": // paving stones
      c.rect(0, 11, S, 1, line);
      c.rect(alt ? 6 : 17, 0, 1, 11, line);
      c.rect(alt ? 17 : 6, 12, 1, 12, line);
      break;
    default: // school and shop floor tiles
      c.rect(0, 0, S, 1, line);
      c.rect(0, 0, 1, S, line);
      c.px(3, 3, shade(base, 0.15));
      c.px(15, 9, shade(base, 0.15));
  }
}

function border(c: Canvas, a: ArenaDef): void {
  const b = a.palette.border;
  c.rect(0, 0, S, S, shade(b, -0.25));
  for (let row = 0; row < 3; row++) {
    const y = row * 8;
    const off = row % 2 ? 6 : 0;
    for (let x = -off; x < S; x += 12) c.bevel(x, y, 12, 8, b, shade(b, -0.5));
  }
}

// ---------- hard blocks ----------

/** Raised block: top face plus a darker front face, the classic top-down look. */
function raised(c: Canvas, fill: string, front = 6): void {
  c.rect(0, 0, S, S, OUTLINE);
  c.rect(1, 1, S - 2, S - 2 - front, fill);
  c.rect(1, 1, S - 2, 1, shade(fill, 0.35));
  c.rect(1, S - 1 - front, S - 2, front, shade(fill, -0.3));
  c.rect(1, S - 1 - front, S - 2, 1, OUTLINE);
}

const HARD: Record<string, Drawer> = {
  lockers(c, a) {
    raised(c, a.palette.hard);
    c.rect(11, 2, 1, 14, OUTLINE);
    for (const x of [3, 14]) for (let y = 4; y < 9; y += 2) c.rect(x, y, 6, 1, shade(a.palette.hard, -0.25));
    c.rect(8, 11, 2, 3, a.palette.hardLight);
    c.rect(13, 11, 2, 3, a.palette.hardLight);
  },
  goalpost(c, a) {
    floor(c, a, false);
    c.rect(2, 3, S - 4, S - 6, OUTLINE);
    c.rect(3, 4, S - 6, S - 8, shade(a.palette.floor, -0.2));
    for (let i = 4; i < S - 4; i += 3) {
      c.rect(i, 4, 1, S - 8, shade(a.palette.hard, -0.25));
      c.rect(3, i, S - 6, 1, shade(a.palette.hard, -0.25));
    }
    c.rect(2, 3, 3, S - 6, a.palette.hard);
    c.rect(S - 5, 3, 3, S - 6, a.palette.hard);
    c.rect(2, 3, S - 4, 3, a.palette.hardLight);
  },
  wall(c, a) {
    raised(c, a.palette.hard, 8);
    const m = shade(a.palette.hard, -0.15);
    for (let y = 16; y < 23; y += 3) c.rect(1, y, S - 2, 1, m);
    c.rect(1, 1, S - 2, 3, a.palette.accent);
  },
  tree(c, a) {
    floor(c, a, false);
    c.rect(10, 15, 4, 7, OUTLINE);
    c.rect(11, 15, 2, 6, "#6b4226");
    c.disc(12, 10, 9, a.palette.hard);
    c.circle(9, 7, 4, a.palette.hardLight);
    c.px(15, 12, shade(a.palette.hard, -0.3));
    c.px(7, 13, shade(a.palette.hard, -0.3));
    c.rect(4, 21, 16, 2, [0, 0, 0, 64]);
  },
  shelf(c, a) {
    raised(c, a.palette.hard, 4);
    const goods = ["#e65a4a", "#f2c230", "#4ccb5a", "#f4f0e0", "#36c6e0"];
    for (let row = 0; row < 3; row++) {
      c.rect(2, 3 + row * 6, S - 4, 1, shade(a.palette.hard, -0.35));
      for (let i = 0; i < 5; i++) c.rect(3 + i * 4, 4 + row * 6, 3, 4, goods[(i + row * 2) % goods.length]!);
    }
  },
  car(c, a) {
    floor(c, a, true);
    c.box(3, 1, 18, 22, a.palette.hard);
    c.rect(5, 5, 14, 4, "#9ad0e6");
    c.rect(5, 16, 14, 3, "#7fb3c9");
    c.rect(4, 2, 16, 2, a.palette.hardLight);
    c.rect(2, 4, 1, 4, OUTLINE);
    c.rect(21, 4, 1, 4, OUTLINE);
    c.rect(2, 16, 1, 4, OUTLINE);
    c.rect(21, 16, 1, 4, OUTLINE);
  },
};

// ---------- soft blocks ----------

const SOFT: Record<string, Drawer> = {
  desk(c, a) {
    floor(c, a, false);
    c.box(4, 15, 3, 7, "#5a3a22");
    c.box(17, 15, 3, 7, "#5a3a22");
    raised(c, a.palette.soft, 5);
    c.rect(4, 5, 7, 5, "#f4f0e0");
    c.rect(5, 6, 5, 1, "#8a8a9a");
    c.rect(5, 8, 4, 1, "#8a8a9a");
    c.rect(15, 4, 1, 7, "#3f6fb5");
  },
  cone(c, a) {
    floor(c, a, false);
    c.box(3, 18, 18, 4, a.palette.soft);
    for (let y = 3; y < 19; y++) {
      const w = 2 + Math.floor((y - 3) * 0.55);
      c.rect(12 - w - 1, y, w * 2 + 2, 1, OUTLINE);
      c.rect(12 - w, y, w * 2, 1, a.palette.soft);
    }
    c.rect(8, 9, 8, 2, "#f4f0e0");
    c.rect(7, 14, 10, 2, "#f4f0e0");
    c.rect(10, 4, 2, 12, a.palette.softLight);
  },
  books(c, a) {
    floor(c, a, false);
    const colors = ["#b03a3a", "#3f6fb5", "#4ccb5a", "#e2c044", "#8a5a34"];
    for (let i = 0; i < 5; i++) {
      const y = 18 - i * 4;
      const x = 2 + ((i * 3) % 4);
      c.box(x, y, 18, 5, colors[i]!);
      c.rect(x + 1, y + 1, 16, 1, shade(colors[i]!, 0.3));
      c.rect(x + 15, y + 1, 2, 3, "#f4f0e0");
    }
  },
  bush(c, a) {
    floor(c, a, false);
    c.disc(7, 13, 6, a.palette.soft);
    c.disc(17, 13, 6, a.palette.soft);
    c.disc(12, 9, 7, a.palette.soft);
    c.circle(10, 7, 3, a.palette.softLight);
    c.circle(16, 11, 2, a.palette.softLight);
    for (const [x, y] of [[6, 15], [12, 16], [18, 15], [14, 6]]) c.px(x!, y!, a.palette.accent);
  },
  crate(c, a) {
    floor(c, a, false);
    raised(c, a.palette.soft, 6);
    c.line(2, 2, 21, 16, shade(a.palette.soft, -0.3));
    c.rect(2, 9, 20, 1, shade(a.palette.soft, -0.3));
    const produce = ["#e65a4a", "#f2a23a", "#5fb04a"];
    for (let i = 0; i < 6; i++) c.disc(4 + (i % 3) * 7, 4 + Math.floor(i / 3) * 6, 2, produce[i % 3]!);
  },
  trolley(c, a) {
    floor(c, a, true);
    c.box(3, 4, 18, 13, a.palette.soft);
    for (let x = 5; x < 20; x += 3) c.rect(x, 5, 1, 11, shade(a.palette.soft, -0.35));
    for (let y = 7; y < 16; y += 3) c.rect(4, y, 16, 1, shade(a.palette.soft, -0.35));
    c.rect(3, 2, 18, 2, OUTLINE);
    c.disc(6, 20, 1, "#333");
    c.disc(18, 20, 1, "#333");
  },
};

function breaking(c: Canvas, a: ArenaDef, f: number): void {
  if (f === 0) {
    // The block cracks before it bursts.
    SOFT[a.look.soft]!(c, a);
    c.line(5, 3, 11, 11, OUTLINE);
    c.line(11, 11, 8, 19, OUTLINE);
    c.line(11, 11, 19, 8, OUTLINE);
    c.line(19, 8, 21, 15, OUTLINE);
    return;
  }
  floor(c, a, false);
  // Fragments flying outwards, getting smaller and fainter.
  const spread = 1 + f * 3;
  const size = 9 - f * 2;
  const pieces = [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, -1.3], [1.3, 0]];
  for (const [dx, dy] of pieces) {
    const x = 12 + dx! * spread - size / 2;
    const y = 12 + dy! * spread - size / 2;
    if (size > 1) c.box(x, y, size, size, f % 2 ? a.palette.softLight : a.palette.soft);
  }
  if (f >= 1) for (let i = 0; i < 4 + f * 2; i++) c.px((i * 7 + f * 5) % S, (i * 5 + f * 3) % S, [255, 255, 255, 160]);
}

// ---------- gimmick objects ----------

function gimmicks(c: Canvas, a: ArenaDef): void {
  const g = TILESET.gimmick;
  switch (a.gimmick) {
    case "ball":
      c.frame(g[0], TILESET.columns);
      c.disc(12, 12, 8, "#f4f4f4");
      for (const [x, y] of [[12, 12], [8, 8], [16, 9], [9, 16], [16, 16]]) c.circle(x!, y!, x === 12 ? 2 : 1, "#202020");
      c.circle(9, 9, 1, "#ffffff");
      break;
    case "doors":
      c.frame(g[0], TILESET.columns); // closed
      raised(c, "#8a5a34", 6);
      c.rect(11, 2, 2, 14, OUTLINE);
      c.rect(8, 8, 2, 2, "#f2c230");
      c.rect(14, 8, 2, 2, "#f2c230");
      c.frame(g[1], TILESET.columns); // open
      floor(c, a, false);
      c.box(0, 2, 4, 20, "#8a5a34");
      c.box(20, 2, 4, 20, "#8a5a34");
      break;
    case "warps":
      c.frame(g[0], TILESET.columns);
      floor(c, a, true);
      c.rect(2, 2, 20, 20, a.palette.accent);
      c.rect(4, 4, 16, 16, shade(a.palette.accent, -0.35));
      c.box(9, 3, 6, 8, "#3f6fb5");
      c.rect(10, 5, 4, 1, "#ffffff");
      c.rect(10, 7, 4, 1, "#ffffff");
      c.rect(11, 11, 2, 9, OUTLINE);
      c.frame(g[1], TILESET.columns); // active glow
      floor(c, a, true);
      c.rect(1, 1, 22, 22, "#fff3a0");
      c.rect(3, 3, 18, 18, a.palette.accent);
      c.box(9, 3, 6, 8, "#3f6fb5");
      break;
    case "carts":
      c.frame(g[0], TILESET.columns);
      c.box(3, 5, 18, 13, "#c8ccd4");
      for (let x = 5; x < 20; x += 3) c.rect(x, 6, 1, 11, "#7c828c");
      c.rect(1, 5, 2, 9, OUTLINE);
      c.disc(6, 20, 2, "#333333");
      c.disc(18, 20, 2, "#333333");
      break;
    case "car":
      c.frame(g[0], TILESET.columns); // moving car, facing right
      c.box(1, 4, 22, 16, "#3b6cf0");
      c.rect(14, 6, 5, 12, "#9ad0e6");
      c.rect(4, 6, 3, 12, "#7fb3c9");
      c.rect(21, 5, 1, 3, "#fff3a0");
      c.rect(21, 16, 1, 3, "#fff3a0");
      break;
    default:
      break;
  }
  c.frame(TILESET.shadow, TILESET.columns);
  for (let y = 16; y < 23; y++) for (let x = 3; x < 21; x++) {
    const nx = (x - 12) / 9;
    const ny = (y - 19.5) / 3.5;
    if (nx * nx + ny * ny <= 1) c.px(x, y, [0, 0, 0, 90]);
  }
}

export function arenaSheet(a: ArenaDef): Canvas {
  const rows = Math.ceil(TILESET.count / TILESET.columns);
  const c = new Canvas(TILESET.columns * S, rows * S);
  const at = (i: number) => c.frame(i, TILESET.columns);
  floor(at(TILESET.floor), a, false);
  floor(at(TILESET.floorAlt), a, true);
  border(at(TILESET.border), a);
  HARD[a.look.hard]!(at(TILESET.hard), a);
  SOFT[a.look.soft]!(at(TILESET.soft), a);
  TILESET.softBreaking.forEach((i, f) => breaking(at(i), a, f));
  gimmicks(c, a);
  return c;
}

// ---------- effects ----------

const FIRE = ["#d8321c", "#ff8a1f", "#ffd84a", "#fff8e0"];

function bomb(c: Canvas, f: number): void {
  const r = [7, 8, 7][f]!;
  c.circle(12, 21, 7, [0, 0, 0, 70]);
  c.disc(12, 14, r, "#2a2438");
  c.circle(12 - 3, 14 - 3, 2, "#6a6290");
  c.px(12 - 4, 14 - 2, "#9a92c0");
  c.rect(11, 14 - r - 3, 3, 3, OUTLINE);
  c.rect(12, 14 - r - 4, 1, 2, "#c8a060");
  c.px(13, 14 - r - 5, f === 1 ? "#ffd84a" : "#ff8a1f");
  c.px(14, 14 - r - 6, f === 1 ? "#ffffff" : "#ffd84a");
}

function fireBand(c: Canvas, horizontal: boolean, f: number, from: number, to: number): void {
  const widths = [18, 14, 10, 5];
  const w = widths[f]!;
  for (let layer = 0; layer < 4; layer++) {
    const lw = Math.max(1, w - layer * Math.ceil(w / 4));
    const off = Math.floor((S - lw) / 2);
    const color = FIRE[Math.min(3, layer + Math.floor(f / 2))]!;
    if (horizontal) c.rect(from, off, to - from, lw, color);
    else c.rect(off, from, lw, to - from, color);
  }
}

function fireBall(c: Canvas, f: number, r: number): void {
  for (let layer = 0; layer < 4; layer++) c.circle(12, 12, Math.max(1, r - layer * Math.ceil(r / 4)), FIRE[Math.min(3, layer + Math.floor(f / 2))]!);
}

function blastPart(c: Canvas, part: keyof typeof FX.blast, f: number): void {
  const capR = [8, 6, 5, 2][f]!;
  switch (part) {
    case "center":
      fireBand(c, true, f, 0, S);
      fireBand(c, false, f, 0, S);
      fireBall(c, f, [11, 9, 7, 3][f]!);
      break;
    case "h":
      fireBand(c, true, f, 0, S);
      break;
    case "v":
      fireBand(c, false, f, 0, S);
      break;
    case "left":
      fireBand(c, true, f, 8, S);
      c.ox += -3;
      fireBall(c, f, capR);
      break;
    case "right":
      fireBand(c, true, f, 0, 16);
      c.ox += 3;
      fireBall(c, f, capR);
      break;
    case "up":
      fireBand(c, false, f, 8, S);
      c.oy += -3;
      fireBall(c, f, capR);
      break;
    case "down":
      fireBand(c, false, f, 0, 16);
      c.oy += 3;
      fireBall(c, f, capR);
      break;
  }
}

const ITEM_COLORS: Record<ItemKind, string> = {
  bombUp: "#3b6cf0",
  fireUp: "#e5483e",
  speedUp: "#4ccb5a",
  fullFire: "#f08a2c",
  kick: "#36c6e0",
  glove: "#a160e8",
  curse: "#4a3a5a",
};

function itemIcon(c: Canvas, kind: ItemKind): void {
  const flame = (x: number, y: number, s: number) => {
    c.disc(x, y + 2 * s, 3 * s, "#ff8a1f");
    c.circle(x, y + 2 * s, 2 * s, "#ffd84a");
    c.rect(x - s, y - 2 * s, 2 * s, 3 * s, "#ff8a1f");
    c.px(x, y - 3 * s, "#ff8a1f");
  };
  switch (kind) {
    case "bombUp":
      c.disc(12, 13, 5, "#2a2438");
      c.px(10, 11, "#9a92c0");
      c.rect(12, 6, 1, 3, "#c8a060");
      c.px(13, 5, "#ffd84a");
      break;
    case "fireUp":
      flame(12, 10, 1);
      break;
    case "fullFire":
      flame(12, 9, 1);
      c.rect(6, 18, 12, 2, "#ffd84a");
      c.rect(16, 4, 3, 1, "#ffffff");
      c.rect(17, 3, 1, 3, "#ffffff");
      break;
    case "speedUp":
      c.box(6, 12, 12, 6, "#f4f0e0");
      c.box(6, 8, 6, 6, "#f4f0e0");
      c.rect(6, 17, 12, 1, "#e5483e");
      c.rect(2, 10, 3, 1, "#ffffff");
      c.rect(1, 13, 4, 1, "#ffffff");
      break;
    case "kick":
      c.box(8, 5, 6, 10, "#8a5a34");
      c.box(8, 13, 11, 6, "#8a5a34");
      c.rect(9, 17, 9, 1, "#5a3a22");
      break;
    case "glove":
      c.box(7, 8, 11, 10, "#f4f0e0");
      for (let i = 0; i < 4; i++) c.box(7 + i * 3, 4, 3, 6, "#f4f0e0");
      c.box(4, 10, 4, 4, "#f4f0e0");
      c.rect(7, 17, 11, 2, "#e5483e");
      break;
    case "curse":
      c.disc(12, 11, 6, "#e8e4f0");
      c.rect(9, 10, 2, 3, OUTLINE);
      c.rect(14, 10, 2, 3, OUTLINE);
      c.rect(10, 16, 5, 3, "#e8e4f0");
      c.px(11, 17, OUTLINE);
      c.px(13, 17, OUTLINE);
      break;
  }
}

export function fxSheet(): Canvas {
  const rows = Math.ceil(FX.count / FX.columns);
  const c = new Canvas(FX.columns * S, rows * S);
  const at = (i: number) => c.frame(i, FX.columns);
  FX.bomb.forEach((i, f) => bomb(at(i), f));
  for (const part of Object.keys(FX.blast) as (keyof typeof FX.blast)[]) FX.blast[part].forEach((i, f) => blastPart(at(i), part, f));
  ITEM_KINDS.forEach((kind, k) => {
    for (let blink = 0; blink < 2; blink++) {
      at(FX.itemBase + k * 2 + blink);
      const bg = blink ? shade(ITEM_COLORS[kind], 0.35) : ITEM_COLORS[kind];
      c.rect(2, 2, 20, 20, OUTLINE);
      c.rect(3, 3, 18, 18, bg);
      c.rect(3, 3, 18, 1, shade(bg, 0.4));
      c.rect(3, 20, 18, 1, shade(bg, -0.35));
      itemIcon(c, kind);
    }
  });
  at(FX.fallingBlock);
  raised(c, "#7a7488", 6);
  c.rect(4, 5, 4, 3, "#9a94a8");
  c.rect(14, 9, 5, 3, "#5a5468");
  at(FX.fallingShadow);
  c.circle(12, 13, 9, [0, 0, 0, 110]);
  return c;
}

function main() {
  mkdirSync(outDir, { recursive: true });
  for (const a of ARENAS) writeFileSync(join(outDir, `tiles-${a.id}.png`), arenaSheet(a).encode());
  writeFileSync(join(outDir, "fx.png"), fxSheet().encode());
  console.log(`tiles: ${ARENAS.length} arena sets + fx -> ${outDir}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
