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
  "church-floor", "church-rug", "church-wall-top", "church-wall", "church-exit",
  "party-floor", "party-rug", "party-wall-top", "party-wall", "party-exit",
  "court0", "court1", "fence",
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
  church: { floor: "stoneLight", seam: "stone", rug: "darkRed", rugEdge: "gold", top: "darkWood", wall: "white", wallDark: "cream", trim: "wood" },
  party: { floor: "navy", seam: "plum", rug: "neon", rugEdge: "gold", top: "plum", wall: "wallDark", wallDark: "plum", trim: "gold" },
};

function floor(theme: Exclude<Theme, "outdoor">): Pix {
  const t = THEME_FLOOR[theme];
  const p = new Pix(TILE, TILE).rect(0, 0, TILE, TILE, t.floor);
  if (theme === "house") {
    for (let y = 0; y < TILE; y += 6) p.rect(0, y + 5, TILE, 1, t.seam);
    p.rect(9, 0, 1, 6, t.seam).rect(17, 6, 1, 6, t.seam).rect(5, 12, 1, 6, t.seam).rect(20, 18, 1, 6, t.seam);
  } else if (theme === "control") {
    p.rect(0, 0, TILE, 1, t.seam).rect(0, 0, 1, TILE, t.seam).rect(12, 0, 1, TILE, t.seam).rect(0, 12, TILE, 1, t.seam);
  } else if (theme === "church") {
    // big stone slabs
    p.rect(0, 0, TILE, 1, t.seam).rect(0, 0, 1, TILE, t.seam).rect(0, 12, TILE, 1, t.seam).rect(12, 12, 1, 12, t.seam);
    speckle(p, 71, 4, "stone");
  } else if (theme === "party") {
    p.rect(0, 0, TILE, 1, t.seam).rect(0, 0, 1, TILE, t.seam);
    speckle(p, 44, 3, "neon");
  } else {
    p.rect(0, 0, TILE, 1, t.seam).rect(0, 0, 1, TILE, t.seam);
    p.px(12, 12, t.seam).px(6, 6, t.seam).px(18, 18, t.seam);
  }
  return p;
}

function rug(theme: Exclude<Theme, "outdoor">): Pix {
  const t = THEME_FLOOR[theme];
  if (theme === "party") {
    // the dance floor: lit squares
    const p = new Pix(TILE, TILE);
    const cols: PalKey[] = ["neon", "sky", "gold", "lime"];
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) p.rect(i * 12, j * 12, 12, 12, cols[(i + j * 2) % 4]!).rect(i * 12, j * 12, 12, 1, "white").rect(i * 12 + 11, j * 12, 1, 12, "plum").rect(i * 12, j * 12 + 11, 12, 1, "plum");
    return p;
  }
  if (theme === "church") {
    // the red runner down the aisle
    return new Pix(TILE, TILE).rect(0, 0, TILE, TILE, t.floor).rect(3, 0, 18, TILE, t.rug).rect(3, 0, 1, TILE, t.rugEdge).rect(20, 0, 1, TILE, t.rugEdge);
  }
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
  if (theme === "church") {
    // a tall stained-glass window on every tile of wall
    p.rect(8, 2, 8, 15, "darkWood").rect(9, 4, 6, 12, "sky").rect(9, 4, 3, 6, "gold").rect(12, 10, 3, 6, "ruby").rect(11, 3, 2, 1, "darkWood");
  }
  if (theme === "party") {
    // balloons and a garland
    for (let x = 0; x < TILE; x += 4) p.px(x, 3 + ((x / 4) % 2), (["gold", "neon", "sky", "lime"] as PalKey[])[(x / 4) % 4]!);
    p.rect(5, 8, 4, 5, "red").px(7, 13, "white").rect(14, 6, 4, 5, "sky").px(16, 11, "white");
  }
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
  const themes = ["house", "control", "arena", "church", "party"] as const;
  const frames: Pix[] = [grass(0), grass(1), grass(2), grass(3), path(), flowers(0), flowers(1), water(), hedge()];
  for (const t of themes) frames.push(floor(t), rug(t), wallTop(t), wallFace(t), exitMat(t));
  frames.push(court(0), court(1), fence());
  registerSheet(scene, "ground", frames);
}

