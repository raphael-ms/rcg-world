import type Phaser from "phaser";
import { TILE, type Theme } from "@vb/world-shared";
import { Pix, registerSheet } from "./pix.ts";
import type { PalKey } from "./palette.ts";

/**
 * Placeholder art for the world, drawn in code: ground tiles, and one sprite per
 * object (a tree, a sofa, a whole building...). Objects are drawn with their
 * bottom edge on the bottom of their tiles, and may stick up above them.
 */

// ---------- ground tiles ----------

export const GROUND = [
  "grass0", "grass1", "grass2", "grass3", "path", "flowers0", "flowers1", "water", "hedge",
  "house-floor", "house-rug", "house-wall-top", "house-wall", "house-exit",
  "control-floor", "control-rug", "control-wall-top", "control-wall", "control-exit",
  "arena-floor", "arena-rug", "arena-wall-top", "arena-wall", "arena-exit",
] as const;
export type GroundKey = (typeof GROUND)[number];
export const groundFrame = (k: GroundKey) => GROUND.indexOf(k);

/** Deterministic noise per tile so the grass doesn't repeat visibly. */
export function hash2(x: number, y: number): number {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function speckle(p: Pix, seed: number, n: number, c: PalKey): void {
  for (let i = 0; i < n; i++) p.px(Math.floor(hash2(seed, i) * TILE), Math.floor(hash2(i, seed) * TILE), c);
}

function grass(v: number): Pix {
  const p = new Pix(TILE, TILE).rect(0, 0, TILE, TILE, "grass");
  speckle(p, 11 + v, 10, "grassDark");
  speckle(p, 37 + v, 6, "grassLight");
  if (v === 3) p.rect(8, 10, 1, 2, "grassDark").rect(10, 9, 1, 3, "grassDark").rect(12, 10, 1, 2, "grassDark");
  return p;
}

function path(): Pix {
  const p = new Pix(TILE, TILE).rect(0, 0, TILE, TILE, "stone");
  // cobbles: offset bricks
  for (let y = 0; y < TILE; y += 6) {
    p.rect(0, y + 5, TILE, 1, "stoneDark");
    const off = (y / 6) % 2 ? 6 : 0;
    for (let x = off; x < TILE; x += 12) p.rect(x, y, 1, 5, "stoneDark");
  }
  speckle(p, 5, 5, "stoneLight");
  return p;
}

function flowers(v: number): Pix {
  const p = grass(v + 1);
  const cols: PalKey[] = v ? ["pink", "white", "gold"] : ["red", "gold", "sky"];
  for (let i = 0; i < 7; i++) {
    const x = 2 + Math.floor(hash2(i, 90 + v) * 19);
    const y = 2 + Math.floor(hash2(90 + v, i) * 19);
    p.px(x, y + 1, "leafDark").px(x, y, cols[i % 3]!).px(x - 1, y, cols[i % 3]!).px(x + 1, y, cols[i % 3]!).px(x, y - 1, cols[i % 3]!);
  }
  return p;
}

function water(): Pix {
  const p = new Pix(TILE, TILE).rect(0, 0, TILE, TILE, "water");
  for (let i = 0; i < 4; i++) {
    const x = Math.floor(hash2(i, 3) * 18);
    const y = Math.floor(hash2(3, i) * 22);
    p.rect(x, y, 5, 1, "waterLight");
  }
  speckle(p, 8, 6, "waterDark");
  return p;
}

function hedge(): Pix {
  const p = new Pix(TILE, TILE).rect(0, 0, TILE, TILE, "leafDark");
  for (let i = 0; i < 14; i++) {
    const x = Math.floor(hash2(i, 21) * 22);
    const y = Math.floor(hash2(21, i) * 22);
    p.rect(x, y, 3, 2, i % 2 ? "leaf" : "leafLight");
  }
  return p;
}

const THEME_FLOOR: Record<Exclude<Theme, "outdoor">, { floor: PalKey; seam: PalKey; rug: PalKey; rugEdge: PalKey; top: PalKey; wall: PalKey; wallDark: PalKey; trim: PalKey }> = {
  house: { floor: "plank", seam: "plankDark", rug: "ruby", rugEdge: "gold", top: "plum", wall: "cream", wallDark: "tan", trim: "darkWood" },
  control: { floor: "tile", seam: "tileDark", rug: "navy", rugEdge: "sky", top: "darkGrey", wall: "concrete", wallDark: "concreteDark", trim: "darkGrey" },
  arena: { floor: "arena", seam: "arenaLight", rug: "plum", rugEdge: "neon", top: "navy", wall: "wall", wallDark: "wallDark", trim: "neon" },
};

function floor(theme: Exclude<Theme, "outdoor">): Pix {
  const t = THEME_FLOOR[theme];
  const p = new Pix(TILE, TILE).rect(0, 0, TILE, TILE, t.floor);
  if (theme === "house") {
    for (let y = 0; y < TILE; y += 6) p.rect(0, y + 5, TILE, 1, t.seam);
    p.rect(9, 0, 1, 6, t.seam).rect(17, 6, 1, 6, t.seam).rect(5, 12, 1, 6, t.seam).rect(20, 18, 1, 6, t.seam);
  } else if (theme === "control") {
    p.rect(0, 0, TILE, 1, t.seam).rect(0, 0, 1, TILE, t.seam).rect(12, 0, 1, TILE, t.seam).rect(0, 12, TILE, 1, t.seam);
  } else {
    p.rect(0, 0, TILE, 1, t.seam).rect(0, 0, 1, TILE, t.seam);
    p.px(12, 12, t.seam).px(6, 6, t.seam).px(18, 18, t.seam);
  }
  return p;
}

function rug(theme: Exclude<Theme, "outdoor">): Pix {
  const t = THEME_FLOOR[theme];
  const p = new Pix(TILE, TILE).rect(0, 0, TILE, TILE, t.rug);
  for (let i = 0; i < TILE; i += 4) p.px(i, 2, t.rugEdge).px(i + 2, 21, t.rugEdge);
  p.rect(10, 10, 4, 4, t.rugEdge).px(11, 11, t.rug).px(12, 12, t.rug);
  return p;
}

function wallTop(theme: Exclude<Theme, "outdoor">): Pix {
  const t = THEME_FLOOR[theme];
  return new Pix(TILE, TILE).rect(0, 0, TILE, TILE, t.top).rect(0, 0, TILE, 1, t.trim);
}

function wallFace(theme: Exclude<Theme, "outdoor">): Pix {
  const t = THEME_FLOOR[theme];
  const p = new Pix(TILE, TILE).rect(0, 0, TILE, TILE, t.wall);
  if (theme === "house") for (let x = 2; x < TILE; x += 6) p.rect(x, 0, 2, 19, t.wallDark);
  if (theme === "control") p.rect(0, 8, TILE, 1, t.wallDark).rect(11, 0, 1, 19, t.wallDark);
  if (theme === "arena") p.rect(0, 6, TILE, 2, "neon").rect(0, 8, TILE, 1, "plum");
  p.rect(0, 19, TILE, 5, t.trim).rect(0, 0, TILE, 2, t.top);
  return p;
}

function exitMat(theme: Exclude<Theme, "outdoor">): Pix {
  const p = floor(theme);
  p.rect(3, 6, 18, 14, "darkWood").rect(4, 7, 16, 12, theme === "arena" ? "neon" : "red");
  // a little arrow pointing out
  p.rect(11, 9, 2, 6, "white").rect(9, 13, 6, 1, "white").rect(10, 14, 4, 1, "white").px(11, 15, "white").px(12, 15, "white");
  return p;
}

export function buildGround(scene: Phaser.Scene): void {
  const themes = ["house", "control", "arena"] as const;
  const frames: Pix[] = [grass(0), grass(1), grass(2), grass(3), path(), flowers(0), flowers(1), water(), hedge()];
  for (const t of themes) frames.push(floor(t), rug(t), wallTop(t), wallFace(t), exitMat(t));
  registerSheet(scene, "ground", frames);
}

// ---------- objects ----------

function tree(): Pix {
  const p = new Pix(TILE, 44);
  p.rect(9, 30, 6, 13, "trunk").rect(9, 30, 2, 13, "darkWood");
  const blob = (cx: number, cy: number, r: number, c: PalKey) => {
    for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r) p.px(cx + x, cy + y, c);
  };
  blob(12, 18, 10, "leafDark");
  blob(11, 16, 9, "leaf");
  blob(8, 12, 4, "leafLight");
  blob(15, 21, 3, "leafDark");
  p.px(14, 10, "leafLight").px(6, 19, "leafLight");
  return p.outline();
}

