/**
 * Every tunable number of the game. Change values here, not in code.
 * Times are in ticks (60 per second) unless the name says otherwise.
 */
export const TICK_RATE = 60;
export const TILE = 24;

const s = (seconds: number) => Math.round(seconds * TICK_RATE);

export const BALANCE = {
  tickRate: TICK_RATE,
  tile: TILE,

  // Players. Speeds are in sub-pixels per tick, 1 px = 16 sub-pixels.
  subPixels: 16,
  startSpeed: 24, // 1.5 px per tick
  speedPerPickup: 4, // 0.25 px per tick
  maxSpeedPickups: 8,
  cornerAssistPx: 10, // how far off a lane we still slide the player round a corner

  // Bombs and blasts.
  startBombs: 1,
  maxBombs: 8,
  startRange: 2,
  maxRange: 8,
  fuseTicks: s(2.5),
  blastTicks: s(0.5),
  kickSpeed: 64, // sub-pixels per tick for a kicked bomb (4 px)
  throwDistance: 3,
  throwTicks: s(0.4),

  // Arena generation.
  softBlockDensity: 0.7,
  itemDropChance: 0.3,
  itemWeights: {
    bombUp: 30,
    fireUp: 30,
    speedUp: 20,
    fullFire: 3,
    kick: 8,
    glove: 6,
    curse: 6,
  },

  // Curse.
  curseTicks: s(10),
  curseSlowSpeed: 12,
  curseTinyRange: 1,

  // Round flow.
  countdownTicks: s(3),
  roundTicks: s(180),
  suddenDeathAtTicksLeft: s(60),
  suddenDeathIntervalTicks: s(0.25),
  roundOverTicks: s(3),
  winsToTakeMatch: 2,
  deathAnimTicks: s(1),

  // Arena gimmicks.
  ballIntervalTicks: s(20),
  doorIntervalTicks: s(10),
  cartIntervalTicks: s(12),
  carIntervalTicks: s(25),
  warpCooldownTicks: s(1),
} as const;

export type ItemKind = keyof typeof BALANCE.itemWeights;
export const ITEM_KINDS = Object.keys(BALANCE.itemWeights) as ItemKind[];