function court(v: number): Pix {
  // mown stripes, two tiles wide
  return new Pix(TILE, TILE).rect(0, 0, TILE, TILE, v ? "grass" : "grassLight");
}

function fence(): Pix {
  // grass seen through a wire fence, with a post on each tile
  const p = grass(2);
  for (let i = 0; i < TILE; i += 3) for (let j = (i / 3) % 2; j < TILE; j += 3) p.px(i, j, "lightGrey");
  p.rect(10, 0, 4, TILE, "grey").rect(10, 0, 1, TILE, "lightGrey");
  return p;
}

// ---------- a tiny pixel font, for signs ----------

const GLYPHS: Record<string, string> = {
  A: "010101111101101", B: "110101110101110", C: "011100100100011", D: "110101101101110",
  E: "111100110100111", G: "011100101101011", I: "111010010010111", J: "001001001101010",
  L: "100100100100111", M: "101111111101101", O: "010101101101010", R: "110101110110101",
  S: "011100010001110", T: "111010010010010", U: "101101101101111", " ": "000000000000000",
};

/** Write `text` (capitals) at (x, y) in 3×5 letters, 1px apart; `~` over a letter makes Ã. Returns the width. */
function write(p: Pix | null, text: string, x: number, y: number, c: PalKey): number {
  let cx = x;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (ch === "~") {
      p?.rect(cx - 4, y - 2, 3, 1, c);
      continue;
    }
    const g = GLYPHS[ch] ?? GLYPHS[" "]!;
    if (p) for (let k = 0; k < 15; k++) if (g[k] === "1") p.px(cx + (k % 3), y + Math.floor(k / 3), c);
    cx += 4;
  }
  return cx - x - 1;
}

const textWidth = (text: string) => write(null, text, 0, 0, "white");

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

type BuildingId = "orla" | "traffic" | "arena" | "igreja" | "salao" | "lila";