function lamp(): Pix {
  const p = new Pix(TILE, 44);
  p.rect(9, 40, 6, 3, "darkGrey").rect(11, 10, 2, 30, "darkGrey");
  p.rect(7, 4, 10, 7, "darkGrey").rect(8, 5, 8, 5, "gold").rect(9, 6, 3, 2, "cream");
  p.rect(10, 2, 4, 2, "darkGrey");
  return p.outline();
}

function bench(): Pix {
  const p = new Pix(TILE, TILE);
  p.rect(2, 6, 20, 3, "plank").rect(2, 10, 20, 2, "plank").rect(2, 8, 20, 1, "plankDark");
  p.rect(1, 13, 22, 4, "plank").rect(1, 16, 22, 1, "plankDark");
  p.rect(3, 17, 2, 6, "darkGrey").rect(19, 17, 2, 6, "darkGrey").rect(3, 6, 2, 8, "darkGrey").rect(19, 6, 2, 8, "darkGrey");
  return p.outline();
}

function mirror(): Pix {
  const p = new Pix(TILE, 44);
  p.rect(4, 2, 16, 34, "darkWood").rect(6, 4, 12, 30, "sky");
  p.rect(7, 5, 2, 10, "white").rect(10, 5, 1, 5, "white").rect(6, 24, 12, 10, "waterLight");
  p.rect(9, 36, 6, 4, "darkWood").rect(5, 40, 14, 3, "darkWood");
  p.px(12, 0, "gold").px(11, 1, "gold").px(13, 1, "gold").px(12, 1, "white");
  return p.outline();
}

