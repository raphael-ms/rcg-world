import { describe, expect, it } from "vitest";
import { BALANCE } from "@vb/data";
import { HARD, createGame, spiralOrder, step, type Command, type GameState } from "../src/index.ts";
import { cmd, emptyArena, place, run } from "./helpers.ts";

describe("round flow", () => {
  it("counts down 3 seconds before play starts", () => {
    const s = createGame({}, [{ id: 1, character: "calebe" }, { id: 2, character: "beto" }], 1);
    const events = [];
    for (let i = 0; i < BALANCE.countdownTicks; i++) events.push(...step(s, {}).events);
    expect(events.filter((e) => e.type === "countdown").map((e) => (e as { seconds: number }).seconds)).toEqual([3, 2, 1]);
    expect(events.at(-1)).toEqual({ type: "go" });
    expect(s.phase).toBe("playing");
  });

  it("freezes players during the countdown", () => {
    const s = createGame({}, [{ id: 1, character: "calebe" }], 1);
    const x = s.players[0]!.x;
    step(s, { 1: cmd({ dx: 1 }) });
    expect(s.players[0]!.x).toBe(x);
  });

  it("spirals from the outside in over every inner cell", () => {
    const order = spiralOrder(15, 13);
    expect(order).toHaveLength(13 * 11);
    expect(order.slice(0, 3)).toEqual([{ x: 1, y: 1 }, { x: 2, y: 1 }, { x: 3, y: 1 }]);
    expect(new Set(order.map((p) => `${p.x},${p.y}`)).size).toBe(13 * 11);
    expect(order.at(-1)!.y).toBe(6); // the middle row closes last
  });

  it("starts sudden death at 1:00 left and crushes players under falling blocks", () => {
    const s = emptyArena(2);
    place(s, 1, 1, 1);
    place(s, 2, 7, 5);
    s.timeLeft = BALANCE.suddenDeathAtTicksLeft + 1;
    const events = run(s, 2, () => ({}));
    expect(events.some((e) => e.type === "suddenDeath")).toBe(true);
    expect(s.cells[1 * s.width + 1]).toBe(HARD);
    expect(s.players[0]!.alive).toBe(false);
    expect(s.phase).toBe("roundOver");
    expect(s.roundWinner).toBe(2);
  });

  it("gives the round to the last player standing", () => {
    const s = emptyArena(2);
    s.players[1]!.alive = false;
    const events = run(s, 1, () => ({}));
    expect(events).toContainEqual({ type: "roundOver", winner: 1 });
    expect(s.wins[1]).toBe(1);
  });

  it("calls a draw when the last players die in the same tick", () => {
    const s = emptyArena(2);
    place(s, 1, 4, 5);
    place(s, 2, 6, 5);
    s.bombs.push({ id: 50, owner: 1, x: 5 * 384 + 192, y: 5 * 384 + 192, fuse: 1, range: 2, vx: 0, vy: 0, kickedBy: 0, flight: null });
    const events = run(s, 1, () => ({}));
    expect(events).toContainEqual({ type: "roundOver", winner: -1 });
    expect(s.wins[1]).toBe(0);
    expect(s.wins[2]).toBe(0);
  });

  it("plays best of 3: the first to 2 round wins takes the match", () => {
    const s = emptyArena(2);
    const killP2 = () => {
      s.players[1]!.alive = false;
      run(s, 1, () => ({}));
      run(s, BALANCE.roundOverTicks, () => ({}));
    };
    killP2();
    expect(s.round).toBe(2);
    expect(s.phase).toBe("countdown");
    run(s, BALANCE.countdownTicks, () => ({}));
    const events: { type: string }[] = [];
    s.players[1]!.alive = false;
    events.push(...run(s, 1, () => ({})));
    events.push(...run(s, BALANCE.roundOverTicks, () => ({})));
    expect(s.phase).toBe("matchOver");
    expect(s.matchWinner).toBe(1);
    expect(events).toContainEqual({ type: "matchOver", winner: 1 });
  });
});

/** Seeded pseudo-random inputs for a replay. */
function scripted(seed: number) {
  let r = seed;
  const next = () => (r = (Math.imul(r, 1103515245) + 12345) & 0x7fffffff);
  const held = new Map<number, Command>();
  return (s: GameState): Record<number, Command> => {
    const out: Record<number, Command> = {};
    for (const p of s.players) {
      if (s.tick % 12 === 0 || !held.has(p.id)) {
        const n = next();
        const dir = n % 5;
        held.set(p.id, {
          dx: dir === 1 ? 1 : dir === 2 ? -1 : 0,
          dy: dir === 3 ? 1 : dir === 4 ? -1 : 0,
          bomb: (n >> 4) % 7 === 0,
          action: (n >> 8) % 11 === 0,
        });
      }
      out[p.id] = held.get(p.id)!;
    }
    return out;
  };
}

function replay(seed: number) {
  const s = createGame({}, [
    { id: 1, character: "calebe" },
    { id: 2, character: "rodrigo" },
    { id: 3, character: "beto" },
  ], seed);
  const input = scripted(seed * 31 + 7);
  let guard = 0;
  while (s.phase !== "matchOver" && guard++ < 200_000) step(s, input(s));
  return s;
}

describe("determinism", () => {
  it("gives the same winner and final state for the same seed and inputs", () => {
    for (const seed of [1, 2, 3]) {
      const a = replay(seed);
      const b = replay(seed);
      expect(a.phase).toBe("matchOver");
      expect(a.matchWinner).toBe(b.matchWinner);
      expect(a.tick).toBe(b.tick);
      expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    }
  });
});
