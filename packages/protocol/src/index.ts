import type { CharacterId } from "@vb/data";
import type { Command, GameState, MatchConfig, Mode, SimEvent } from "@vb/sim";

export type Difficulty = "easy" | "normal" | "hard";

export interface RoomSettings {
  mode: Mode;
  /** Arena id or "random". */
  arena: string;
  bots: number;
  difficulty: Difficulty;
}

export interface LobbyMember {
  id: string;
  character: CharacterId | null;
  ready: boolean;
  connected: boolean;
  host: boolean;
}

export interface SeatInfo {
  id: number;
  character: CharacterId;
  bot: boolean;
}

/** Messages from a client to the server. */
export type ClientMsg =
  | { t: "create" }
  | { t: "join"; code: string }
  | { t: "rejoin"; code: string; token: string }
  | { t: "pick"; character: CharacterId }
  | { t: "ready"; ready: boolean }
  | { t: "settings"; settings: Partial<RoomSettings> }
  | { t: "start" }
  | { t: "input"; seq: number; cmd: Command }
  | { t: "leave" }
  | { t: "ping"; at: number };

/** Messages from the server to a client. */
export type ServerMsg =
  | { t: "joined"; code: string; token: string }
  | { t: "lobby"; code: string; you: string; members: LobbyMember[]; settings: RoomSettings; maxPlayers: number }
  | { t: "start"; config: MatchConfig; seats: SeatInfo[]; you: number }
  | { t: "snap"; tick: number; ack: number; state: GameState; events: SimEvent[] }
  | { t: "error"; message: string }
  | { t: "pong"; at: number };

export const SNAPSHOT_HZ = 20;
export const ROOM_CODE_LENGTH = 4;
export const RECONNECT_GRACE_MS = 30_000;
export const DEFAULT_PORT = 2567;

/** Letters that cannot be confused with each other or with digits. */
export const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ";

export function normalizeCode(code: string): string {
  return code.toUpperCase().replace(/[^A-Z]/g, "").slice(0, ROOM_CODE_LENGTH);
}

/** Reject commands a client could not have produced. */
export function sanitizeCommand(c: unknown): Command | null {
  if (!c || typeof c !== "object") return null;
  const o = c as Record<string, unknown>;
  const axis = (v: unknown) => (v === -1 || v === 0 || v === 1 ? v : null);
  const dx = axis(o.dx);
  const dy = axis(o.dy);
  if (dx === null || dy === null || typeof o.bomb !== "boolean" || typeof o.action !== "boolean") return null;
  return { dx, dy, bomb: o.bomb, action: o.action };
}
