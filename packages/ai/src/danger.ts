import { BALANCE } from "@vb/data";
import { DIRS, FLOOR, SOFT, cellAt, isBreaking, tileOf, type Bomb, type GameState } from "@vb/sim";

/** Ticks until each dangerous tile is covered by a blast. 0 = burning now. Keyed by y*width+x. */
export type DangerMap = Map<number, number>;

interface PendingBomb {
  tx: number;
  ty: number;
  range: number;
  time: number;
}

function bombTile(b: Bomb): { tx: number; ty: number } {
  if (b.flight) return { tx: tileOf(b.flight.toX), ty: tileOf(b.flight.toY) };
  return { tx: tileOf(b.x), ty: tileOf(b.y) };
}

/** Tiles a bomb's blast would cover, plus the indexes of bombs it would set off. */
function reach(s: GameState, b: PendingBomb, bombs: PendingBomb[]): { tiles: number[]; hits: number[] } {
  const tiles = [b.ty * s.width + b.tx];
  const hits: number[] = [];
  for (const d of Object.values(DIRS)) {
    for (let i = 1; i <= b.range; i++) {
      const x = b.tx + d.dx * i;
      const y = b.ty + d.dy * i;
      const cell = cellAt(s, x, y);
      if (cell !== FLOOR || isBreaking(s, x, y)) {
        if (cell === SOFT) tiles.push(y * s.width + x); // the block itself burns, harmless but blocks the path anyway
        break;
      }
      tiles.push(y * s.width + x);
      const hit = bombs.findIndex((o) => o.tx === x && o.ty === y);
      if (hit >= 0) {
        hits.push(hit);
        break;
      }
    }
  }
  return { tiles, hits };
}

/** Build the danger map from live blasts and every pending bomb, chains included. */
export function dangerMap(s: GameState, extra: PendingBomb[] = []): DangerMap {
  const map: DangerMap = new Map();
  for (const bl of s.blasts) map.set(bl.ty * s.width + bl.tx, 0);
  const bombs: PendingBomb[] = [
    ...s.bombs.map((b) => ({ ...bombTile(b), range: b.range, time: Math.max(0, b.fuse) + (b.flight ? b.flight.total - b.flight.t : 0) })),
    ...extra,
  ];
  // Chain reactions: a bomb goes off no later than any bomb whose blast reaches it.
  const reaches = bombs.map((b) => reach(s, b, bombs));
  let changed = true;
  for (let guard = 0; changed && guard < bombs.length + 1; guard++) {
    changed = false;
    bombs.forEach((b, i) => {
      for (const h of reaches[i]!.hits) {
        if (bombs[h]!.time > b.time) {
          bombs[h]!.time = b.time;
          changed = true;
        }
      }
    });
  }
  bombs.forEach((b, i) => {
    for (const t of reaches[i]!.tiles) {
      const prev = map.get(t);
      if (prev === undefined || b.time < prev) map.set(t, b.time);
    }
  });
  return map;
}

/** Danger stays until the blast fades: a tile is unsafe from its time until time + blast duration. */
export function unsafeAt(map: DangerMap, idx: number, tick: number): boolean {
  const t = map.get(idx);
  return t !== undefined && tick >= t - 4 && tick <= t + BALANCE.blastTicks;
}
