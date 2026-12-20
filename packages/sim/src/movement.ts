import { BALANCE } from "@vb/data";
import { TILE_SUB, bombAt, center, dirOf, tileOf, walkable } from "./grid.ts";
import type { Command, GameState, Player, SimEvent } from "./types.ts";

const ASSIST = BALANCE.cornerAssistPx * BALANCE.subPixels;

export function playerSpeed(p: Player): number {
  if (p.curse === "slow") return BALANCE.curseSlowSpeed;
  return BALANCE.startSpeed + BALANCE.speedPerPickup * Math.min(p.speedUps, BALANCE.maxSpeedPickups);
}

type Axis = "x" | "y";

/**
 * Move one step along one axis. Movement is locked to lanes: to move along x the player
 * must sit on a row centre. If they are slightly off, slide them toward the nearest row
 * whose next tile is open (corner assist). Returns true if the player moved.
 */
function tryAxis(s: GameState, p: Player, dx: number, dy: number, speed: number, events: SimEvent[]): boolean {
  const along: Axis = dx !== 0 ? "x" : "y";
  const across: Axis = along === "x" ? "y" : "x";
  const dir = dx !== 0 ? dx : dy;
  const col = tileOf(p.x);
  const row = tileOf(p.y);
  const lane = along === "x" ? row : col;
  const offAcross = p[across] - center(lane);

  const tileAhead = (laneIndex: number) =>
    along === "x" ? { tx: col + dir, ty: laneIndex } : { tx: laneIndex, ty: row + dir };

  if (offAcross !== 0) {
    const candidates =
      offAcross > 0
        ? [{ lane, dist: offAcross, sign: -1 }, { lane: lane + 1, dist: TILE_SUB - offAcross, sign: 1 }]
        : [{ lane, dist: -offAcross, sign: 1 }, { lane: lane - 1, dist: TILE_SUB + offAcross, sign: -1 }];
    candidates.sort((a, b) => a.dist - b.dist);
    for (const c of candidates) {
      if (c.dist > ASSIST) continue;
      const t = tileAhead(c.lane);
      if (!walkable(s, t.tx, t.ty)) continue;
      p[across] += c.sign * Math.min(speed, c.dist);
      return true;
    }
    return false;
  }

  const here = along === "x" ? col : row;
  const t = tileAhead(lane);
  const blocked = !walkable(s, t.tx, t.ty);
  const pos = p[along];
  let next = pos + dir * speed;
  if (blocked) {
    const c = center(here);
    next = dir > 0 ? Math.min(next, Math.max(pos, c)) : Math.max(next, Math.min(pos, c));
    if (next === c || next === pos) tryKick(s, p, t.tx, t.ty, dx, dy, events);
  }
  if (next === pos) return false;
  p[along] = next;
  return true;
}

function tryKick(s: GameState, p: Player, tx: number, ty: number, dx: number, dy: number, events: SimEvent[]): void {
  if (!p.kick) return;
  const bomb = bombAt(s, tx, ty);
  if (!bomb || bomb.vx !== 0 || bomb.vy !== 0) return;
  bomb.vx = dx * BALANCE.kickSpeed;
  bomb.vy = dy * BALANCE.kickSpeed;
  bomb.kickedBy = p.id;
  events.push({ type: "bombKicked", player: p.id, bomb: bomb.id });
}

/** Apply one command's movement to a player. */
export function movePlayer(s: GameState, p: Player, cmd: Command, events: SimEvent[] = []): void {
  const { dx, dy } = cmd;
  if (dx === 0 && dy === 0) {
    p.moving = false;
    return;
  }
  const speed = playerSpeed(p);
  const facingHorizontal = p.facing === "left" || p.facing === "right";
  // With two directions held, keep going the way the player faces and turn once that is blocked.
  const tries: [number, number][] =
    dx !== 0 && dy !== 0 ? (facingHorizontal ? [[dx, 0], [0, dy]] : [[0, dy], [dx, 0]]) : [[dx, dy]];
  for (const [tdx, tdy] of tries) {
    if (tryAxis(s, p, tdx, tdy, speed, events)) {
      p.facing = dirOf(tdx, tdy);
      p.moving = true;
      return;
    }
  }
  const [fdx, fdy] = tries[tries.length - 1]!;
  p.facing = dirOf(fdx, fdy);
  p.moving = false;
}
