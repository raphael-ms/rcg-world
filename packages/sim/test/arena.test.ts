import { describe, expect, it } from "vitest";
import { ARENAS } from "@vb/data";
import { FLOOR, HARD, SOFT, cellAt, createGame, spawnPoints, spawnSafeCells, type GameState, type Mode } from "../src/index.ts";

function game(mode: Mode = "standard", arena = "castelo", seed = 42): GameState {
  return createGame({ mode, arena }, [{ id: 1, character: "calebe" }], seed);
}

function reachableNonHard(s: GameState): boolean {
  const start = spawnPoints(s.config.mode)[0]!;
  const seen = new Set([`${start.x},${start.y}`]);
  const queue = [start];
  while (queue.length) {
    const { x, y } = queue.shift()!;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx!;
      const ny = y + dy!;
      const key = `${nx},${ny}`;
      if (seen.has(key) || cellAt(s, nx, ny) === HARD) continue;
      seen.add(key);
      queue.push({ x: nx, y: ny });
    }
  }
  return s.cells.every((c, i) => c === HARD || seen.has(`${i % s.width},${Math.floor(i / s.width)}`));
}

describe("arena generation", () => {
  it("builds 15x13 standard and 21x13 battle grids", () => {
    expect([game().width, game().height]).toEqual([15, 13]);
    expect([game("battle8").width, game("battle8").height]).toEqual([21, 13]);
  });

  it("has a solid border and pillars where x and y are both even", () => {
    const s = game();
    for (let x = 0; x < s.width; x++) expect([cellAt(s, x, 0), cellAt(s, x, s.height - 1)]).toEqual([HARD, HARD]);
    for (let y = 0; y < s.height; y++) expect([cellAt(s, 0, y), cellAt(s, s.width - 1, y)]).toEqual([HARD, HARD]);
    expect(cellAt(s, 2, 2)).toBe(HARD);
    expect(cellAt(s, 12, 10)).toBe(HARD);
  });

  it("keeps every spawn and its neighbours clear", () => {
    for (const mode of ["standard", "battle8"] as const) {
      const s = game(mode);
      for (const key of spawnSafeCells(mode)) {
        const [x, y] = key.split(",").map(Number);
        expect(cellAt(s, x!, y!), `${mode} ${key}`).toBe(FLOOR);
      }
    }
  });

  it("puts 5 spawns in standard and 8 in battle mode", () => {
    expect(spawnPoints("standard")).toEqual([
      { x: 1, y: 1 }, { x: 13, y: 11 }, { x: 13, y: 1 }, { x: 1, y: 11 }, { x: 7, y: 6 },
    ]);
    expect(spawnPoints("battle8")).toHaveLength(8);
  });

  it("fills about 70% of free cells with soft blocks", () => {
    const s = game();
    const free = s.cells.filter((c) => c !== HARD).length - spawnSafeCells("standard").size;
    const soft = s.cells.filter((c) => c === SOFT).length;
    expect(soft / free).toBeGreaterThan(0.6);
    expect(soft / free).toBeLessThan(0.8);
  });

  it("is deterministic for a seed and differs across seeds", () => {
    expect(game("standard", "castelo", 7).cells).toEqual(game("standard", "castelo", 7).cells);
    expect(game("standard", "castelo", 7).cells).not.toEqual(game("standard", "castelo", 8).cells);
  });

  it("keeps every arena's open space connected in both sizes", () => {
    for (const a of ARENAS) for (const mode of ["standard", "battle8"] as const) {
      expect(reachableNonHard(game(mode, a.id)), `${a.id} ${mode}`).toBe(true);
    }
  });
});