/** A building façade: w×h tiles plus a roof sticking up `roof` px. */
function building(area: BuildingId, wTiles: number, hTiles: number, doorTx: number): Pix {
  const roof = area === "igreja" ? 64 : area === "arena" || area === "salao" ? 40 : 36;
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
  } else if (area === "igreja") {
    // a white chapel with a bell tower over the door, a cross on top
    const tx = doorX - 12;
    const tw = 48;
    p.rect(4, base, W - 8, H - base, "white").rect(4, H - 6, W - 8, 6, "stone");
    for (let y = 0; y < 26; y++) {
      const inset = Math.max(0, Math.round((26 - y) * 3.4));
      p.rect(inset + 2, base - 26 + y, W - 4 - inset * 2, 1, y % 5 === 4 ? "darkGrey" : "grey");
    }
    // tower
    p.rect(tx, 14, tw, base, "white").rect(tx, 14, 3, base, "cream");
    for (let y = 0; y < 12; y++) {
      const half = Math.round((y / 12) * (tw / 2 + 2));
      p.rect(tx + tw / 2 - half, 2 + y, half * 2, 1, "grey");
    }
    p.rect(tx + 14, 20, 20, 18, "darkWood").rect(tx + 16, 22, 16, 16, "navy");
    p.rect(tx + 19, 25, 10, 9, "gold").rect(tx + 23, 34, 2, 3, "gold"); // the bell
    p.rect(tx + 22, -8 + 8, 4, 10, "gold").rect(tx + 18, 3, 12, 3, "gold"); // cross
    // arched stained-glass windows
    for (const x of [16, W - 36]) {
      p.rect(x, base + 16, 20, 32, "darkWood").rect(x + 2, base + 18, 16, 28, "sky");
      p.rect(x + 2, base + 18, 8, 14, "gold").rect(x + 10, base + 32, 8, 14, "ruby").rect(x + 2, base + 32, 8, 14, "green");
      p.rect(x, base + 14, 20, 2, null).rect(x + 4, base + 14, 12, 2, "darkWood");
    }
    // wooden double door, arched
    p.rect(doorX - 4, base + 26, TILE + 8, H - base - 26, "darkWood").rect(doorX - 2, base + 30, TILE + 4, H - base - 30, "wood");
    p.rect(doorX + 11, base + 30, 2, H - base - 30, "darkWood").px(doorX + 9, base + 50, "gold").px(doorX + 14, base + 50, "gold");
  } else if (area === "salao") {
    // Salão do Marcão: a party hall with a lit marquee, string lights and a disco ball
    p.rect(0, base, W, H - base, "plum").rect(0, H - 6, W, 6, "navy");
    for (let x = 0; x < W; x += 8) p.rect(x, base, 4, H - base - 6, "wallDark");
    p.rect(0, base - 6, W, 6, "navy").rect(0, base - 7, W, 1, "neon");
    // string lights along the roof line
    for (let x = 4; x < W - 4; x += 6) p.px(x, base + 3 + (x % 12 === 4 ? 1 : 0), (["gold", "neon", "sky", "lime", "red"] as PalKey[])[(x / 6) % 5]!);
    // disco ball on the roof
    const bx = W - 40;
    p.rect(bx + 7, 0, 2, 10, "lightGrey");
    for (let y = -7; y <= 7; y++) for (let x = -7; x <= 7; x++) if (x * x + y * y <= 49) p.px(bx + 8 + x, 17 + y, (x + y) % 3 === 0 ? "white" : (x * y) % 2 ? "lightGrey" : "sky");
    // the marquee sign
    const text = "SALA~O DO MARCA~O";
    const tw = textWidth(text);
    const sx = Math.round(W / 2 - tw / 2) - 6;
    p.rect(sx, 6, tw + 12, 20, "gold").rect(sx + 2, 8, tw + 8, 16, "darkRed");
    for (let x = sx + 2; x < sx + tw + 10; x += 3) p.px(x, 7, "white").px(x, 24, "white");
    write(p, text, sx + 6, 14, "white");
    p.rect(sx + 6, 26, 2, base - 26, "darkGrey").rect(sx + tw + 4, 26, 2, base - 26, "darkGrey");
    // windows with party light, and music notes
    for (let x = 10; x < W - 20; x += 44) if (Math.abs(x + 12 - doorX - 12) > 30) p.rect(x, base + 18, 26, 22, "gold").rect(x + 2, base + 20, 22, 18, "neon").rect(x + 4, base + 22, 6, 6, "sky").rect(x + 14, base + 28, 6, 6, "lime");
    const note = (x: number, y: number) => p.rect(x, y, 3, 2, "white").rect(x + 2, y - 7, 1, 7, "white").rect(x + 2, y - 7, 3, 1, "white");
    note(8, base + 60);
    note(W - 16, base + 58);
    // double doors with a velvet rope
    p.rect(doorX - 6, base + 22, TILE + 12, H - base - 22, "gold").rect(doorX - 4, base + 24, TILE + 8, H - base - 24, "black");
    p.rect(doorX - 4, base + 24, TILE + 8, 3, "neon");
    p.rect(doorX - 12, H - 16, 2, 12, "gold").rect(doorX + TILE + 10, H - 16, 2, 12, "gold");
  } else if (area === "lila") {
    // Casa de Tia Lila: a small yellow house, clay roof, green shutters and plants
    p.rect(4, base, W - 8, H - base, "tan").rect(4, H - 6, W - 8, 6, "brickDark");
    p.rect(4, base, W - 8, 3, "cream");
    for (let y = 0; y < roof + 4; y++) {
      const inset = Math.max(0, Math.round((roof - y) * 1.9));
      p.rect(inset, y, W - inset * 2, 1, y % 4 === 3 ? "brickDark" : "brick");
    }
    for (let x = 6; x < W - 6; x += 8) for (let y = 12; y < roof; y += 4) if (p.get(x, y)) p.px(x, y, "darkChestnut");
    const win = (x: number) => {
      p.rect(x - 6, base + 16, 5, 22, "green").rect(x + 21, base + 16, 5, 22, "green");
      p.rect(x, base + 16, 20, 22, "darkWood").rect(x + 2, base + 18, 16, 18, "sky").rect(x + 9, base + 18, 2, 18, "darkWood");
      p.rect(x - 2, base + 38, 24, 5, "chestnut");
      for (let i = 0; i < 6; i++) p.px(x + i * 4, base + 36, i % 2 ? "red" : "pink").px(x + 1 + i * 4, base + 35, "leaf");
    };
    win(14);
    win(W - 34);
    // a lamp over the door (the building's name label sits above it)
    p.rect(doorX + 10, base + 18, 4, 5, "gold").rect(doorX + 9, base + 17, 6, 1, "darkWood");
    p.rect(doorX + 2, base + 26, 20, H - base - 26, "darkWood").rect(doorX + 4, base + 28, 16, H - base - 28, "green");
    p.px(doorX + 17, base + 48, "gold");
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

function pews(w: number): Pix {
  // church pews, seen from behind
  const p = new Pix(w, 30);
  p.rect(0, 8, w, 8, "darkWood").rect(0, 8, w, 2, "wood").rect(0, 18, w, 6, "wood").rect(0, 22, w, 2, "darkWood");
  p.rect(0, 6, 3, 22, "darkWood").rect(w - 3, 6, 3, 22, "darkWood");
  return p.outline();
}

function altar(w: number): Pix {
  const p = new Pix(w, 48);
  // a cross on the wall behind
  p.rect(w / 2 - 2, 0, 4, 22, "gold").rect(w / 2 - 9, 6, 18, 4, "gold");
  p.rect(4, 26, w - 8, 20, "white").rect(4, 24, w - 8, 3, "gold").rect(8, 30, w - 16, 12, "cream");
  p.rect(w / 2 - 6, 32, 12, 8, "gold").rect(w / 2 - 1, 33, 2, 6, "white").rect(w / 2 - 3, 35, 6, 2, "white");
  p.rect(10, 18, 8, 6, "white").rect(w - 18, 18, 8, 6, "white").rect(12, 14, 4, 4, "pink").rect(w - 16, 14, 4, 4, "pink"); // flowers
  return p.outline();
}

function candles(): Pix {
  const p = new Pix(TILE, 40);
  p.rect(10, 12, 4, 26, "gold").rect(6, 36, 12, 3, "gold").rect(4, 12, 16, 2, "gold");
  for (const x of [4, 11, 18]) p.rect(x, 4, 2, 8, "white").px(x, 2, "gold").px(x + 1, 3, "red");
  return p.outline();
}

function speaker(): Pix {
  const p = new Pix(TILE, 40);
  p.rect(3, 4, 18, 34, "black").rect(4, 5, 16, 32, "darkGrey");
  const cone = (cx: number, cy: number, r: number) => {
    for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r) p.px(cx + x, cy + y, x * x + y * y <= (r / 2) ** 2 ? "neon" : "black");
  };
  cone(12, 12, 4);
  cone(12, 27, 7);
  return p.outline();
}