function fountain(): Pix {
  const p = new Pix(48, 60);
  // basin
  p.rect(4, 40, 40, 16, "stoneDark").rect(4, 38, 40, 4, "stone").rect(8, 42, 32, 6, "water");
  // column and bowl
  p.rect(20, 18, 8, 22, "stone").rect(21, 18, 2, 22, "stoneLight");
  p.rect(10, 14, 28, 6, "stone").rect(12, 15, 24, 3, "water");
  // spray
  p.rect(23, 2, 2, 12, "waterLight").rect(19, 5, 2, 8, "waterLight").rect(27, 5, 2, 8, "waterLight");
  p.px(16, 10, "waterLight").px(31, 10, "waterLight").px(14, 13, "waterLight").px(33, 13, "waterLight");
  return p.outline();
}

/** A building façade: w×h tiles plus a roof sticking up `roof` px. */
function building(area: "orla" | "traffic" | "arena", wTiles: number, hTiles: number, doorTx: number): Pix {
  const roof = area === "arena" ? 40 : 36;
  const W = wTiles * TILE;
  const H = hTiles * TILE + roof;
  const p = new Pix(W, H);
  const base = roof; // y where the walls start
  const doorX = doorTx * TILE;
  const window = (x: number, y: number, w: number, h: number, glass: PalKey, frame: PalKey) =>
    p.rect(x, y, w, h, frame).rect(x + 2, y + 2, w - 4, h - 4, glass).rect(x + 3, y + 3, 2, h - 8, "white");

  if (area === "orla") {
    // cream house with a red gable roof, snow and Christmas lights
    p.rect(4, base, W - 8, H - base, "cream").rect(4, H - 6, W - 8, 6, "tan");
    for (let y = 0; y < roof + 6; y++) {
      const inset = Math.max(0, Math.round((roof - y) * 1.6));
      p.rect(inset, y, W - inset * 2, 1, y % 6 === 5 ? "darkRed" : "red");
    }
    p.rect(0, 0, W, 3, null);
    for (let x = 30; x < W - 30; x++) p.px(x, 3 + ((x * 7) % 3 === 0 ? 1 : 0), "white");
    for (let x = 6; x < W - 6; x += 4) p.px(x, base + 7, (["red", "green", "gold", "sky"] as PalKey[])[(x / 4) % 4]!);
    p.rect(4, base + 6, W - 8, 1, "darkGrey");
    window(20, base + 18, 28, 26, "gold", "darkWood");
    window(W - 48, base + 18, 28, 26, "gold", "darkWood");
    window(W - 100, base + 18, 24, 26, "gold", "darkWood");
    // chimney
    p.rect(W - 50, 4, 12, 20, "brick").rect(W - 52, 2, 16, 4, "brickDark");
    // door with a wreath
    p.rect(doorX + 2, base + 30, 20, H - base - 30, "darkWood").rect(doorX + 4, base + 32, 16, H - base - 32, "wood");
    p.px(doorX + 17, base + 50, "gold");
    for (let a = 0; a < 16; a++) {
      const ang = (a / 16) * Math.PI * 2;
      p.px(doorX + 12 + Math.round(Math.cos(ang) * 5), base + 40 + Math.round(Math.sin(ang) * 5), a % 4 ? "green" : "red");
    }
  } else if (area === "traffic") {
    // concrete control centre with a big traffic light on the roof
    p.rect(0, base, W, H - base, "concrete").rect(0, base, W, 4, "concreteDark").rect(0, H - 5, W, 5, "concreteDark");
    for (let x = 8; x < W - 8; x += 32) window(x, base + 12, 26, 18, "sky", "darkGrey");
    for (let x = 8; x < W - 8; x += 32) if (Math.abs(x - doorX) > 20) window(x, base + 46, 26, 18, "sky", "darkGrey");
    // roof: parapet, antenna and the traffic light
    p.rect(4, base - 6, W - 8, 6, "concreteDark");
    p.rect(30, 2, 2, base - 8, "darkGrey").px(31, 0, "red").px(31, 1, "red");
    const lx = W - 64;
    p.rect(lx + 9, base - 12, 6, 12, "darkGrey");
    p.rect(lx, 0, 24, base - 10, "black");
    p.rect(lx + 6, 3, 12, 6, "red").rect(lx + 6, 11, 12, 6, "gold").rect(lx + 6, 19, 12, 6, "green");
    // glass door
    p.rect(doorX, base + 26, TILE, H - base - 26, "darkGrey").rect(doorX + 2, base + 28, 9, H - base - 28, "sky").rect(doorX + 13, base + 28, 9, H - base - 28, "sky");
    p.rect(doorX + 3, base + 30, 2, 20, "white");
  } else {
    // the arena: purple stands with neon arches and a bomb emblem
    p.rect(0, base, W, H - base, "wall").rect(0, H - 6, W, 6, "wallDark");
    for (let y = 8; y < roof; y++) {
      const inset = Math.max(0, Math.round((roof - y) * 0.6));
      p.rect(inset, y, W - inset * 2, 1, y % 4 === 0 ? "wallLight" : "wallDark");
    }
    p.rect(0, base - 3, W, 3, "neon");
    for (let x = 6; x < W - 6; x += 30) {
      if (Math.abs(x + 12 - doorX - 12) < 24) continue;
      p.rect(x, base + 20, 24, 40, "neon").rect(x + 2, base + 22, 20, 38, "navy");
      p.rect(x + 4, base + 26, 16, 2, "plum");
    }
    // bomb emblem over the door
    const cx = doorX + 12;
    const cy = base - 18;
    for (let y = -9; y <= 9; y++) for (let x = -9; x <= 9; x++) if (x * x + y * y <= 81) p.px(cx + x, cy + y, "black");
    p.rect(cx - 5, cy - 6, 3, 3, "grey").rect(cx + 6, cy - 13, 2, 5, "wood").rect(cx + 6, cy - 16, 3, 3, "gold").px(cx + 7, cy - 15, "white");
    // big doorway
    p.rect(doorX - 6, base + 18, TILE + 12, H - base - 18, "neon").rect(doorX - 4, base + 20, TILE + 8, H - base - 20, "black");
  }
  return p.outline();
}

