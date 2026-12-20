import { describe, expect, it } from "vitest";
import { BALANCE } from "@vb/data";
import { playerSpeed } from "../src/index.ts";
import { emptyArena, hold, place, run } from "./helpers.ts";

function pick(kind: Parameters<typeof put>[1], times = 1) {
  const s = emptyArena();
  for (let i = 0; i < times; i++) put(s, kind);
  return s.players[0]!;
}

function put(s: ReturnType<typeof emptyArena>, kind: "bombUp" | "fireUp" | "speedUp" | "fullFire" | "kick" | "glove" | "curse") {
  s.items.push({ id: s.nextId++, tx: 1, ty: 1, kind });
  place(s, 1, 1, 1);
  run(s, 1, () => ({}));
}

describe("power-ups", () => {
  it("Bomb Up adds a bomb, up to 8", () => {
    expect(pick("bombUp").bombs).toBe(2);
    expect(pick("bombUp", 12).bombs).toBe(BALANCE.maxBombs);
  });

  it("Fire Up adds range, up to 8; Full Fire maxes it", () => {
    expect(pick("fireUp").range).toBe(3);
    expect(pick("fireUp", 12).range).toBe(BALANCE.maxRange);
    expect(pick("fullFire").range).toBe(BALANCE.maxRange);
  });

  it("Speed Up adds 0.25 px per tick, up to 8 pickups", () => {
    expect(playerSpeed(pick("speedUp"))).toBe(24 + 4);
    expect(playerSpeed(pick("speedUp", 12))).toBe(24 + 4 * 8);
  });

  it("Kick and Glove are flags", () => {
    expect(pick("kick").kick).toBe(true);
    expect(pick("glove").glove).toBe(true);
  });

  it("Curse lasts 10 seconds", () => {
    const s = emptyArena();
    put(s, "curse");
    const p = s.players[0]!;
    expect(p.curse).not.toBeNull();
    run(s, BALANCE.curseTicks, () => ({}));
    expect(p.curse).toBeNull();
  });

  it("the nonstop curse drops bombs while walking", () => {
    const s = emptyArena();
    const p = s.players[0]!;
    p.curse = "nonstop";
    p.curseTicks = 600;
    p.bombs = 3;
    place(s, 1, 1, 1);
    run(s, 60, hold(1, { dx: 1 }));
    expect(s.bombs.length).toBeGreaterThan(1);
  });
});