function djBooth(w: number): Pix {
  const p = new Pix(w, 44);
  // LED panel on the wall, then the booth
  p.rect(6, 0, w - 12, 16, "black");
  for (let x = 8; x < w - 8; x += 3) p.rect(x, 14 - Math.round(2 + Math.abs(Math.sin(x * 0.7)) * 10), 2, Math.round(2 + Math.abs(Math.sin(x * 0.7)) * 10), x % 2 ? "neon" : "sky");
  p.rect(0, 24, w, 18, "plum").rect(0, 22, w, 4, "darkGrey").rect(0, 30, w, 2, "neon");
  // turntables and mixer
  const deck = (cx: number) => {
    for (let y = -5; y <= 5; y++) for (let x = -5; x <= 5; x++) if (x * x + y * y <= 25) p.px(cx + x, 20 + y, x * x + y * y <= 2 ? "gold" : "black");
  };
  deck(w / 2 - 22);
  deck(w / 2 + 22);
  p.rect(w / 2 - 8, 16, 16, 8, "darkGrey").px(w / 2 - 5, 18, "lime").px(w / 2, 19, "red").px(w / 2 + 4, 18, "sky");
  // "MARCÃO" on the front of the booth
  const tw = textWidth("MARCA~O");
  write(p, "MARCA~O", Math.round(w / 2 - tw / 2), 34, "gold");
  return p.outline();
}