function christmasTree(): Pix {
  const p = new Pix(TILE, 44);
  p.rect(9, 36, 6, 6, "trunk").rect(7, 40, 10, 3, "red");
  for (let layer = 0; layer < 3; layer++) {
    const top = 6 + layer * 9;
    for (let y = 0; y < 12; y++) {
      const half = Math.min(11, 2 + Math.floor(y * (0.6 + layer * 0.15)));
      p.rect(12 - half, top + y, half * 2, 1, y % 3 ? "green" : "darkGreen");
    }
  }
  [[8, 18], [15, 22], [10, 28], [17, 31], [6, 34], [13, 14]].forEach(([x, y], i) => p.px(x!, y!, (["red", "gold", "sky"] as PalKey[])[i % 3]!));
  p.rect(11, 2, 2, 4, "gold").rect(10, 3, 4, 2, "gold");
  return p.outline();
}

function tv(w: number): Pix {
  const p = new Pix(w, 44);
  p.rect(2, 30, w - 4, 13, "darkWood").rect(4, 32, w - 8, 3, "wood").rect(4, 37, w - 8, 3, "wood");
  const sx = 10;
  const sw = w - 20;
  p.rect(sx, 2, sw, 28, "black").rect(sx + 2, 4, sw - 4, 22, "navy");
  // Orla on the screen: a little white and chestnut dog
  const dx = sx + sw / 2 - 6;
  p.rect(dx, 14, 12, 6, "white").rect(dx + 8, 10, 6, 6, "white").rect(dx + 7, 10, 3, 5, "chestnut").rect(dx + 12, 12, 1, 1, "black");
  p.rect(dx + 1, 20, 2, 3, "white").rect(dx + 8, 20, 2, 3, "white").rect(dx - 2, 13, 3, 2, "chestnut");
  p.rect(sx + 4, 6, 3, 2, "gold").rect(sx + sw - 8, 7, 3, 2, "red");
  p.rect(sx + sw / 2 - 4, 26, 8, 4, "darkGrey");
  return p.outline();
}

