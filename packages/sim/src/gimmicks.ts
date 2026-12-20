import { BALANCE, arenaById } from "@vb/data";
import { GRID_SIZE, HALF_TILE, TILE_SUB, bombAt, cellAt, center, tileOf, walkable } from "./grid.ts";
import { randomInt } from "./rng.ts";
import { FLOOR, type GameState, type GimmickObject, type GimmickState, type Mode, type SimEvent } from "./types.ts";

/**
 * Arena gimmicks. Each arena has at most one:
 *  ball  - Quadra: a ball rolls across the court every 20 s and pushes bombs it meets.
 *  doors - Colégio Visconde: corridor doors open and close every 10 s.
 *  warps - Praça do Rodo: two bus stops teleport players between them.
 *  carts - Carol e Ju: shopping carts roll down the aisles pushing players and bombs.
 *  car   - Estacionamento do Extra: a car drives down a lane every 25 s, knocking players aside.
 * In 8-player mode there are two of each moving object, and more doors.
 */

const BALL_SPEED = 48; // sub-pixels per tick (3 px)
const CART_SPEED = 32;
const CAR_SPEED = 64;

function doorTiles(mode: Mode): { x: number; y: number }[] {
  const { width: w, height: h } = GRID_SIZE[mode];
  const mx = (w - 1) / 2;
  const tiles = [
    { x: mx, y: 3 },
    { x: mx, y: h - 4 },
    { x: 3, y: (h - 1) / 2 },
    { x: w - 4, y: (h - 1) / 2 },
  ];
  if (mode === "battle8") tiles.push({ x: 5, y: 3 }, { x: w - 6, y: h - 4 });
  return tiles;
}

function warpTiles(mode: Mode): { x: number; y: number }[] {
  const { width: w, height: h } = GRID_SIZE[mode];
  const pairs = [
    { x: 3, y: 5 },
    { x: w - 4, y: h - 6 },
  ];
  if (mode === "battle8") pairs.push({ x: w - 4, y: 5 }, { x: 3, y: h - 6 });
  return pairs;
}

/** Tiles the arena generator must leave free of soft blocks. */
export function gimmickReserved(arenaId: string, mode: Mode): Set<string> {
  const g = arenaById(arenaId).gimmick;
  const tiles = g === "doors" ? doorTiles(mode) : g === "warps" ? warpTiles(mode) : [];
  return new Set(tiles.map((t) => `${t.x},${t.y}`));
}

export function initGimmick(s: GameState): GimmickState {
  const g = arenaById(s.config.arena).gimmick;
  const state: GimmickState = { timer: 0, objects: [], flag: 0, cool: {} };
  const add = (o: Omit<GimmickObject, "id">) => state.objects.push({ id: s.nextId++, ...o });
  if (g === "doors") for (const t of doorTiles(s.config.mode)) add({ kind: "door", x: t.x, y: t.y, vx: 0, vy: 0, data: 1 });
  if (g === "warps") warpTiles(s.config.mode).forEach((t, i) => add({ kind: "warp", x: t.x, y: t.y, vx: 0, vy: 0, data: i ^ 1 }));
  return state;
}

function oddLanes(n: number): number[] {
  const out = [];
  for (let i = 1; i < n - 1; i += 2) out.push(i);
  return out;
}

function pushBomb(s: GameState, tx: number, ty: number, dx: number, dy: number): void {
  const b = bombAt(s, tx, ty);
  if (!b || b.vx !== 0 || b.vy !== 0) return;
  b.vx = dx * BALANCE.kickSpeed;
  b.vy = dy * BALANCE.kickSpeed;
}

function spawnMovers(s: GameState, kind: "ball" | "cart" | "car", events: SimEvent[]): void {
  const count = s.config.mode === "battle8" ? 2 : 1;
  const vertical = kind === "cart";
  const lanes = oddLanes(vertical ? s.width : s.height);
  const used = new Set<number>();
  for (let i = 0; i < count; i++) {
    let lane = lanes[randomInt(s, lanes.length)]!;
    for (let k = 0; used.has(lane) && k < lanes.length; k++) lane = lanes[(lanes.indexOf(lane) + 1) % lanes.length]!;
    used.add(lane);
    const forward = randomInt(s, 2) === 0;
    const speed = kind === "ball" ? BALL_SPEED : kind === "cart" ? CART_SPEED : CAR_SPEED;
    const dir = forward ? 1 : -1;
    const startTile = forward ? 0 : (vertical ? s.height : s.width) - 1;
    s.gimmick.objects.push({
      id: s.nextId++,
      kind,
      x: vertical ? center(lane) : center(startTile),
      y: vertical ? center(startTile) : center(lane),
      vx: vertical ? 0 : dir * speed,
      vy: vertical ? dir * speed : 0,
      data: 0,
    });
  }
  events.push({ type: "gimmick", kind });
}

