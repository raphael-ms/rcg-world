import { BALANCE } from "@vb/data";
import { cellAt, setCell, tileOf } from "./grid.ts";
import { startRound } from "./game.ts";
import { HARD, type GameState, type SimEvent } from "./types.ts";

/** Inner cells in a clockwise spiral from the outside in: the order sudden-death blocks fall. */
export function spiralOrder(width: number, height: number): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  let left = 1;
  let top = 1;
  let right = width - 2;
  let bottom = height - 2;
  while (left <= right && top <= bottom) {
    for (let x = left; x <= right; x++) out.push({ x, y: top });
    for (let y = top + 1; y <= bottom; y++) out.push({ x: right, y });
    if (top < bottom) for (let x = right - 1; x >= left; x--) out.push({ x, y: bottom });
    if (left < right) for (let y = bottom - 1; y > top; y--) out.push({ x: left, y });
    left++;
    top++;
    right--;
    bottom--;
  }
  return out;
}

function dropBlock(s: GameState, x: number, y: number, events: SimEvent[]): void {
  setCell(s, x, y, HARD);
  s.breaking = s.breaking.filter((b) => b.tx !== x || b.ty !== y);
  s.items = s.items.filter((i) => i.tx !== x || i.ty !== y);
  s.bombs = s.bombs.filter((b) => b.flight || tileOf(b.x) !== x || tileOf(b.y) !== y);
  s.blasts = s.blasts.filter((b) => b.tx !== x || b.ty !== y);
  s.gimmick.objects = s.gimmick.objects.filter((o) => !((o.kind === "door" || o.kind === "warp") && o.x === x && o.y === y));
  events.push({ type: "blockDropped", tx: x, ty: y });
  for (const p of s.players) if (p.alive && tileOf(p.x) === x && tileOf(p.y) === y) killPlayer(s, p.id, events);
}

export function killPlayer(s: GameState, id: number, events: SimEvent[]): void {
  const p = s.players.find((pl) => pl.id === id);
  if (!p || !p.alive) return;
  p.alive = false;
  p.moving = false;
  p.diedAt = s.tick;
  events.push({ type: "playerDied", player: id });
}

/** Round clock and sudden death: once a minute is left, blocks drop in a spiral. */
export function updateClock(s: GameState, events: SimEvent[]): void {
  s.timeLeft--;
  const sdTicks = BALANCE.suddenDeathAtTicksLeft - s.timeLeft;
  if (sdTicks < 0) return;
  if (sdTicks === 0) events.push({ type: "suddenDeath" });
  if (sdTicks % BALANCE.suddenDeathIntervalTicks !== 0) return;
  const order = spiralOrder(s.width, s.height);
  while (s.suddenDeathStep < order.length) {
    const { x, y } = order[s.suddenDeathStep++]!;
    if (cellAt(s, x, y) === HARD) continue;
    dropBlock(s, x, y, events);
    break;
  }
}

/** End the round when one or no player is left standing, or when the clock runs out. */
export function checkRoundOver(s: GameState, events: SimEvent[]): void {
  const alive = s.players.filter((p) => p.alive);
  const multiplayer = s.players.length >= 2;
  const over = (multiplayer && alive.length <= 1) || alive.length === 0 || s.timeLeft <= 0;
  if (!over) return;
  const winner = alive.length === 1 && s.timeLeft > 0 && multiplayer ? alive[0]!.id : -1;
  s.roundWinner = winner;
  if (winner > 0) s.wins[winner] = (s.wins[winner] ?? 0) + 1;
  s.phase = "roundOver";
  s.phaseTicks = BALANCE.roundOverTicks;
  events.push({ type: "roundOver", winner });
}

/** After the round-over pause: either the match is won or the next round starts. */
export function advanceAfterRound(s: GameState, events: SimEvent[]): void {
  const champion = Object.entries(s.wins).find(([, w]) => w >= s.config.winsToTakeMatch);
  if (champion) {
    s.phase = "matchOver";
    s.matchWinner = Number(champion[0]);
    events.push({ type: "matchOver", winner: s.matchWinner });
    return;
  }
  startRound(s);
  events.push({ type: "roundStart", round: s.round });
}
