import { describe, expect, it } from "vitest";
import { center, tileOf } from "../src/index.ts";
import { HARD, SOFT, T, emptyArena, hold, place, run, setCell } from "./helpers.ts";

const player = (s: ReturnType<typeof emptyArena>) => s.players[0]!;

describe("movement", () => {
  it("walks at 1.5 px per tick along an open lane", () => {
    const s = emptyArena();
    place(s, 1, 1, 1);
    run(s, 10, hold(1, { dx: 1 }));
    expect(player(s).x).toBe(center(1) + 10 * 24);
    expect(player(s).y).toBe(center(1));
    expect(player(s).facing).toBe("right");
  });

  it("stops at the centre of the tile before a hard block", () => {
    const s = emptyArena();
    place(s, 1, 1, 1);
    run(s, 200, hold(1, { dy: -1 }));
    expect(player(s).y).toBe(center(1));
    run(s, 200, hold(1, { dx: -1 }));
    expect(player(s).x).toBe(center(1));
  });

  it("cannot walk into a soft block", () => {
    const s = emptyArena();
    place(s, 1, 1, 1);
    setCell(s, 2, 1, SOFT);
    run(s, 60, hold(1, { dx: 1 }));
    expect(player(s).x).toBe(center(1));
    expect(player(s).moving).toBe(false);
  });

  it("cannot move down a column blocked by pillars when off lane", () => {
    const s = emptyArena();
    place(s, 1, 1, 1);
    // Walk half a tile right: now between columns 1 and 2. Column 2 has a pillar at row 2.
    run(s, 4, hold(1, { dx: 1 }));
    const x = player(s).x;
    expect(x - center(1)).toBe(96); // 6 px, within corner assist
    run(s, 1, hold(1, { dy: 1 }));
    // Corner assist slides back toward column 1, whose cell below is open.
    expect(player(s).x).toBeLessThan(x);
    expect(player(s).y).toBe(center(1));
  });

  it("slides round corners: pushing down while slightly past a column snaps onto it", () => {
    const s = emptyArena();
    place(s, 1, 3, 1);
    run(s, 2, hold(1, { dx: 1 })); // 3 px past column 3
    run(s, 30, hold(1, { dy: 1 }));
    expect(player(s).x).toBe(center(3));
    expect(tileOf(player(s).y)).toBeGreaterThan(1);
  });

  it("does not assist when too far off the lane", () => {
    const s = emptyArena();
    place(s, 1, 3, 1);
    s.players[0]!.x = center(3) + 11 * 16; // 11 px off, assist is 10
    run(s, 5, hold(1, { dy: 1 }));
    expect(player(s).y).toBe(center(1));
  });

  it("takes a corner when holding two directions", () => {
    const s = emptyArena();
    place(s, 1, 1, 1);
    s.players[0]!.facing = "right";
    setCell(s, 4, 1, HARD);
    run(s, 120, hold(1, { dx: 1, dy: 1 }));
    // Keeps going right until blocked at column 3, then turns down.
    expect(player(s).x).toBe(center(3));
    expect(tileOf(player(s).y)).toBeGreaterThan(1);
  });

  it("never stands inside a hard block after a long random walk", () => {
    const s = emptyArena();
    place(s, 1, 1, 1);
    let r = 99;
    const rnd = () => ((r = (r * 1103515245 + 12345) & 0x7fffffff) % 3) - 1;
    let c = { dx: 0, dy: 0 };
    for (let i = 0; i < 4000; i++) {
      if (i % 20 === 0) c = { dx: rnd(), dy: rnd() };
      run(s, 1, hold(1, c as { dx: -1 | 0 | 1; dy: -1 | 0 | 1 }));
      const p = player(s);
      for (const [ox, oy] of [[-11, 0], [11, 0], [0, -11], [0, 11]]) {
        const tx = tileOf(p.x + ox! * 16);
        const ty = tileOf(p.y + oy! * 16);
        expect(s.cells[ty * s.width + tx], `tick ${i}`).not.toBe(HARD);
      }
      expect((p.x - T / 2) % T === 0 || (p.y - T / 2) % T === 0, "on a lane").toBe(true);
    }
  });
});