function controlDesk(w: number): Pix {
  const p = new Pix(w, 40);
  p.rect(0, 24, w, 15, "darkGrey").rect(0, 22, w, 4, "concrete").rect(2, 30, w - 4, 1, "black");
  for (let x = 6; x < w - 20; x += 26) {
    p.rect(x, 2, 22, 18, "black").rect(x + 2, 4, 18, 14, "navy");
    // a city grid with cars
    p.rect(x + 2, 10, 18, 1, "grey").rect(x + 10, 4, 1, 14, "grey");
    p.px(x + 5, 10, "gold").px(x + 10, 7, "red").px(x + 15, 10, "screen").px(x + 10, 15, "sky");
    p.rect(x + 9, 20, 4, 2, "darkGrey");
  }
  // mini traffic light on the desk
  p.rect(w - 14, 2, 8, 20, "black").px(w - 11, 5, "red").px(w - 10, 5, "red").px(w - 11, 11, "gold").px(w - 10, 11, "gold").px(w - 11, 17, "green").px(w - 10, 17, "green");
  return p.outline();
}

function cabinet(): Pix {
  const p = new Pix(TILE, 46);
  p.rect(2, 4, 20, 41, "plum").rect(2, 4, 3, 41, "navy").rect(19, 4, 3, 41, "navy");
  p.rect(3, 2, 18, 6, "neon").rect(5, 3, 14, 3, "gold");
  p.rect(5, 10, 14, 12, "black").rect(6, 11, 12, 10, "screen");
  // a tiny bomb on the screen
  p.rect(10, 15, 4, 4, "black").px(13, 14, "gold");
  p.rect(4, 25, 16, 5, "darkGrey").rect(7, 23, 2, 3, "red").rect(12, 26, 2, 2, "gold").rect(15, 26, 2, 2, "sky");
  p.rect(6, 33, 12, 2, "neon");
  return p.outline();
}

