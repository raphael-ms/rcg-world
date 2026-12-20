import { BALANCE } from "@vb/data";
import { blastAt, moveKickedBombs, stopKickedBomb, tryPlaceBomb, tryThrowBomb, updateBlasts, updateBombs, updateFlights } from "./bombs.ts";
import { stepGimmick } from "./gimmicks.ts";
import { tileOf } from "./grid.ts";
import { pickUpItems, tickCurse } from "./items.ts";
import { movePlayer } from "./movement.ts";
import { advanceAfterRound, checkRoundOver, killPlayer, updateClock } from "./round.ts";
import { IDLE, type Command, type GameState, type SimEvent } from "./types.ts";

export interface StepResult {
  state: GameState;
  events: SimEvent[];
}

function playersAct(s: GameState, commands: Record<number, Command>, events: SimEvent[]): void {
  for (const p of s.players) {
    if (!p.alive) continue;
    const cmd = commands[p.id] ?? IDLE;
    tickCurse(p);
    movePlayer(s, p, cmd, events);
    const bombPressed = cmd.bomb && !p.prevBomb;
    if (bombPressed || p.curse === "nonstop") tryPlaceBomb(s, p, events);
    if (cmd.action && !p.prevAction) {
      if (!stopKickedBomb(s, p)) tryThrowBomb(s, p, events);
    }
    p.prevBomb = cmd.bomb;
    p.prevAction = cmd.action;
  }
}

function burnPlayers(s: GameState, events: SimEvent[]): void {
  for (const p of s.players) if (p.alive && blastAt(s, tileOf(p.x), tileOf(p.y))) killPlayer(s, p.id, events);
}

/**
 * Advance the world by one tick. Mutates and returns the given state; callers that need
 * the previous state (prediction, replays) should clone it first with cloneState.
 */
export function step(s: GameState, commands: Record<number, Command>): StepResult {
  const events: SimEvent[] = [];
  s.tick += 1;
  switch (s.phase) {
    case "countdown":
      if (s.phaseTicks % BALANCE.tickRate === 0 && s.phaseTicks > 0) events.push({ type: "countdown", seconds: s.phaseTicks / BALANCE.tickRate });
      if (--s.phaseTicks <= 0) {
        s.phase = "playing";
        events.push({ type: "go" });
      }
      break;
    case "playing":
      playersAct(s, commands, events);
      moveKickedBombs(s);
      updateFlights(s);
      stepGimmick(s, events);
      updateBombs(s, events);
      updateBlasts(s, events);
      pickUpItems(s, events);
      burnPlayers(s, events);
      updateClock(s, events);
      checkRoundOver(s, events);
      break;
    case "roundOver":
      if (--s.phaseTicks <= 0) advanceAfterRound(s, events);
      break;
    case "matchOver":
      break;
  }
  return { state: s, events };
}

export function cloneState(s: GameState): GameState {
  return structuredClone(s);
}
