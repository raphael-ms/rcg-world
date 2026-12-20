import { cloneState, movePlayer, type Command, type GameState, type Player } from "@vb/sim";

interface Pending {
  seq: number;
  cmd: Command;
}

/**
 * Client-side prediction for the local player: apply our own inputs immediately, then when
 * the server state arrives, start from the server's position and replay the inputs it has
 * not processed yet.
 */
export class Predictor {
  private pending: Pending[] = [];
  private base: GameState | null = null;
  player: Player | null = null;
  seq = 0;

  constructor(readonly playerId: number) {}

  /** Record and apply one tick of local input. Returns the sequence number to send. */
  input(cmd: Command): number {
    this.seq += 1;
    this.pending.push({ seq: this.seq, cmd });
    if (this.pending.length > 240) this.pending.shift();
    if (this.base && this.player && this.base.phase === "playing" && this.player.alive) movePlayer(this.base, this.player, cmd);
    return this.seq;
  }

  /** Reconcile with a server snapshot whose last processed input is `ack`. */
  reconcile(state: GameState, ack: number): void {
    this.seq = Math.max(this.seq, ack);
    this.pending = this.pending.filter((p) => p.seq > ack);
    this.base = cloneState(state);
    const server = this.base.players.find((p) => p.id === this.playerId) ?? null;
    this.player = server ? { ...server } : null;
    if (!this.player || !this.player.alive || this.base.phase !== "playing") return;
    for (const p of this.pending) movePlayer(this.base, this.player, p.cmd);
  }
}