/** Move balls, carts and cars; remove them when they leave the arena or crash. */
function moveMovers(s: GameState): void {
  const keep: GimmickObject[] = [];
  for (const o of s.gimmick.objects) {
    if (o.kind !== "ball" && o.kind !== "cart" && o.kind !== "car") {
      keep.push(o);
      continue;
    }
    const dx = Math.sign(o.vx);
    const dy = Math.sign(o.vy);
    o.x += o.vx;
    o.y += o.vy;
    const outside = o.x < 0 || o.y < 0 || o.x >= s.width * TILE_SUB || o.y >= s.height * TILE_SUB;
    if (outside) continue;
    // The leading edge decides which tile the object is entering.
    const lead = { x: tileOf(o.x + dx * (HALF_TILE - 1)), y: tileOf(o.y + dy * (HALF_TILE - 1)) };
    const inner = lead.x > 0 && lead.y > 0 && lead.x < s.width - 1 && lead.y < s.height - 1;
    if (inner && o.kind !== "car") {
      const cell = cellAt(s, lead.x, lead.y);
      if (cell !== FLOOR) continue; // balls and carts stop at blocks
      if (s.gimmick.objects.some((d) => d.kind === "door" && d.data === 0 && d.x === lead.x && d.y === lead.y)) continue;
    }
    if (inner) pushBomb(s, lead.x, lead.y, dx, dy);
    if (o.kind === "cart" && inner) {
      for (const p of s.players) {
        if (!p.alive || tileOf(p.x) !== lead.x || tileOf(p.y) !== lead.y) continue;
        const nx = lead.x + dx;
        const ny = lead.y + dy;
        if (walkable(s, nx, ny)) {
          p.x = center(nx);
          p.y = center(ny);
        }
      }
    }
    if (o.kind === "car" && inner) {
      for (const p of s.players) {
        if (!p.alive || tileOf(p.y) !== tileOf(o.y)) continue;
        if (Math.abs(p.x - o.x) >= TILE_SUB - 4 * BALANCE.subPixels) continue;
        // Knock the player one tile out of the lane, up or down, wherever there is room.
        const tx = tileOf(p.x);
        const ty = tileOf(p.y);
        const options = [ty - 1, ty + 1].filter((y) => walkable(s, tx, y));
        if (options.length) {
          p.x = center(tx);
          p.y = center(options[(tx + s.tick) % options.length]!);
        }
      }
    }
    keep.push(o);
  }
  s.gimmick.objects = keep;
}

function toggleDoors(s: GameState, events: SimEvent[]): void {
  for (const d of s.gimmick.objects) {
    if (d.kind !== "door") continue;
    if (d.data === 1) {
      // Never close on a player or a bomb.
      const occupied = s.players.some((p) => p.alive && tileOf(p.x) === d.x && tileOf(p.y) === d.y) || !!bombAt(s, d.x, d.y);
      if (!occupied) d.data = 0;
    } else d.data = 1;
  }
  events.push({ type: "gimmick", kind: "doors" });
}

function updateWarps(s: GameState, events: SimEvent[]): void {
  const warps = s.gimmick.objects.filter((o) => o.kind === "warp");
  if (s.gimmick.flag > 0) s.gimmick.flag--;
  for (const p of s.players) {
    if (!p.alive) continue;
    const tx = tileOf(p.x);
    const ty = tileOf(p.y);
    const on = warps.find((w) => w.x === tx && w.y === ty);
    if (!on) {
      delete s.gimmick.cool[p.id];
      continue;
    }
    if (s.gimmick.cool[p.id]) continue;
    const near = Math.abs(p.x - center(tx)) <= 2 * BALANCE.subPixels && Math.abs(p.y - center(ty)) <= 2 * BALANCE.subPixels;
    if (!near) continue;
    const dest = warps[on.data];
    if (!dest || !walkable(s, dest.x, dest.y)) continue;
    p.x = center(dest.x);
    p.y = center(dest.y);
    s.gimmick.cool[p.id] = 1; // until they step off the destination stop
    s.gimmick.flag = BALANCE.warpCooldownTicks;
    events.push({ type: "warped", player: p.id });
  }
}

export function stepGimmick(s: GameState, events: SimEvent[]): void {
  const g = arenaById(s.config.arena).gimmick;
  if (g === "none") return;
  s.gimmick.timer++;
  switch (g) {
    case "ball":
      if (s.gimmick.timer % BALANCE.ballIntervalTicks === 0) spawnMovers(s, "ball", events);
      break;
    case "carts":
      if (s.gimmick.timer % BALANCE.cartIntervalTicks === 0) spawnMovers(s, "cart", events);
      break;
    case "car":
      if (s.gimmick.timer % BALANCE.carIntervalTicks === 0) spawnMovers(s, "car", events);
      break;
    case "doors":
      if (s.gimmick.timer % BALANCE.doorIntervalTicks === 0) toggleDoors(s, events);
      break;
    case "warps":
      updateWarps(s, events);
      break;
  }
  moveMovers(s);
}

