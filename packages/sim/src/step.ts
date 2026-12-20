import { movePlayer } from "./movement.ts";
import { IDLE, type Command, type GameState, type SimEvent } from "./types.ts";

export interface StepResult {
  state: GameState;
  events: SimEvent[];
}

/**
 * Advance the world by one tick. Mutates and returns the given state; callers that need
 * the previous state (prediction, replays) should clone it first with cloneState.
 */
export function step(s: GameState, commands: Record<number, Command>): StepResult {
  const events: SimEvent[] = [];
  s.tick += 1;
  for (const p of s.players) {
    if (!p.alive) continue;
    movePlayer(s, p, commands[p.id] ?? IDLE, events);
  }
  return { state: s, events };
}

export function cloneState(s: GameState): GameState {
  return structuredClone(s);
}
