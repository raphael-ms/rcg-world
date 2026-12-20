import { BALANCE } from "@vb/data";
import { DIRS, bombAt, cellAt, center, inBounds, isBreaking, setCell, tileOf } from "./grid.ts";
import { nextRandom, pickWeighted } from "./rng.ts";
import { FLOOR, HARD, SOFT, type Blast, type BlastPart, type Bomb, type Dir, type GameState, type Player, type SimEvent } from "./types.ts";

export function bombsOwnedBy(s: GameState, playerId: number): number {
  return s.bombs.reduce((n, b) => n + (b.owner === playerId ? 1 : 0), 0);
}

export function blastAt(s: GameState, tx: number, ty: number): Blast | undefined {
  return s.blasts.find((b) => b.tx === tx && b.ty === ty);
}

export function playerRange(p: Player): number {
  return p.curse === "tiny" ? BALANCE.curseTinyRange : p.range;
}

/** Place a bomb on the player's tile if they have one to spare and the tile is free. */
export function tryPlaceBomb(s: GameState, p: Player, events: SimEvent[]): boolean {
  const tx = tileOf(p.x);
  const ty = tileOf(p.y);
  if (cellAt(s, tx, ty) !== FLOOR || isBreaking(s, tx, ty) || bombAt(s, tx, ty)) return false;
  if (s.bombs.some((b) => b.flight && tileOf(b.flight.toX) === tx && tileOf(b.flight.toY) === ty)) return false;
  if (bombsOwnedBy(s, p.id) >= p.bombs) return false;
  const bomb: Bomb = {
    id: s.nextId++,
    owner: p.id,
    x: center(tx),
    y: center(ty),
    fuse: BALANCE.fuseTicks,
    range: playerRange(p),
    vx: 0,
    vy: 0,
    kickedBy: 0,
    flight: null,
  };
  s.bombs.push(bomb);
  events.push({ type: "bombPlaced", player: p.id, bomb: bomb.id, tx, ty });
  return true;
}

/** Can a sliding or landing bomb enter this tile? */
function bombCanEnter(s: GameState, tx: number, ty: number, self: Bomb | null): boolean {
  if (cellAt(s, tx, ty) !== FLOOR || isBreaking(s, tx, ty)) return false;
  const other = bombAt(s, tx, ty);
  if (other && other !== self) return false;
  if (s.players.some((p) => p.alive && tileOf(p.x) === tx && tileOf(p.y) === ty)) return false;
  if (s.items.some((i) => i.tx === tx && i.ty === ty)) return false;
  if (s.gimmick.objects.some((o) => o.kind === "door" && o.data === 0 && o.x === tx && o.y === ty)) return false;
  return true;
}

function canLand(s: GameState, tx: number, ty: number): boolean {
  if (cellAt(s, tx, ty) !== FLOOR || isBreaking(s, tx, ty) || bombAt(s, tx, ty)) return false;
  return !s.gimmick.objects.some((o) => o.kind === "door" && o.data === 0 && o.x === tx && o.y === ty);
}

/** Slide kicked bombs until they reach the centre of a tile whose next tile is blocked. */
export function moveKickedBombs(s: GameState): void {
  for (const b of s.bombs) {
    if (b.flight || (b.vx === 0 && b.vy === 0)) continue;
    const horizontal = b.vx !== 0;
    const v = horizontal ? b.vx : b.vy;
    const dir = Math.sign(v);
    const tx = tileOf(b.x);
    const ty = tileOf(b.y);
    const c = center(horizontal ? tx : ty);
    const pos = horizontal ? b.x : b.y;
    const next = pos + v;
    const nt = horizontal ? { x: tx + dir, y: ty } : { x: tx, y: ty + dir };
    const crossesCentre = dir > 0 ? pos <= c && next >= c : pos >= c && next <= c;
    if (crossesCentre && !bombCanEnter(s, nt.x, nt.y, b)) {
      if (horizontal) b.x = c;
      else b.y = c;
      b.vx = 0;
      b.vy = 0;
      continue;
    }
    if (horizontal) b.x = next;
    else b.y = next;
  }
}

/** Stop a bomb this player kicked, snapping it to the tile it is on. */
export function stopKickedBomb(s: GameState, p: Player): boolean {
  const b = s.bombs.find((x) => x.kickedBy === p.id && (x.vx !== 0 || x.vy !== 0));
  if (!b) return false;
  b.x = center(tileOf(b.x));
  b.y = center(tileOf(b.y));
  b.vx = 0;
  b.vy = 0;
  return true;
}

function wrapInner(s: GameState, x: number, y: number): { x: number; y: number } {
  const w = s.width - 2;
  const h = s.height - 2;
  return { x: ((((x - 1) % w) + w) % w) + 1, y: ((((y - 1) % h) + h) % h) + 1 };
}

/** Find where a thrown bomb lands: `dist` tiles away, then onwards until it finds open floor. */
export function throwTarget(s: GameState, tx: number, ty: number, facing: Dir, dist: number): { x: number; y: number } {
  const { dx, dy } = DIRS[facing];
  let p = wrapInner(s, tx + dx * dist, ty + dy * dist);
  for (let guard = 0; guard < s.width * s.height && !canLand(s, p.x, p.y); guard++) p = wrapInner(s, p.x + dx, p.y + dy);
  return p;
}

/** Glove: throw the bomb the player stands on. */
export function tryThrowBomb(s: GameState, p: Player, events: SimEvent[]): boolean {
  if (!p.glove) return false;
  const tx = tileOf(p.x);
  const ty = tileOf(p.y);
  const b = bombAt(s, tx, ty);
  if (!b || b.vx !== 0 || b.vy !== 0) return false;
  startFlight(s, b, throwTarget(s, tx, ty, p.facing, BALANCE.throwDistance), BALANCE.throwTicks);
  events.push({ type: "bombThrown", player: p.id, bomb: b.id });
  return true;
}

