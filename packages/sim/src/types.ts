import type { CharacterId, ItemKind } from "@vb/data";

export type Mode = "standard" | "battle8";

/** Grid cell contents. Bombs, items and blasts live in their own lists. */
export const FLOOR = 0;
export const HARD = 1;
export const SOFT = 2;
export type Cell = typeof FLOOR | typeof HARD | typeof SOFT;

export type Dir = "down" | "up" | "left" | "right";

export type CurseKind = "slow" | "tiny" | "nonstop";

/** One player's input for one tick. Keyboard, gamepad, network and bots all produce this. */
export interface Command {
  dx: -1 | 0 | 1;
  dy: -1 | 0 | 1;
  bomb: boolean;
  action: boolean;
}

export const IDLE: Command = { dx: 0, dy: 0, bomb: false, action: false };

export interface Player {
  id: number;
  character: CharacterId;
  /** Centre of the player's footprint, in sub-pixels (1 px = 16). */
  x: number;
  y: number;
  facing: Dir;
  moving: boolean;
  alive: boolean;
  /** Tick on which the player died, or -1. */
  diedAt: number;
  bombs: number;
  range: number;
  speedUps: number;
  kick: boolean;
  glove: boolean;
  curse: CurseKind | null;
  curseTicks: number;
  prevBomb: boolean;
  prevAction: boolean;
  /** Spawn slot index for this round. */
  spawn: number;
}

export interface BombFlight {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  t: number;
  total: number;
}

export interface Bomb {
  id: number;
  owner: number;
  /** Centre in sub-pixels. */
  x: number;
  y: number;
  fuse: number;
  range: number;
  /** Velocity in sub-pixels per tick while kicked. */
  vx: number;
  vy: number;
  kickedBy: number;
  flight: BombFlight | null;
}

export type BlastPart = "center" | "h" | "v" | "left" | "right" | "up" | "down";

export interface Blast {
  tx: number;
  ty: number;
  ticks: number;
  part: BlastPart;
}

export interface Item {
  id: number;
  tx: number;
  ty: number;
  kind: ItemKind;
}

export interface Breaking {
  tx: number;
  ty: number;
  ticks: number;
  drop: ItemKind | null;
}

export type Phase = "countdown" | "playing" | "roundOver" | "matchOver";

export interface MatchConfig {
  mode: Mode;
  arena: string;
  winsToTakeMatch: number;
}

export interface PlayerSetup {
  id: number;
  character: CharacterId;
}

export interface GameState {
  tick: number;
  rng: number;
  config: MatchConfig;
  width: number;
  height: number;
  cells: Cell[];
  players: Player[];
  bombs: Bomb[];
  blasts: Blast[];
  items: Item[];
  breaking: Breaking[];
  nextId: number;
  phase: Phase;
  /** Ticks left in the current phase (countdown, round over). */
  phaseTicks: number;
  /** Ticks left on the round clock. */
  timeLeft: number;
  suddenDeathStep: number;
  round: number;
  wins: Record<number, number>;
  /** Winner of the last round: a player id, -1 for a draw, null while playing. */
  roundWinner: number | null;
  matchWinner: number | null;
  /** Arena gimmick state, owned by the arena's gimmick module. */
  gimmick: GimmickState;
}

export interface GimmickState {
  timer: number;
  objects: GimmickObject[];
  /** Arena specific flags, such as door state. */
  flag: number;
  /** Per-player cooldowns (warps), keyed by player id. */
  cool: Record<number, number>;
}

export interface GimmickObject {
  id: number;
  kind: "ball" | "cart" | "car" | "door" | "warp";
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Free slot for the gimmick: pair index for warps, open state for doors. */
  data: number;
}

export type SimEvent =
  | { type: "bombPlaced"; player: number; bomb: number; tx: number; ty: number }
  | { type: "bombKicked"; player: number; bomb: number }
  | { type: "bombThrown"; player: number; bomb: number }
  | { type: "exploded"; bomb: number; tx: number; ty: number }
  | { type: "blockDestroyed"; tx: number; ty: number }
  | { type: "itemSpawned"; item: number; tx: number; ty: number; kind: ItemKind }
  | { type: "itemDestroyed"; item: number; tx: number; ty: number }
  | { type: "itemPicked"; item: number; player: number; kind: ItemKind }
  | { type: "playerDied"; player: number }
  | { type: "countdown"; seconds: number }
  | { type: "roundStart"; round: number }
  | { type: "go" }
  | { type: "suddenDeath" }
  | { type: "blockDropped"; tx: number; ty: number }
  | { type: "warped"; player: number }
  | { type: "gimmick"; kind: string }
  | { type: "roundOver"; winner: number }
  | { type: "matchOver"; winner: number };
