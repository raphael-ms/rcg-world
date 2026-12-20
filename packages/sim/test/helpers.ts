import { FLOOR, HARD, SOFT, center, createGame, step, type Command, type GameState, type MatchConfig } from "../src/index.ts";

export const SUB = 16;
export const T = 24 * SUB;

/** A started game (countdown skipped) with every soft block removed. */
export function emptyArena(players = 1, config: Partial<MatchConfig> = {}): GameState {
  const ids = ["calebe", "rodrigo", "beto", "marcus", "almerindo", "raphael", "arthur", "guilherme"] as const;
  const s = createGame(config, Array.from({ length: players }, (_, i) => ({ id: i + 1, character: ids[i]! })), 1234);
  s.cells = s.cells.map((c) => (c === SOFT ? FLOOR : c));
  s.phase = "playing";
  s.phaseTicks = 0;
  return s;
}

export function place(s: GameState, id: number, tx: number, ty: number): void {
  const p = s.players.find((pl) => pl.id === id)!;
  p.x = center(tx);
  p.y = center(ty);
}

export function setCell(s: GameState, tx: number, ty: number, c: number): void {
  s.cells[ty * s.width + tx] = c as 0 | 1 | 2;
}

export function cmd(partial: Partial<Command>): Command {
  return { dx: 0, dy: 0, bomb: false, action: false, ...partial };
}

export function run(s: GameState, ticks: number, commands: (tick: number) => Record<number, Command>) {
  const events = [];
  for (let i = 0; i < ticks; i++) events.push(...step(s, commands(i)).events);
  return events;
}

export function hold(id: number, c: Partial<Command>) {
  return () => ({ [id]: cmd(c) });
}

export { FLOOR, HARD, SOFT };
