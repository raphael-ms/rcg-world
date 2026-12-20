import { BALANCE } from "@vb/data";
import { generateArena, spawnPoints } from "./arena.ts";
import { gimmickReserved, initGimmick } from "./gimmicks.ts";
import { GRID_SIZE, center } from "./grid.ts";
import type { GameState, MatchConfig, Player, PlayerSetup } from "./types.ts";

export const DEFAULT_CONFIG: MatchConfig = { mode: "standard", arena: "castelo", winsToTakeMatch: BALANCE.winsToTakeMatch };

export function maxPlayers(mode: MatchConfig["mode"]): number {
  return spawnPoints(mode).length;
}

function freshPlayer(setup: PlayerSetup, spawn: number, mode: MatchConfig["mode"]): Player {
  const sp = spawnPoints(mode)[spawn]!;
  return {
    id: setup.id,
    character: setup.character,
    x: center(sp.x),
    y: center(sp.y),
    facing: "down",
    moving: false,
    alive: true,
    diedAt: -1,
    bombs: BALANCE.startBombs,
    range: BALANCE.startRange,
    speedUps: 0,
    kick: false,
    glove: false,
    curse: null,
    curseTicks: 0,
    prevBomb: false,
    prevAction: false,
    spawn,
  };
}

/** Reset the arena and players for a new round, keeping match score. */
export function startRound(s: GameState): void {
  generateArena(s, gimmickReserved(s.config.arena, s.config.mode));
  const setups = s.players.map((p) => ({ id: p.id, character: p.character }));
  s.players = setups.map((setup, i) => freshPlayer(setup, i, s.config.mode));
  s.bombs = [];
  s.blasts = [];
  s.items = [];
  s.breaking = [];
  s.phase = "countdown";
  s.phaseTicks = BALANCE.countdownTicks;
  s.timeLeft = BALANCE.roundTicks;
  s.suddenDeathStep = 0;
  s.roundWinner = null;
  s.round += 1;
  s.gimmick = initGimmick(s);
}

export function createGame(config: Partial<MatchConfig>, players: PlayerSetup[], seed: number): GameState {
  const cfg = { ...DEFAULT_CONFIG, ...config };
  if (players.length > maxPlayers(cfg.mode)) throw new Error(`too many players for ${cfg.mode}`);
  const { width, height } = GRID_SIZE[cfg.mode];
  const s: GameState = {
    tick: 0,
    rng: seed | 0,
    config: cfg,
    width,
    height,
    cells: [],
    players: players.map((p, i) => freshPlayer(p, i, cfg.mode)),
    bombs: [],
    blasts: [],
    items: [],
    breaking: [],
    nextId: 1,
    phase: "countdown",
    phaseTicks: 0,
    timeLeft: 0,
    suddenDeathStep: 0,
    round: 0,
    wins: Object.fromEntries(players.map((p) => [p.id, 0])),
    roundWinner: null,
    matchWinner: null,
    gimmick: { timer: 0, objects: [], flag: 0, cool: {} },
  };
  startRound(s);
  return s;
}