function sofa(w: number): Pix {
  // seen from behind: it faces the TV
  const p = new Pix(w, 32);
  p.rect(0, 10, w, 20, "plum").rect(0, 6, 6, 24, "darkRed").rect(w - 6, 6, 6, 24, "darkRed");
  p.rect(6, 4, w - 12, 18, "ruby");
  for (let x = 6; x < w - 6; x += Math.floor((w - 12) / 3)) p.rect(x, 4, 1, 18, "darkRed");
  return p.outline();
}

function plant(): Pix {
  const p = new Pix(TILE, 34);
  p.rect(6, 22, 12, 10, "chestnut").rect(5, 22, 14, 3, "darkChestnut");
  const leaves: [number, number, number, number][] = [[11, 4, 2, 18], [5, 8, 6, 3], [13, 6, 6, 3], [3, 14, 8, 3], [13, 12, 8, 3], [7, 2, 3, 6], [15, 3, 3, 5]];
  leaves.forEach(([x, y, w, h], i) => p.rect(x, y, w, h, i % 2 ? "leaf" : "leafDark"));
  return p.outline();
}

function table(w: number, h: number): Pix {
  const p = new Pix(w, h + 6);
  p.rect(2, 6, w - 4, h - 16, "wood").rect(2, h - 10, w - 4, 4, "darkWood");
  p.rect(4, h - 6, 3, 10, "darkWood").rect(w - 7, h - 6, 3, 10, "darkWood");
  p.rect(10, 14, 5, 5, "white").rect(15, 15, 2, 2, "white").rect(w - 18, 18, 8, 6, "gold").rect(w - 17, 19, 6, 1, "cream");
  return p.outline();
}

function dogBed(): Pix {
  const p = new Pix(TILE, TILE);
  p.rect(2, 8, 20, 14, "red").rect(5, 10, 14, 9, "ruby").rect(2, 8, 20, 2, "darkRed");
  p.rect(8, 13, 8, 2, "white").rect(7, 12, 2, 4, "white").rect(15, 12, 2, 4, "white");
  return p.outline();
}

/** The table tennis table: its top sits 8 px above the tiles' top edge. Keep in step with PongTableView. */
function pongTable(w: number, h: number): Pix {
  const p = new Pix(w, h + 8);
  const top = h - 6;
  for (const x of [5, w - 9]) p.rect(x, top, 4, 13, "darkGrey");
  p.rect(1, 1, w - 2, top, "blue").rect(1, top + 1, w - 2, 3, "navy");
  p.rect(1, 1, w - 2, 1, "white").rect(1, top, w - 2, 1, "white").rect(1, 1, 1, top, "white").rect(w - 2, 1, 1, top, "white");
  for (let x = 2; x < w - 2; x += 2) p.px(x, 1 + top / 2, "sky");
  // the net, with its posts
  p.rect(w / 2 - 1, 0, 2, top + 3, "lightGrey").rect(w / 2 - 1, 0, 2, 2, "darkGrey").rect(w / 2 - 1, top + 2, 2, 2, "darkGrey");
  return p.outline();
}

/** The robot that plays whoever has no opponent, facing right. */
export function robot(): Pix {
  const p = new Pix(20, 30);
  p.rect(9, 1, 2, 4, "darkGrey").rect(8, 0, 4, 2, "red");
  p.rect(4, 5, 12, 9, "lightGrey").rect(8, 7, 8, 5, "navy").rect(10, 8, 1, 2, "screen").rect(13, 8, 1, 2, "screen");
  p.rect(5, 15, 10, 8, "grey").rect(7, 17, 3, 2, "gold").rect(15, 16, 4, 2, "darkGrey").rect(3, 16, 2, 5, "darkGrey");
  p.rect(5, 24, 10, 4, "darkGrey").rect(6, 25, 2, 2, "lightGrey").rect(12, 25, 2, 2, "lightGrey");
  return p.outline();
}

function screens(w: number): Pix {
  const p = new Pix(w, 30);
  for (let x = 2; x < w - 20; x += 24) {
    p.rect(x, 2, 22, 18, "black").rect(x + 2, 4, 18, 14, "darkGreen");
    for (let i = 0; i < 4; i++) p.px(x + 4 + Math.floor(hash2(x, i) * 14), 6 + Math.floor(hash2(i, x) * 10), "screen");
    p.rect(x + 2, 11, 18, 1, "green");
  }
  return p.outline();
}

