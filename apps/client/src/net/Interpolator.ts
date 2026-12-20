import type { GameState } from "@vb/sim";

interface Frame {
  at: number;
  state: GameState;
}

export const INTERP_DELAY_MS = 100;

/** Keeps recent snapshots and gives other players' positions about 100 ms in the past. */
export class Interpolator {
  private frames: Frame[] = [];

  push(state: GameState, at = performance.now()): void {
    this.frames.push({ at, state });
    while (this.frames.length > 30) this.frames.shift();
  }

  get latest(): GameState | null {
    return this.frames[this.frames.length - 1]?.state ?? null;
  }

  position(playerId: number, now = performance.now()): { x: number; y: number } | null {
    const t = now - INTERP_DELAY_MS;
    for (let i = this.frames.length - 1; i > 0; i--) {
      const a = this.frames[i - 1]!;
      const b = this.frames[i]!;
      if (a.at <= t && t <= b.at) {
        const pa = a.state.players.find((p) => p.id === playerId);
        const pb = b.state.players.find((p) => p.id === playerId);
        if (!pa || !pb) return null;
        // Do not glide across the map after a warp or a new round.
        if (Math.abs(pa.x - pb.x) + Math.abs(pa.y - pb.y) > 24 * 16 * 2 || a.state.round !== b.state.round) return { x: pb.x, y: pb.y };
        const k = (t - a.at) / Math.max(1, b.at - a.at);
        return { x: pa.x + (pb.x - pa.x) * k, y: pa.y + (pb.y - pa.y) * k };
      }
    }
    return null;
  }

  clear(): void {
    this.frames = [];
  }
}