function partyTable(): Pix {
  // a table of cake, coxinhas and guaraná
  const p = new Pix(TILE, 34);
  p.rect(1, 14, 22, 12, "white").rect(1, 24, 22, 2, "pink").rect(3, 26, 2, 6, "darkWood").rect(19, 26, 2, 6, "darkWood");
  p.rect(4, 7, 10, 7, "pink").rect(4, 7, 10, 2, "white").rect(8, 3, 2, 4, "white").px(8, 2, "gold");
  p.rect(16, 6, 4, 8, "darkGreen").rect(17, 4, 2, 2, "darkGreen").rect(16, 9, 4, 2, "red");
  p.px(5, 17, "tan").px(8, 18, "tan").px(12, 17, "tan").px(7, 16, "chestnut");
  return p.outline();
}

function juiceCounter(w: number): Pix {
  // Tia Lila's counter: the tap ("bica"), a jug of juice and glasses
  const p = new Pix(w, 46);
  p.rect(0, 24, w, 21, "wood").rect(0, 22, w, 4, "cream").rect(0, 32, w, 1, "darkWood");
  for (let x = 6; x < w; x += 18) p.rect(x, 34, 12, 8, "darkWood").px(x + 10, 38, "gold");
  // the tap on the wall, dripping
  p.rect(6, 4, 3, 10, "lightGrey").rect(6, 4, 10, 3, "lightGrey").rect(14, 7, 2, 4, "lightGrey").px(15, 13, "waterLight").px(15, 16, "waterLight");
  p.rect(4, 0, 4, 4, "red");
  // the jug: orange juice
  const jx = w / 2 - 6;
  p.rect(jx, 6, 12, 16, "white").rect(jx + 1, 10, 10, 11, "tan").rect(jx + 1, 10, 10, 2, "gold").rect(jx + 12, 9, 3, 8, "white").rect(jx - 1, 6, 4, 2, "white");
  // glasses
  for (const gx of [w - 28, w - 18]) p.rect(gx, 12, 7, 10, "white").rect(gx + 1, 15, 5, 6, "tan").rect(gx + 4, 9, 1, 6, "red");
  return p.outline();
}

function goalNet(h: number, right: boolean): Pix {
  // seen from the court: posts, crossbar and a net, opening towards the middle
  const H = h * TILE + 14;
  const p = new Pix(TILE, H);
  for (let y = 4; y < H - 2; y += 3) p.rect(2, y, 18, 1, "lightGrey");
  for (let x = 2; x < 20; x += 3) p.rect(x, 4, 1, H - 6, "lightGrey");
  const post = right ? 2 : 19;
  p.rect(post, 0, 3, H, "white").rect(2, 0, 20, 3, "white").rect(right ? 19 : 2, 2, 3, H - 2, "white");
  return right ? p.outline() : p.outline();
}

function ball(): Pix {
  const p = new Pix(10, 10);
  for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) if (x * x + y * y <= 17) p.px(5 + x, 5 + y, "white");
  p.rect(4, 4, 2, 2, "black").px(2, 2, "black").px(7, 2, "black").px(2, 7, "black").px(7, 7, "black").px(5, 1, "black");
  return p.outline();
}

/** The football: one small sprite. */
export function ballTexture(scene: Phaser.Scene): string {
  if (!scene.textures.exists("ball")) registerSheet(scene, "ball", [ball()]);
  return "ball";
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
    case "I": pix = building("igreja", w, h, doorTx); break;
    case "S": pix = building("salao", w, h, doorTx); break;
    case "L": pix = building("lila", w, h, doorTx); break;
    case "n": pix = pews(W); break;
    case "a": pix = altar(W); break;
    case "j": pix = candles(); break;
    case "q": pix = speaker(); break;
    case "u": pix = djBooth(W); break;
    case "g": pix = partyTable(); break;
    case "J": pix = juiceCounter(W); break;
    case "Y": pix = goalNet(h, doorTx === 1); break;
    case "X": pix = christmasTree(); break;
    case "G": pix = theme === "house" ? tv(W) : theme === "control" ? controlDesk(W) : cabinet(); break;
    case "s": pix = sofa(W); break;
    case "p": pix = plant(); break;
    case "t": pix = table(W, h * TILE); break;
    case "k": pix = dogBed(); break;
    case "K": pix = screens(W); break;
    case "Z": pix = pongTable(W, h * TILE); break;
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
export const SINGLE_TILE_OBJECTS = new Set(["T", "l", "b", "M", "p", "y", "k", "P", "X", "j", "q", "g"]);
