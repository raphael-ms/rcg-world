/** Frame indexes inside the generated sprite sheets (24x24 frames, 8 per row). */
export const TILESET = {
  columns: 8,
  floor: 0,
  floorAlt: 1,
  border: 2,
  hard: 3,
  soft: 4,
  softBreaking: [5, 6, 7, 8],
  /** Gimmick object frames: meaning depends on the arena (ball, door closed/open, bus stop, cart, car). */
  gimmick: [9, 10, 11, 12],
  shadow: 13,
  count: 14,
} as const;

export const FX = {
  columns: 8,
  bomb: [0, 1, 2],
  /** Blast parts, 4 frames each from strong to fading. */
  blast: {
    center: [3, 4, 5, 6],
    h: [7, 8, 9, 10],
    v: [11, 12, 13, 14],
    left: [15, 16, 17, 18],
    right: [19, 20, 21, 22],
    up: [23, 24, 25, 26],
    down: [27, 28, 29, 30],
  },
  /** Items, 2 frames each (normal, blink), in ITEM_KINDS order. */
  itemBase: 32,
  fallingBlock: 46,
  fallingShadow: 47,
  count: 48,
} as const;
