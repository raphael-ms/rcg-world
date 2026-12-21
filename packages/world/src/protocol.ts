import { CHARACTER_IDS, type CharacterId } from "@vb/data";
import { isAreaId, type AreaId, type GameId } from "./maps.ts";
import type { PongState } from "./pong.ts";

/** Tunables shared by client and server. */
export const WORLD = {
  /** Walking speed, px per second. */
  speed: 90,
  /** How often a client sends its position, per second. */
  sendHz: 15,
  /** How often the server sends everyone's positions, per second. */
  snapHz: 10,
  /** Remote players are drawn this far in the past, so they move smoothly. */
  interpDelayMs: 150,
  maxPlayers: 60,
  chatMax: 140,
  /** Chat lines kept per area and sent to whoever walks in. */
  chatHistory: 30,
  chatBurst: 5,
  chatWindowMs: 6000,
  bubbleMs: 6000,
  /** Seconds a dropped player keeps their place while the client reconnects. */
  reconnectSeconds: 20,
  /** How long Tia Lila's juice keeps someone happy, ms. */
  happyMs: 60_000,
  /** How long Arthur stays a buffalo, ms. */
  buffaloMs: 45_000,
  /** How close two people must stand to high-five or hug, px (feet to feet). */
  meetReach: 40,
} as const;

/** What Tia Lila's juice did to someone: happier, or (Arthur only) a buffalo. */
export type Effect = "happy" | "buffalo";
export const EFFECTS: readonly Effect[] = ["happy", "buffalo"];

/** Things two people standing together can do: index 0 on E, index 1 on Q. */
export const MEETS = [
  { label: "Toca aqui", emoji: "✋", line: "deu um toca aqui em" },
  { label: "Abraço", emoji: "🤗", line: "deu um abraço em" },
] as const;

export function parseMeet(v: unknown): { with: string; kind: number } | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  if (typeof o.with !== "string" || o.with.length > 40) return null;
  if (!Number.isInteger(o.kind) || (o.kind as number) < 0 || (o.kind as number) >= MEETS.length) return null;
  return { with: o.with, kind: o.kind as number };
}

/** The ball on the court: position, velocity, and the score. */
export interface BallState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  left: number;
  right: number;
}

/**
 * Player-made avatars from Orla's avatar builder. Keep these lists in step with
 * orla/src/avatars/Avatars.ts and orla/netlify/lib/avatars-core.mjs.
 */
export const AVATAR_OPTIONS = {
  skin: ["skin", "skinMid", "skinDark"],
  style: ["short", "long", "curly", "bun", "bald", "hat"],
  hair: ["black", "darkWood", "chestnut", "wood", "gold", "tan", "lightGrey", "white"],
  shirt: ["red", "green", "blue", "plum", "gold", "sky", "pink", "darkGreen", "white", "ruby", "navy", "black"],
  pants: ["navy", "black", "darkGrey", "wood", "plum", "blue", "white", "red", "pink"],
  eyes: ["none", "glasses", "sunglasses"],
  extra: ["none", "headphones"],
} as const;

export type AvatarPart = keyof typeof AVATAR_OPTIONS;
export type CustomParts = { [K in AvatarPart]: (typeof AVATAR_OPTIONS)[K][number] };

/** One of the Visconde crew, or a made-up extra. */
export type Look = { kind: "crew"; id: CharacterId } | ({ kind: "custom" } & CustomParts);

export const AVATAR_PARTS = Object.keys(AVATAR_OPTIONS) as AvatarPart[];

export function parseLook(v: unknown): Look | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  if (o.kind === "crew") {
    return (CHARACTER_IDS as readonly unknown[]).includes(o.id) ? { kind: "crew", id: o.id as CharacterId } : null;
  }
  if (o.kind === "custom") {
    const out: Record<string, string> = { kind: "custom" };
    for (const k of AVATAR_PARTS) {
      const val = o[k];
      if (!(AVATAR_OPTIONS[k] as readonly unknown[]).includes(val)) return null;
      out[k] = val as string;
    }
    return out as unknown as Look;
  }
  return null;
}

export const NAME_MAX = 12;

/** Names: letters, digits and spaces, accents kept, no control characters. */
export function cleanName(s: unknown): string {
  if (typeof s !== "string") return "";
  return s
    .normalize("NFC")
    .replace(/\s+/g, " ")
    .replace(/[^\p{L}\p{N} ]/gu, "")
    .replace(/ +/g, " ")
    .trim()
    .slice(0, NAME_MAX)
    .trim();
}

/** Chat: printable text only, collapsed whitespace, capped length. */
export function cleanChat(s: unknown): string {
  if (typeof s !== "string") return "";
  return s
    .normalize("NFC")
    .replace(/[\p{Cc}\p{Cf}\u2028\u2029]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, WORLD.chatMax)
    .trim();
}

export const DIRS = ["down", "up", "left", "right"] as const;
export type Dir = (typeof DIRS)[number];

export interface PlayerInfo {
  id: string;
  name: string;
  look: Look;
  area: AreaId;
  x: number;
  y: number;
  dir: Dir;
  moving: boolean;
  /** The game this player has open in another tab, if any. */
  playing: GameId | null;
  /** Tia Lila's juice at work, if any. */
  effect: Effect | null;
}

export interface ChatLine {
  id: string;
  name: string;
  text: string;
  at: number;
}

/** A compact position row in a snapshot: id, x, y, dir index, moving (0/1). */
export type SnapRow = [string, number, number, number, number];

export interface JoinOptions {
  name: string;
  look: Look;
  /** A random id kept by the browser: joining again from it replaces its old seat. */
  device?: string;
}