function consoleDesk(w: number): Pix {
  const p = new Pix(w, 32);
  p.rect(0, 16, w, 15, "darkGrey").rect(0, 14, w, 3, "concrete");
  p.rect(6, 2, 16, 12, "black").rect(7, 3, 14, 9, "sky").rect(w - 22, 2, 16, 12, "black").rect(w - 21, 3, 14, 9, "screen");
  p.rect(8, 18, 12, 3, "lightGrey").rect(w - 20, 18, 12, 3, "lightGrey");
  return p.outline();
}

function cone(): Pix {
  const p = new Pix(TILE, TILE);
  p.rect(4, 19, 16, 3, "chestnut");
  for (let y = 4; y < 19; y++) {
    const half = 1 + Math.floor((y - 4) / 2.2);
    p.rect(12 - half, y, half * 2, 1, y > 9 && y < 13 ? "white" : "tan");
  }
  return p.outline();
}

function vending(w: number): Pix {
  const p = new Pix(w, 44);
  for (let x = 0; x < w; x += TILE) {
    p.rect(x + 1, 2, 22, 41, x ? "blue" : "red").rect(x + 4, 6, 12, 26, "black");
    for (let r = 0; r < 4; r++) p.rect(x + 5, 8 + r * 6, 10, 3, (["gold", "lime", "sky", "pink"] as PalKey[])[r]!);
    p.rect(x + 18, 10, 3, 6, "lightGrey").rect(x + 4, 35, 14, 4, "black");
  }
  return p.outline();
}

function trophies(): Pix {
  const p = new Pix(TILE, 44);
  p.rect(1, 6, 22, 37, "darkWood").rect(3, 8, 18, 33, "navy");
  for (const y of [18, 30, 41]) p.rect(3, y, 18, 2, "wood");
  const cup = (x: number, y: number, c: PalKey) => p.rect(x, y, 5, 4, c).rect(x + 2, y + 4, 1, 3, c).rect(x + 1, y + 7, 3, 1, c);
  cup(5, 10, "gold");
  cup(13, 10, "lightGrey");
  cup(9, 22, "chestnut");
  cup(5, 33, "gold");
  cup(14, 33, "gold");
  return p.outline();
}

/**
 * The sprite for a block of identical object tiles (`w`×`h` tiles), or null if
 * the tile has no object. Cached per (theme, char, size).
 */
export function objectTexture(scene: Phaser.Scene, theme: Theme, ch: string, w: number, h: number, doorTx = 0): string | null {
  const key = `obj-${theme}-${ch}-${w}x${h}-${doorTx}`;
  if (scene.textures.exists(key)) return key;
  const W = w * TILE;
  let pix: Pix | null = null;
  switch (ch) {
    case "T": pix = tree(); break;
    case "l": pix = lamp(); break;
    case "b": pix = bench(); break;
    case "M": pix = mirror(); break;
    case "F": pix = fountain(); break;
    case "O": pix = building("orla", w, h, doorTx); break;
    case "R": pix = building("traffic", w, h, doorTx); break;
    case "A": pix = building("arena", w, h, doorTx); break;
    case "X": pix = christmasTree(); break;
    case "G": pix = theme === "house" ? tv(W) : theme === "control" ? controlDesk(W) : cabinet(); break;
    case "s": pix = sofa(W); break;
    case "p": pix = plant(); break;
    case "t": pix = table(W, h * TILE); break;
    case "k": pix = dogBed(); break;
    case "K": pix = screens(W); break;
    case "N": pix = pongTable(W, h * TILE); break;
    case "c": pix = consoleDesk(W); break;
    case "y": pix = cone(); break;
    case "v": pix = vending(W); break;
    case "P": pix = trophies(); break;
    default: return null;
  }
  registerSheet(scene, key, [pix]);
  return key;
}

/** Tiles whose objects stand alone even when side by side (each tree is its own tree). */
export const SINGLE_TILE_OBJECTS = new Set(["T", "l", "b", "M", "p", "y", "k", "P", "X"]);
