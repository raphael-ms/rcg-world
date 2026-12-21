/**
 * The open world: Praça do Visconde (outdoors) plus one room per game.
 * Every map is an ASCII grid of 24 px tiles, so it can be edited by hand.
 * Run `pnpm test` after an edit: the tests check sizes, doors and spawns.
 *
 * Legend, walkable:  .  grass        =  stone path     f  flowers
 *                    @  spawn        d  door (enters the building above it)
 *                    _  floor        r  rug            e  exit to the plaza
 * Legend, solid:     h  hedge        T  tree           b  bench        l  lamp post
 *                    ~  water        F  fountain       M  mirror (change your look)
 *                    N  table tennis table (its two ends must stay walkable)
 *                    O R A  buildings: Orla's house, traffic control, Visconde arena
 *                    W  wall         G  the game (TV, control desk, arcade cabinet)
 *                    X  Christmas tree   s sofa   p plant   t table   k dog bed
 *                    K  screens      c  console   y  cone   v  vending machine   P trophies
 */

export const TILE = 24;

export type AreaId = "plaza" | "orla" | "traffic" | "arena";
export type GameId = "orla" | "traffic" | "battle";
export type Theme = "outdoor" | "house" | "control" | "arena";

export interface Area {
  id: AreaId;
  /** Shown on entering and above the door. */
  name: string;
  theme: Theme;
  rows: readonly string[];
  /** The game its `G` tiles launch. */
  game?: GameId;
}

export const AREAS: Record<AreaId, Area> = {
  plaza: {
    id: "plaza",
    name: "Praça do Visconde",
    theme: "outdoor",
    rows: [
      "hhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhh",
      "h......................................h",
      "h.T.........T.T..........TT..........T.h",
      "h..OOOOOOOO.....RRRRRRRR....AAAAAAAAAA.h",
      "h..OOOOOOOO.....RRRRRRRR....AAAAAAAAAA.h",
      "h..OOOOOOOO.....RRRRRRRR....AAAAAAAAAA.h",
      "h..OOOdOOOO.....RRRdRRRR....AAAAdAAAAA.h",
      "h.....==...........==...........==.....h",
      "h.l...==....l......==.....l.....==...l.h",
      "h======================================h",
      "h======================================h",
      "h............ll==========ll............h",
      "h....fff..b...=b========b=.....fff.....h",
      "h.T...........====~~~~====........T....h",
      "h........T....====~FF~====....T........h",
      "h...T.........====~FF~====........ff...h",
      "h....ff.......====~~~~====..T..........h",
      "h....ff....T..=b========b=......T...T..h",
      "h..T..........l==========l.............h",
      "h.......T..........==........T.........h",
      "h..................==.M..NNN........T..h",
      "h.....T.........ff.==....NNN.....T.....h",
      "h..........T.......@@..ff..b..~~~......h",
      "h.T....b...........==.........~~~....T.h",
      "h......................................h",
      "hhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhh",
    ],
  },
  orla: {
    id: "orla",
    name: "Casa da Orla",
    theme: "house",
    game: "orla",
    rows: [
      "WWWWWWWWWWWWWWW",
      "WWWWWWWWWWWWWWW",
      "W_X_GGG_____p_W",
      "W_____________W",
      "W_____________W",
      "W___rrrrr__tt_W",
      "W___rrrrr__tt_W",
      "W___rrrrr_____W",
      "W___sss_______W",
      "Wp___________kW",
      "WWWWWWWeWWWWWWW",
    ],
  },
  traffic: {
    id: "traffic",
    name: "Central de Tráfego",
    theme: "control",
    game: "traffic",
    rows: [
      "WWWWWWWWWWWWWWW",
      "WWWWWWWWWWWWWWW",
      "Wp_KKKKKKKKK_pW",
      "W_____________W",
      "W____GGGGG____W",
      "W_____________W",
      "W_cc_______cc_W",
      "W_____rrr_____W",
      "W_____________W",
      "W_y_________y_W",
      "WWWWWWWeWWWWWWW",
    ],
  },
  arena: {
    id: "arena",
    name: "Arena Visconde",
    theme: "arena",
    game: "battle",
    rows: [
      "WWWWWWWWWWWWWWWWW",
      "WWWWWWWWWWWWWWWWW",
      "W__G__G_P_G__G__W",
      "W_______________W",
      "W_______________W",
      "W_____rrrrr_____W",
      "W_____rrrrr_____W",
      "W_____rrrrr_____W",
      "W_______________W",
      "Wvv___________vvW",
      "WWWWWWWWeWWWWWWWW",
    ],
  },
};

