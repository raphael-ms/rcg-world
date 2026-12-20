import { BALANCE, arenaById } from "@vb/data";
import { GRID_SIZE, isPillar, setCell } from "./grid.ts";
import { nextRandom } from "./rng.ts";
import { FLOOR, HARD, SOFT, type Cell, type GameState, type Mode } from "./types.ts";

/** Spawn tiles in the order they are handed out, so small games use far-apart corners first. */
export function spawnPoints(mode: Mode): { x: number; y: number }[] {
  const { width: w, height: h } = GRID_SIZE[mode];
  const corners = [
    { x: 1, y: 1 },
    { x: w - 2, y: h - 2 },
    { x: w - 2, y: 1 },
    { x: 1, y: h - 2 },
  ];
  if (mode === "standard") return [...corners, { x: (w - 1) / 2, y: (h - 1) / 2 }];
  const midX = (w - 1) / 2;
  const midY = (h - 1) / 2;
  return [...corners, { x: midX, y: 1 }, { x: midX, y: h - 2 }, { x: 1, y: midY }, { x: w - 2, y: midY }];
}

export function landmarkCells(arenaId: string, width: number, height: number): { x: number; y: number }[] {
  const out = new Map<string, { x: number; y: number }>();
  for (const p of arenaById(arenaId).landmarks) {
    for (const x of [p.x, width - 1 - p.x]) for (const y of [p.y, height - 1 - p.y]) out.set(`${x},${y}`, { x, y });
  }
  return [...out.values()];
}

/** Cells that must stay empty: each spawn and its open orthogonal neighbours. */
export function spawnSafeCells(mode: Mode): Set<string> {
  const { width, height } = GRID_SIZE[mode];
  const safe = new Set<string>();
  for (const s of spawnPoints(mode)) {
    safe.add(`${s.x},${s.y}`);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const x = s.x + dx;
      const y = s.y + dy;
      if (!isPillar(x, y, width, height)) safe.add(`${x},${y}`);
    }
  }
  return safe;
}

/** Fill the grid: border, pillars, landmarks, then seeded soft blocks. */
export function generateArena(s: GameState, reserved: Set<string> = new Set()): void {
  const { mode, arena } = s.config;
  const { width, height } = GRID_SIZE[mode];
  s.width = width;
  s.height = height;
  s.cells = new Array<Cell>(width * height).fill(FLOOR);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (isPillar(x, y, width, height)) setCell(s, x, y, HARD);
  for (const p of landmarkCells(arena, width, height)) setCell(s, p.x, p.y, HARD);

  const safe = spawnSafeCells(mode);
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const key = `${x},${y}`;
      if (s.cells[y * width + x] !== FLOOR || safe.has(key) || reserved.has(key)) continue;
      if (nextRandom(s) < BALANCE.softBlockDensity) setCell(s, x, y, SOFT);
    }
  }
}
