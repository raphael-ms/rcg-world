import { BALANCE } from "@vb/data";
import { IDLE, createGame, step, type Command, type GameState, type MatchConfig, type PlayerSetup, type SimEvent } from "@vb/sim";

export type CommandSource = (state: GameState, playerId: number) => Command;

const TICK_MS = 1000 / BALANCE.tickRate;
const MAX_CATCH_UP = 8;

/** Runs the simulation in the browser for local players and bots. */
export class LocalMatch {
  readonly state: GameState;
  private acc = 0;

  constructor(
    config: Partial<MatchConfig>,
    players: PlayerSetup[],
    private sources: Map<number, CommandSource>,
    seed = (Math.random() * 2 ** 31) | 0,
  ) {
    this.state = createGame(config, players, seed);
  }

  /** Advance by real elapsed time with a fixed-step accumulator. Returns the events of every tick run. */
  update(dtMs: number): SimEvent[] {
    this.acc += Math.min(dtMs, TICK_MS * MAX_CATCH_UP);
    const events: SimEvent[] = [];
    while (this.acc >= TICK_MS) {
      this.acc -= TICK_MS;
      const commands: Record<number, Command> = {};
      for (const p of this.state.players) commands[p.id] = this.sources.get(p.id)?.(this.state, p.id) ?? IDLE;
      events.push(...step(this.state, commands).events);
    }
    return events;
  }
}