export const AREA_IDS = Object.keys(AREAS) as AreaId[];

export function isAreaId(v: unknown): v is AreaId {
  return typeof v === "string" && v in AREAS;
}

/** The building letter on the plaza for each room. */
export const BUILDINGS: Record<Exclude<AreaId, "plaza">, string> = { orla: "O", traffic: "R", arena: "A" };

const WALKABLE = new Set([".", "=", "f", "@", "d", "_", "r", "e"]);

export const areaSize = (a: Area) => ({ width: a.rows[0]!.length, height: a.rows.length });

export function tileAt(a: Area, tx: number, ty: number): string {
  return a.rows[ty]?.[tx] ?? "h";
}

export function isSolid(a: Area, tx: number, ty: number): boolean {
  return !WALKABLE.has(tileAt(a, tx, ty));
}

export const tileCenter = (t: number) => t * TILE + TILE / 2;
export const toTile = (px: number) => Math.floor(px / TILE);

/** Positions are the player's feet. The body's collision box is the feet's footprint. */
export const FEET = { halfWidth: 7, height: 6 } as const;

export function collides(a: Area, x: number, y: number): boolean {
  const x0 = toTile(x - FEET.halfWidth);
  const x1 = toTile(x + FEET.halfWidth - 0.01);
  const y0 = toTile(y - FEET.height);
  const y1 = toTile(y - 0.01);
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) if (isSolid(a, tx, ty)) return true;
  return false;
}

/**
 * Move by (dx, dy), one axis at a time so the player slides along walls.
 * When blocked on one axis near a corner, nudge round it (corner assist).
 */
export function moveWithCollision(a: Area, x: number, y: number, dx: number, dy: number): { x: number; y: number } {
  let nx = x;
  let ny = y;
  if (dx !== 0) {
    if (!collides(a, nx + dx, ny)) nx += dx;
    else if (dy === 0) {
      const ay = assist(a, nx + dx, ny, "y", Math.abs(dx));
      if (ay !== null && !collides(a, nx, ay)) ny = ay;
    }
  }
  if (dy !== 0) {
    if (!collides(a, nx, ny + dy)) ny += dy;
    else if (dx === 0) {
      const ax = assist(a, nx, ny + dy, "x", Math.abs(dy));
      if (ax !== null && !collides(a, ax, ny)) nx = ax;
    }
  }
  return { x: nx, y: ny };
}

/** If shifting up to 8 px along `axis` frees the way, step that way by `step`. */
function assist(a: Area, x: number, y: number, axis: "x" | "y", step: number): number | null {
  const base = axis === "x" ? x : y;
  for (let off = 1; off <= 8; off++) {
    for (const s of [-1, 1]) {
      const px = axis === "x" ? x + s * off : x;
      const py = axis === "y" ? y + s * off : y;
      if (!collides(a, px, py)) return base + s * Math.min(step, off);
    }
  }
  return null;
}

export type Trigger = { kind: "door"; to: Exclude<AreaId, "plaza"> } | { kind: "exit" };

/** What the tile under the player's feet does when they step on it. */
export function triggerAt(a: Area, x: number, y: number): Trigger | null {
  const tx = toTile(x);
  const ty = toTile(y - 1);
  const c = tileAt(a, tx, ty);
  if (c === "e") return { kind: "exit" };
  if (c === "d") {
    const above = tileAt(a, tx, ty - 1);
    const to = (Object.keys(BUILDINGS) as Exclude<AreaId, "plaza">[]).find((k) => BUILDINGS[k] === above);
    if (to) return { kind: "door", to };
  }
  return null;
}

export type Interactable = { kind: "game"; game: GameId; tx: number; ty: number } | { kind: "mirror"; tx: number; ty: number } | { kind: "pong"; tx: number; ty: number };

