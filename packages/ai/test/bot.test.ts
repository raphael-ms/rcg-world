import { describe, expect, it } from "vitest";
import { BALANCE, type CharacterId } from "@vb/data";
import { createGame, step, type GameState, type SimEvent } from "@vb/sim";
import { Bot, dangerMap, type Difficulty } from "../src/index.ts";

const CAST: CharacterId[] = ["calebe", "rodrigo", "beto", "marcus", "almerindo"];

function botMatch(n: number, difficulty: Difficulty, seed: number, ticks: number) {
  const s = createGame({}, CAST.slice(0, n).map((c, i) => ({ id: i + 1, character: c })), seed);
  s.config.winsToTakeMatch = 99; // keep playing rounds
  const bots = s.players.map((p) => new Bot(p.id, difficulty, seed * 13 + p.id));
  const events: SimEvent[] = [];
  const deaths: { player: number; byOwnBomb: boolean }[] = [];
  const lastBlastOwners = new Map<number, Set<number>>();
  for (let t = 0; t < ticks; t++) {
    const cmds = Object.fromEntries(bots.map((b) => [b.playerId, b.command(s)]));
    const bombOwners = new Map(s.bombs.map((b) => [b.id, b.owner]));
    const ev = step(s, cmds).events;
    for (const e of ev) {
      if (e.type === "exploded") {
        const owner = bombOwners.get(e.bomb);
        if (owner !== undefined) {
          const set = lastBlastOwners.get(s.tick) ?? new Set();
          set.add(owner);
          lastBlastOwners.set(s.tick, set);
        }
      }
      if (e.type === "playerDied") {
        const recent = new Set<number>();
        for (let k = s.tick - BALANCE.blastTicks; k <= s.tick; k++) for (const o of lastBlastOwners.get(k) ?? []) recent.add(o);
        deaths.push({ player: e.player, byOwnBomb: recent.size === 1 && recent.has(e.player) });
      }
    }
    events.push(...ev);
  }
  return { s, events, deaths };
}

describe("danger map", () => {
  it("marks a bomb's blast tiles with the time until it explodes", () => {
    const s: GameState = createGame({}, [{ id: 1, character: "calebe" }], 1);
    s.cells = s.cells.map((c) => (c === 2 ? 0 : c));
    s.bombs.push({ id: 9, owner: 1, x: 5 * 384 + 192, y: 5 * 384 + 192, fuse: 100, range: 2, vx: 0, vy: 0, kickedBy: 0, flight: null });
    const m = dangerMap(s);
    expect(m.get(5 * s.width + 5)).toBe(100);
    expect(m.get(5 * s.width + 7)).toBe(100);
    expect(m.has(5 * s.width + 8)).toBe(false);
  });

  it("propagates chain reactions to the earliest fuse", () => {
    const s: GameState = createGame({}, [{ id: 1, character: "calebe" }], 1);
    s.cells = s.cells.map((c) => (c === 2 ? 0 : c));
    const at = (x: number) => x * 384 + 192;
    s.bombs.push({ id: 9, owner: 1, x: at(3), y: at(1), fuse: 10, range: 2, vx: 0, vy: 0, kickedBy: 0, flight: null });
    s.bombs.push({ id: 10, owner: 1, x: at(5), y: at(1), fuse: 120, range: 2, vx: 0, vy: 0, kickedBy: 0, flight: null });
    expect(dangerMap(s).get(1 * s.width + 7)).toBe(10);
  });
});

describe("bots", () => {
  it("a lone bot digs, bombs and survives its own bombs", () => {
    for (const seed of [1, 2, 3]) {
      const { s, events } = botMatch(1, "hard", seed, 60 * 60);
      expect(events.filter((e) => e.type === "bombPlaced").length, `seed ${seed}`).toBeGreaterThan(5);
      expect(s.players[0]!.alive, `seed ${seed}`).toBe(true);
    }
  });

  it("Hard bots almost never blow themselves up", () => {
    let suicides = 0;
    let bombs = 0;
    for (const seed of [11, 12, 13, 14]) {
      const r = botMatch(4, "hard", seed, 60 * 90);
      suicides += r.deaths.filter((d) => d.byOwnBomb).length;
      bombs += r.events.filter((e) => e.type === "bombPlaced").length;
    }
    expect(bombs).toBeGreaterThan(50);
    expect(suicides / bombs).toBeLessThan(0.02);
  });

  it("bot matches finish rounds", () => {
    const { events } = botMatch(4, "normal", 5, 60 * 200);
    expect(events.filter((e) => e.type === "roundOver").length).toBeGreaterThan(0);
  });
});
