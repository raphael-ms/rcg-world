import { describe, expect, it } from "vitest";
import { BALANCE } from "@vb/data";
import { center, tileOf } from "../src/index.ts";
import { SOFT, cmd, emptyArena, hold, place, run, setCell } from "./helpers.ts";

const blastTiles = (s: ReturnType<typeof emptyArena>) => s.blasts.map((b) => `${b.tx},${b.ty}`).sort();

/** Place a bomb for player 1 at a tile, then move the player far away. */
function bombAt(s: ReturnType<typeof emptyArena>, tx: number, ty: number, id = 1) {
  place(s, id, tx, ty);
  run(s, 1, () => ({ [id]: cmd({ bomb: true }) }));
  run(s, 1, () => ({}));
  return s.bombs[s.bombs.length - 1]!;
}

function park(s: ReturnType<typeof emptyArena>, id: number) {
  place(s, id, 13, 11);
}

describe("bombs and blasts", () => {
  it("places one bomb per press, up to the player's bomb count", () => {
    const s = emptyArena();
    place(s, 1, 1, 1);
    run(s, 5, hold(1, { bomb: true }));
    expect(s.bombs).toHaveLength(1);
    expect([tileOf(s.bombs[0]!.x), tileOf(s.bombs[0]!.y)]).toEqual([1, 1]);
    place(s, 1, 3, 1);
    run(s, 1, hold(1, { bomb: false }));
    run(s, 1, hold(1, { bomb: true }));
    expect(s.bombs).toHaveLength(1);
  });

  it("explodes after the fuse with the player's range in 4 directions", () => {
    const s = emptyArena();
    bombAt(s, 5, 5);
    park(s, 1);
    run(s, BALANCE.fuseTicks, () => ({}));
    expect(s.bombs).toHaveLength(0);
    // Range 2: x 3..7 on row 5, y 3..7 on column 5.
    expect(blastTiles(s)).toEqual(["3,5", "4,5", "5,3", "5,4", "5,5", "5,6", "5,7", "6,5", "7,5"]);
    const parts = Object.fromEntries(s.blasts.map((b) => [`${b.tx},${b.ty}`, b.part]));
    expect(parts["5,5"]).toBe("center");
    expect(parts["4,5"]).toBe("h");
    expect(parts["3,5"]).toBe("left");
    expect(parts["5,7"]).toBe("down");
  });

  it("stops at hard blocks", () => {
    const s = emptyArena();
    bombAt(s, 2, 1); // between pillars: up is the border, down is a pillar
    park(s, 1);
    run(s, BALANCE.fuseTicks, () => ({}));
    expect(blastTiles(s)).toEqual(["1,1", "2,1", "3,1", "4,1"]);
  });

  it("destroys the first soft block in its way and stops there", () => {
    const s = emptyArena();
    setCell(s, 4, 5, SOFT);
    setCell(s, 3, 5, SOFT);
    bombAt(s, 5, 5);
    park(s, 1);
    run(s, BALANCE.fuseTicks, () => ({}));
    expect(blastTiles(s)).not.toContain("4,5");
    expect(s.cells[5 * s.width + 4]).toBe(0);
    expect(s.cells[5 * s.width + 3]).toBe(SOFT);
    expect(s.breaking.map((b) => `${b.tx},${b.ty}`)).toEqual(["4,5"]);
    run(s, BALANCE.blastTicks, () => ({}));
    expect(s.blasts).toHaveLength(0);
    expect(s.breaking).toHaveLength(0);
  });

  it("sets off other bombs in range at once (chain reaction)", () => {
    const s = emptyArena(2);
    park(s, 1);
    place(s, 2, 13, 1);
    const mk = (id: number, tx: number, fuse: number) =>
      s.bombs.push({ id, owner: 1, x: center(tx), y: center(1), fuse, range: 2, vx: 0, vy: 0, kickedBy: 0, flight: null });
    mk(100, 1, 2);
    mk(101, 3, 120);
    mk(102, 5, 120);
    run(s, 1, () => ({}));
    expect(s.bombs).toHaveLength(3);
    const events = run(s, 1, () => ({}));
    expect(events.filter((e) => e.type === "exploded")).toHaveLength(3);
    expect(s.bombs).toHaveLength(0);
    expect(blastTiles(s)).toContain("7,1");
  });

  it("lets a player walk off their new bomb but not back onto it", () => {
    const s = emptyArena();
    place(s, 1, 1, 1);
    run(s, 1, hold(1, { bomb: true }));
    run(s, 40, hold(1, { dx: 1 }));
    expect(tileOf(s.players[0]!.x)).toBeGreaterThanOrEqual(2);
    run(s, 40, hold(1, { dx: -1 }));
    expect(s.players[0]!.x).toBe(center(2));
  });

  it("kills a player touching a blast", () => {
    const s = emptyArena(2);
    bombAt(s, 5, 5, 1);
    park(s, 1);
    place(s, 2, 5, 7);
    const events = run(s, BALANCE.fuseTicks, () => ({}));
    expect(events).toContainEqual({ type: "playerDied", player: 2 });
    expect(s.players[1]!.alive).toBe(false);
  });

  it("destroys a power-up lying in the blast", () => {
    const s = emptyArena();
    s.items.push({ id: 999, tx: 6, ty: 5, kind: "fireUp" });
    bombAt(s, 5, 5);
    park(s, 1);
    run(s, BALANCE.fuseTicks, () => ({}));
    expect(s.items).toHaveLength(0);
    expect(blastTiles(s)).not.toContain("7,5");
  });

  it("drops power-ups from about 30% of destroyed soft blocks", () => {
    let drops = 0;
    let total = 0;
    for (let seed = 0; seed < 40; seed++) {
      const s = emptyArena();
      s.rng = seed;
      for (const [x, y] of [[4, 5], [6, 5], [5, 4], [5, 6]]) setCell(s, x!, y!, SOFT);
      bombAt(s, 5, 5);
      park(s, 1);
      run(s, BALANCE.fuseTicks + BALANCE.blastTicks, () => ({}));
      total += 4;
      drops += s.items.length;
    }
    expect(drops / total).toBeGreaterThan(0.18);
    expect(drops / total).toBeLessThan(0.42);
  });

  it("kicks a bomb until it hits something", () => {
    const s = emptyArena();
    s.players[0]!.kick = true;
    bombAt(s, 3, 1);
    place(s, 1, 1, 1);
    run(s, 120, hold(1, { dx: 1 }));
    const b = s.bombs[0]!;
    expect(b.vx).toBe(0);
    expect(tileOf(b.x)).toBe(13); // slid to the far wall
  });

  it("stops a kicked bomb with the action button", () => {
    const s = emptyArena();
    s.players[0]!.kick = true;
    bombAt(s, 3, 1);
    place(s, 1, 1, 1);
    run(s, 16, hold(1, { dx: 1 }));
    expect(s.bombs[0]!.vx).toBeGreaterThan(0);
    run(s, 1, hold(1, { action: true }));
    expect(s.bombs[0]!.vx).toBe(0);
    expect(tileOf(s.bombs[0]!.x)).toBeLessThan(13);
  });

  it("throws a bomb 3 tiles over obstacles with the glove", () => {
    const s = emptyArena();
    s.players[0]!.glove = true;
    setCell(s, 2, 1, SOFT);
    place(s, 1, 1, 1);
    s.players[0]!.facing = "right";
    run(s, 1, hold(1, { bomb: true }));
    run(s, 1, hold(1, { action: true }));
    expect(s.bombs[0]!.flight).not.toBeNull();
    run(s, BALANCE.throwTicks, () => ({}));
    expect(s.bombs[0]!.flight).toBeNull();
    expect([tileOf(s.bombs[0]!.x), tileOf(s.bombs[0]!.y)]).toEqual([4, 1]);
  });
});