const DEVICE_RE = /^[a-z0-9]{8,40}$/;
export const parseDevice = (v: unknown): string | null => (typeof v === "string" && DEVICE_RE.test(v) ? v : null);

/** Messages the client sends. */
export interface ClientMessages {
  move: { x: number; y: number; dir: Dir; moving: boolean };
  chat: { text: string };
  travel: { to: AreaId };
  look: { name: string; look: Look };
  playing: { game: GameId | null };
  /** At the arena's cabinets: get the arena's shared battle room. */
  battle: Record<string, never>;
  /** A quick emote over my head, by its index in EMOTES. */
  emote: { e: number };
  /** I started or stopped writing a chat line. */
  typing: { on: boolean };
  /** At Tia Lila's counter: drink the juice. */
  drink: Record<string, never>;
  /** On the court: kick the ball the way I'm facing. */
  kick: Record<string, never>;
  /** Standing next to someone: a high five (0) or a hug (1), by MEETS index. */
  meet: { with: string; kind: number };
  /** At the table tennis table: take a side, give it up, or swing (serve, smash, rematch). */
  table: { do: PongAction };
  /** My racket's place along the table's end. */
  pad: { y: number };
}

/** Messages the server sends. */
export interface ServerMessages {
  welcome: { you: string; players: PlayerInfo[]; chat: ChatLine[] };
  joined: PlayerInfo;
  left: { id: string };
  updated: PlayerInfo;
  snap: { area: AreaId; rows: SnapRow[] };
  chat: ChatLine & { area: AreaId };
  arrived: { area: AreaId; x: number; y: number; chat: ChatLine[] };
  correct: { x: number; y: number };
  /** The arena's battle room, for whoever asked. */
  battleRoom: { code: string };
  /** A line for everyone in an area's chat log. */
  notice: { area: AreaId; text: string };
  /** Someone in an area emoted (never sent back to the one who did). */
  emote: { id: string; area: AreaId; e: number };
  /** Someone in an area started or stopped writing (never sent back to them). */
  typing: { id: string; area: AreaId; on: boolean };
  /** Someone in an area drank Tia Lila's juice (sent to everyone there, them included). */
  drank: { id: string; area: AreaId; effect: Effect };
  /** The ball, to everyone in the plaza while it moves (and on arriving there). */
  ball: BallState;
  /** A goal: which net, who kicked it last, and the new score. */
  goal: { side: "left" | "right"; by: string; left: number; right: number };
  /** Two people in an area high-fived or hugged. */
  met: { a: string; b: string; area: AreaId; kind: number };
  /** The table tennis table, to everyone in its area, whenever something happens there. */
  table: PongState;
  /** Just the rackets, while they move. */
  pads: { pads: [number, number] };
}

/** Why a join was refused. */
export type JoinErrorCode = "taken" | "bad-look" | "full";

/** On the wire, every message is `{ t, d }`: a type and its payload. */
export type WorldClientMsg =
  | { t: "join"; d: JoinOptions }
  | { t: "ping" }
  | { [K in keyof ClientMessages]: { t: K; d: ClientMessages[K] } }[keyof ClientMessages];

export type WorldServerMsg =
  | { t: "error"; d: { code: JoinErrorCode } }
  | { t: "pong" }
  | { [K in keyof ServerMessages]: { t: K; d: ServerMessages[K] } }[keyof ServerMessages];

/** The WebSocket path of the world on the game server. */
export const WORLD_PATH = "/world";

export function parseMove(v: unknown): ClientMessages["move"] | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  if (typeof o.x !== "number" || typeof o.y !== "number" || !Number.isFinite(o.x) || !Number.isFinite(o.y)) return null;
  if (!(DIRS as readonly unknown[]).includes(o.dir)) return null;
  return { x: o.x, y: o.y, dir: o.dir as Dir, moving: o.moving === true };
}

export function parseTravel(v: unknown): AreaId | null {
  const to = v && typeof v === "object" ? (v as Record<string, unknown>).to : undefined;
  return isAreaId(to) ? to : null;
}

export const GAME_IDS: readonly GameId[] = ["orla", "traffic", "battle"];

export function parseGame(v: unknown): GameId | null {
  const g = v && typeof v === "object" ? (v as Record<string, unknown>).game : undefined;
  return (GAME_IDS as readonly unknown[]).includes(g) ? (g as GameId) : null;
}

export const PONG_ACTIONS = ["join", "leave", "swing"] as const;
export type PongAction = (typeof PONG_ACTIONS)[number];

export function parsePong(v: unknown): PongAction | null {
  const a = v && typeof v === "object" ? (v as Record<string, unknown>).do : undefined;
  return (PONG_ACTIONS as readonly unknown[]).includes(a) ? (a as PongAction) : null;
}

export function parsePongPad(v: unknown): number | null {
  const y = v && typeof v === "object" ? (v as Record<string, unknown>).y : undefined;
  return typeof y === "number" && Number.isFinite(y) ? y : null;
}

/** The emotes, on keys 1–4. */
export const EMOTES = ["👋", "😂", "❤️", "👍"] as const;
/** Emotes allowed per window, per player. */
export const EMOTE_BURST = 4;
export const EMOTE_WINDOW_MS = 4000;

export function parseEmote(v: unknown): number | null {
  const e = v && typeof v === "object" ? (v as Record<string, unknown>).e : undefined;
  return Number.isInteger(e) && (e as number) >= 0 && (e as number) < EMOTES.length ? (e as number) : null;
}

/** Sliding-window rate limit: returns true if one more event fits. */
export function allow(times: number[], now: number, burst: number, windowMs: number): boolean {
  while (times.length && now - times[0]! > windowMs) times.shift();
  if (times.length >= burst) return false;
  times.push(now);
  return true;
}
