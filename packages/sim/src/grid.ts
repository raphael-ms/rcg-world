import { BALANCE } from "@vb/data";
import { FLOOR, HARD, type Cell, type Dir, type GameState } from "./types.ts";

export const SUB = BALANCE.subPixels;
export const TILE_SUB = BALANCE.tile * SUB;
export const HALF_TILE = TILE_SUB / 2;

export const GRID_SIZE = {
  standard: { width: 15, height: 13 },
  battle8: { width: 21, height: 13 },
} as const;

export const DIRS: Record<Dir, { dx: -1 | 0 | 1; dy: -1 | 0 | 1 }> = {
  down: { dx: 0, dy: 1 },
  up: { dx: 0, dy: -1 },
  left: { dx: -1, dy: 0 },
  right: { dx: 1, dy: 0 },
};

export function dirOf(dx: number, dy: number): Dir {
  if (dx < 0) return "left";
  if (dx > 0) return "right";
  if (dy < 0) return "up";
  return "down";
}

export const center = (t: number) => t * TILE_SUB + HALF_TILE;
export const tileOf = (sub: number) => Math.floor(sub / TILE_SUB);

export function inBounds(s: GameState, tx: number, ty: number): boolean {
  return tx >= 0 && ty >= 0 && tx < s.width && ty < s.height;
}

export function cellAt(s: GameState, tx: number, ty: number): Cell {
  return inBounds(s, tx, ty) ? s.cells[ty * s.width + tx]! : HARD;
}

export function setCell(s: GameState, tx: number, ty: number, cell: Cell): void {
  if (inBounds(s, tx, ty)) s.cells[ty * s.width + tx] = cell;
}

export function bombAt(s: GameState, tx: number, ty: number) {
  return s.bombs.find((b) => !b.flight && tileOf(b.x) === tx && tileOf(b.y) === ty);
}

export function isBreaking(s: GameState, tx: number, ty: number): boolean {
  return s.breaking.some((b) => b.tx === tx && b.ty === ty);
}

/** Can a player walk into this tile? Hard, soft and breaking blocks, closed doors and bombs block. */
export function walkable(s: GameState, tx: number, ty: number): boolean {
  if (cellAt(s, tx, ty) !== FLOOR) return false;
  if (isBreaking(s, tx, ty)) return false;
  if (bombAt(s, tx, ty)) return false;
  if (s.gimmick.objects.some((o) => o.kind === "door" && o.data === 0 && o.x === tx && o.y === ty)) return false;
  return true;
}

export function isPillar(tx: number, ty: number, width: number, height: number): boolean {
  const border = tx === 0 || ty === 0 || tx === width - 1 || ty === height - 1;
  return border || (tx % 2 === 0 && ty % 2 === 0);
}

export { HARD };