function startFlight(s: GameState, b: Bomb, to: { x: number; y: number }, ticks: number): void {
  void s;
  b.flight = { fromX: b.x, fromY: b.y, toX: center(to.x), toY: center(to.y), t: 0, total: ticks };
}

/** Advance thrown bombs; one that lands on a blocked tile bounces onward one tile at a time. */
export function updateFlights(s: GameState): void {
  for (const b of s.bombs) {
    const f = b.flight;
    if (!f) continue;
    f.t++;
    if (f.t < f.total) continue;
    b.x = f.toX;
    b.y = f.toY;
    const tx = tileOf(b.x);
    const ty = tileOf(b.y);
    // Check while the bomb is still airborne, so it does not find itself on the tile.
    const blocked = !canLand(s, tx, ty);
    b.flight = null;
    if (blocked) {
      const dx = Math.sign(f.toX - f.fromX);
      const dy = Math.sign(f.toY - f.fromY);
      const dir: Dir = dx > 0 ? "right" : dx < 0 ? "left" : dy < 0 ? "up" : "down";
      startFlight(s, b, throwTarget(s, tx, ty, dir, 1), Math.ceil(BALANCE.throwTicks / 2));
    }
  }
}

function mergePart(a: BlastPart, b: BlastPart): BlastPart {
  if (a === b) return a;
  if (a === "center" || b === "center") return "center";
  const horiz = (p: BlastPart) => p === "h" || p === "left" || p === "right";
  if (horiz(a) && horiz(b)) return "h";
  if (!horiz(a) && !horiz(b)) return "v";
  return "center";
}

function addBlast(s: GameState, tx: number, ty: number, part: BlastPart): void {
  const existing = blastAt(s, tx, ty);
  if (existing) {
    existing.ticks = BALANCE.blastTicks;
    existing.part = mergePart(existing.part, part);
    return;
  }
  s.blasts.push({ tx, ty, ticks: BALANCE.blastTicks, part });
}

function destroySoft(s: GameState, tx: number, ty: number, events: SimEvent[]): void {
  setCell(s, tx, ty, FLOOR);
  const drop = nextRandom(s) < BALANCE.itemDropChance ? pickWeighted(s, BALANCE.itemWeights) : null;
  s.breaking.push({ tx, ty, ticks: BALANCE.blastTicks, drop });
  events.push({ type: "blockDestroyed", tx, ty });
}

const ARMS: { dir: Dir; part: BlastPart; end: BlastPart }[] = [
  { dir: "left", part: "h", end: "left" },
  { dir: "right", part: "h", end: "right" },
  { dir: "up", part: "v", end: "up" },
  { dir: "down", part: "v", end: "down" },
];

function explode(s: GameState, b: Bomb, events: SimEvent[], chain: Bomb[]): void {
  s.bombs = s.bombs.filter((x) => x !== b);
  const tx = tileOf(b.x);
  const ty = tileOf(b.y);
  events.push({ type: "exploded", bomb: b.id, tx, ty });
  addBlast(s, tx, ty, "center");
  for (const arm of ARMS) {
    const { dx, dy } = DIRS[arm.dir];
    const flames: { x: number; y: number }[] = [];
    for (let i = 1; i <= b.range; i++) {
      const x = tx + dx * i;
      const y = ty + dy * i;
      if (!inBounds(s, x, y)) break;
      const cell = cellAt(s, x, y);
      if (cell === HARD) break;
      if (cell === SOFT) {
        destroySoft(s, x, y, events);
        break;
      }
      if (isBreaking(s, x, y)) break;
      if (s.gimmick.objects.some((o) => o.kind === "door" && o.data === 0 && o.x === x && o.y === y)) break;
      flames.push({ x, y });
      const other = bombAt(s, x, y);
      if (other) {
        if (!chain.includes(other)) chain.push(other);
        break;
      }
      const item = s.items.find((it) => it.tx === x && it.ty === y);
      if (item) {
        s.items = s.items.filter((it) => it !== item);
        events.push({ type: "itemDestroyed", item: item.id, tx: x, ty: y });
        break;
      }
    }
    flames.forEach((f, i) => addBlast(s, f.x, f.y, i === flames.length - 1 ? arm.end : arm.part));
  }
}

/** Burn fuses and set off every bomb that is due, plus any bomb a blast reaches (chain reaction). */
export function updateBombs(s: GameState, events: SimEvent[]): void {
  for (const b of s.bombs) if (!b.flight) b.fuse--;
  const due = s.bombs.filter((b) => !b.flight && (b.fuse <= 0 || blastAt(s, tileOf(b.x), tileOf(b.y))));
  due.sort((a, b) => a.id - b.id);
  while (due.length) {
    const b = due.shift()!;
    if (!s.bombs.includes(b)) continue;
    explode(s, b, events, due);
  }
}

/** Age blasts and breaking blocks; a finished breaking block may leave an item. */
export function updateBlasts(s: GameState, events: SimEvent[]): void {
  for (const bl of s.blasts) bl.ticks--;
  s.blasts = s.blasts.filter((bl) => bl.ticks > 0);
  for (const br of s.breaking) br.ticks--;
  for (const br of s.breaking.filter((x) => x.ticks <= 0)) {
    if (br.drop) {
      const item = { id: s.nextId++, tx: br.tx, ty: br.ty, kind: br.drop };
      s.items.push(item);
      events.push({ type: "itemSpawned", item: item.id, tx: br.tx, ty: br.ty, kind: br.drop });
    }
  }
  s.breaking = s.breaking.filter((x) => x.ticks > 0);
}