/** The nearest game, mirror or table tennis table within reach of the feet, if any. */
export function interactableNear(a: Area, x: number, y: number, reach = TILE * 1.25): Interactable | null {
  const tx0 = toTile(x);
  const ty0 = toTile(y - FEET.height / 2);
  let best: Interactable | null = null;
  let bestD = Infinity;
  for (let ty = ty0 - 2; ty <= ty0 + 2; ty++) {
    for (let tx = tx0 - 2; tx <= tx0 + 2; tx++) {
      const c = tileAt(a, tx, ty);
      if (c !== "G" && c !== "M" && c !== "N") continue;
      // distance from the feet to the nearest edge of the tile
      const ex = Math.max(tx * TILE - x, 0, x - (tx + 1) * TILE);
      const ey = Math.max(ty * TILE - (y - FEET.height / 2), 0, y - FEET.height / 2 - (ty + 1) * TILE);
      const d = Math.hypot(ex, ey);
      if (d > reach || d >= bestD) continue;
      bestD = d;
      best = c === "M" ? { kind: "mirror", tx, ty } : c === "N" ? { kind: "pong", tx, ty } : a.game ? { kind: "game", game: a.game, tx, ty } : null;
    }
  }
  return best;
}

function find(a: Area, ch: string): { tx: number; ty: number }[] {
  const out: { tx: number; ty: number }[] = [];
  a.rows.forEach((row, ty) => [...row].forEach((c, tx) => c === ch && out.push({ tx, ty })));
  return out;
}

const feetOf = (tx: number, ty: number) => ({ x: tileCenter(tx), y: ty * TILE + TILE - 4 });

/**
 * Where a player appears in `area`. Coming out of a room puts them just below
 * that building's door; walking into a room puts them just inside its exit.
 */
export function spawnPoint(area: AreaId, from?: AreaId, salt = 0): { x: number; y: number } {
  const a = AREAS[area];
  if (area === "plaza") {
    if (from && from !== "plaza") {
      const letter = BUILDINGS[from];
      const door = find(a, "d").find((d) => tileAt(a, d.tx, d.ty - 1) === letter);
      if (door) return feetOf(door.tx, door.ty + 1);
    }
    const spawns = find(a, "@");
    const s = spawns[Math.abs(salt) % spawns.length]!;
    return feetOf(s.tx, s.ty);
  }
  const exit = find(a, "e")[0]!;
  return feetOf(exit.tx, exit.ty - 1);
}

/** Feet centre of a door or exit tile, for the server's "is the player at the door?" check. */
export function doorTiles(area: AreaId): { tx: number; ty: number; to: AreaId }[] {
  const a = AREAS[area];
  if (area === "plaza") {
    return find(a, "d").flatMap((d) => {
      const to = (Object.keys(BUILDINGS) as Exclude<AreaId, "plaza">[]).find((k) => BUILDINGS[k] === tileAt(a, d.tx, d.ty - 1));
      return to ? [{ ...d, to }] : [];
    });
  }
  return find(a, "e").map((d) => ({ ...d, to: "plaza" as AreaId }));
}

/** The area with the table tennis table, and the table's rectangle in px. */
export const PONG_AREA: AreaId = "plaza";
export const PONG_TABLE = (() => {
  const cells = find(AREAS[PONG_AREA], "N");
  const x0 = Math.min(...cells.map((c) => c.tx));
  const y0 = Math.min(...cells.map((c) => c.ty));
  const x1 = Math.max(...cells.map((c) => c.tx)) + 1;
  const y1 = Math.max(...cells.map((c) => c.ty)) + 1;
  return { x: x0 * TILE, y: y0 * TILE, w: (x1 - x0) * TILE, h: (y1 - y0) * TILE };
})();

/** Where a player stands at their end of the table; `along` is their racket's place on it, 0 to 1. */
export function pongStand(side: 0 | 1, along: number): { x: number; y: number; dir: "left" | "right" } {
  const t = PONG_TABLE;
  return { x: side === 0 ? t.x - 10 : t.x + t.w + 10, y: t.y + 9 + along * (t.h - 11), dir: side === 0 ? "right" : "left" };
}

/** Bounding rectangles of the plaza's buildings, in tiles, for drawing them. */
export function buildingRects(): { area: Exclude<AreaId, "plaza">; x: number; y: number; w: number; h: number }[] {
  const a = AREAS.plaza;
  return (Object.keys(BUILDINGS) as Exclude<AreaId, "plaza">[]).map((area) => {
    const letter = BUILDINGS[area];
    const cells = [...find(a, letter), ...find(a, "d").filter((d) => tileAt(a, d.tx, d.ty - 1) === letter)];
    const xs = cells.map((c) => c.tx);
    const ys = cells.map((c) => c.ty);
    const x = Math.min(...xs);
    const y = Math.min(...ys);
    return { area, x, y, w: Math.max(...xs) - x + 1, h: Math.max(...ys) - y + 1 };
  });
}
