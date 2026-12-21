import { describe, expect, it } from "vitest";
import {
  AREAS,
  BALL,
  ballBlocked,
  ballSpot,
  courtRect,
  goalAt,
  AREA_IDS,
  TILE,
  areaSize,
  buildingRects,
  collides,
  doorTiles,
  interactableNear,
  PONG_AREA,
  PONG_TABLE,
  pongStand,
  isSolid,
  moveWithCollision,
  spawnPoint,
  tileAt,
  tileCenter,
  triggerAt,
  type Area,
  type AreaId,
} from "../src/index.ts";

const ROOMS = AREA_IDS.filter((id) => id !== "plaza") as Exclude<AreaId, "plaza">[];

/** Tiles reachable on foot from a start tile (4-neighbour flood fill). */
function reachable(a: Area, sx: number, sy: number): Set<string> {
  const seen = new Set([`${sx},${sy}`]);
  const queue = [[sx, sy]];
  while (queue.length) {
    const [x, y] = queue.shift()!;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x! + dx!;
      const ny = y! + dy!;
      const k = `${nx},${ny}`;
      if (seen.has(k) || isSolid(a, nx, ny)) continue;
      seen.add(k);
      queue.push([nx, ny]);
    }
  }
  return seen;
}

describe("maps", () => {
  it.each(AREA_IDS)("%s has rectangular rows and only known tiles", (id) => {
    const a = AREAS[id];
    const { width } = areaSize(a);
    for (const row of a.rows) {
      expect(row.length).toBe(width);
      expect(row).toMatch(/^[.=f@d_rehTbl~FMORAWGXsptkKcyvPISLnajqugJQNHYZ]+$/);
    }
  });

  it.each(AREA_IDS)("%s is closed by solid tiles all round, except doors", (id) => {
    const a = AREAS[id];
    const { width, height } = areaSize(a);
    for (let x = 0; x < width; x++) {
      for (const y of [0, height - 1]) if (tileAt(a, x, y) !== "e") expect(isSolid(a, x, y)).toBe(true);
    }
    for (let y = 0; y < height; y++) for (const x of [0, width - 1]) expect(isSolid(a, x, y)).toBe(true);
  });

  it.each(AREA_IDS)("every door, exit and game in %s can be reached from where players appear", (id) => {
    const a = AREAS[id];
    const s = spawnPoint(id);
    const seen = reachable(a, Math.floor(s.x / TILE), Math.floor((s.y - 1) / TILE));
    for (const d of doorTiles(id)) expect(seen.has(`${d.tx},${d.ty}`), `door ${d.tx},${d.ty}`).toBe(true);
    a.rows.forEach((row, ty) =>
      [...row].forEach((c, tx) => {
        if (c !== "G" && c !== "M" && c !== "J" && c !== "Z") return;
        const next = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => seen.has(`${tx + dx!},${ty + dy!}`));
        expect(next, `${c} at ${tx},${ty}`).toBe(true);
      }),
    );
  });

  it("the plaza has one door into each room, and each room leads back", () => {
    expect(doorTiles("plaza").map((d) => d.to).sort()).toEqual([...ROOMS].sort());
    for (const id of ROOMS) expect(doorTiles(id).map((d) => d.to)).toEqual(["plaza"]);
  });

  it.each(ROOMS)("walking straight in from the door of %s is not blocked at once", (id) => {
    const a = AREAS[id];
    let p = spawnPoint(id);
    const y0 = p.y;
    for (let i = 0; i < 40; i++) p = moveWithCollision(a, p.x, p.y, 0, -1.5);
    expect(y0 - p.y).toBeGreaterThanOrEqual(2 * TILE);
  });

  it("finds each building's rectangle", () => {
    const r = buildingRects();
    expect(r.map((b) => b.area).sort()).toEqual([...ROOMS].sort());
    for (const b of r) expect(b.h).toBe(4);
  });
});

describe("the table tennis table", () => {
  it("is one 3x2 block with room to stand and slide at both ends, in reach of it", () => {
    const a = AREAS[PONG_AREA];
    expect([PONG_TABLE.w, PONG_TABLE.h]).toEqual([3 * TILE, 2 * TILE]);
    expect(a.rows.join("").match(/Z/g)).toHaveLength(6);
    for (const side of [0, 1] as const) {
      for (let k = 0; k <= 1; k += 0.1) {
        const p = pongStand(side, k);
        expect(collides(a, p.x, p.y), `side ${side} at ${k}`).toBe(false);
        expect(interactableNear(a, p.x, p.y)).toMatchObject({ kind: "pong" });
      }
    }
  });
});

describe("spawns and triggers", () => {
  it.each(AREA_IDS)("players appear on open ground in %s", (id) => {
    const p = spawnPoint(id);
    expect(collides(AREAS[id], p.x, p.y)).toBe(false);
    expect(triggerAt(AREAS[id], p.x, p.y)).toBeNull();
  });

  it("coming out of a room puts you just below its door, not on it", () => {
    for (const from of ROOMS) {
      const p = spawnPoint("plaza", from);
      expect(collides(AREAS.plaza, p.x, p.y)).toBe(false);
      expect(triggerAt(AREAS.plaza, p.x, p.y)).toBeNull();
      // one step up is the door into the room you just left
      expect(triggerAt(AREAS.plaza, p.x, p.y - TILE)).toEqual({ kind: "door", to: from });
    }
  });

  it("stepping on an exit leads out", () => {
    const [exit] = doorTiles("orla");
    expect(triggerAt(AREAS.orla, tileCenter(exit!.tx), exit!.ty * TILE + 12)).toEqual({ kind: "exit" });
  });
});

describe("collision", () => {
  const plaza = AREAS.plaza;

  it("stops at a tree and slides along it", () => {
    // tree at (2,13): walk right into it from the left
    let p = { x: tileCenter(1), y: 13 * TILE + 20 };
    for (let i = 0; i < 40; i++) p = moveWithCollision(plaza, p.x, p.y, 1.5, 0);
    expect(p.x).toBeLessThanOrEqual(2 * TILE - 7);
    // moving diagonally slides along the obstacle instead of sticking
    const q = moveWithCollision(plaza, p.x, p.y, 1.5, 1.5);
    expect(q.y).toBeGreaterThan(p.y);
  });

  it("cannot walk through the outer hedge", () => {
    let p = spawnPoint("plaza");
    for (let i = 0; i < 2000; i++) p = moveWithCollision(plaza, p.x, p.y, 0, 1.5);
    expect(p.y).toBeLessThanOrEqual((areaSize(plaza).height - 1) * TILE);
    expect(collides(plaza, p.x, p.y)).toBe(false);
  });

  it("corner assist slides a slightly misaligned player into a doorway", () => {
    // the orla exit is one tile wide at x=7; stand a few px off its centre and walk down
    const a = AREAS.orla;
    let p = { x: tileCenter(7) + 5, y: 9 * TILE + 20 };
    for (let i = 0; i < 30; i++) p = moveWithCollision(a, p.x, p.y, 0, 1.5);
    expect(triggerAt(a, p.x, p.y)).toEqual({ kind: "exit" });
  });

  it("finds the game next to you and nothing far away", () => {
    const a = AREAS.orla; // TV at (4..6, 2)
    expect(interactableNear(a, tileCenter(5), 3 * TILE + 10)).toMatchObject({ kind: "game", game: "orla" });
    expect(interactableNear(a, tileCenter(6), 8 * TILE)).toBeNull();
    const m = { x: tileCenter(22), y: 21 * TILE + 8 }; // below the mirror at (22,20)
    expect(interactableNear(plaza, m.x, m.y)).toMatchObject({ kind: "mirror" });
  });
});

describe("Tia Lila's juice", () => {
  it("is something to use at her counter, and nowhere else", () => {
    const a = AREAS.lila; // counter at (4..6, 2)
    expect(interactableNear(a, tileCenter(5), 3 * TILE + 10)).toMatchObject({ kind: "juice" });
    expect(interactableNear(a, tileCenter(10), 8 * TILE)).toBeNull();
  });
});

describe("the football court", () => {
  const plaza = AREAS.plaza;

  it("is a fenced field that players reach through its gate from the plaza", () => {
    const r = courtRect();
    expect(r.w).toBeGreaterThanOrEqual(30);
    const s = spawnPoint("plaza");
    const seen = reachable(plaza, Math.floor(s.x / TILE), Math.floor((s.y - 1) / TILE));
    expect(seen.has(`${r.x + 5},${r.y + 3}`)).toBe(true);
  });

  it("kicks off from the middle, on open court", () => {
    const b = ballSpot();
    expect(ballBlocked(b.x, b.y)).toBe(false);
    expect(goalAt(b.x, b.y)).toBeNull();
  });

  it("keeps the ball in: the fence and the gate stop it, the nets don't", () => {
    const r = courtRect();
    // the gate, in the top fence
    const gate = plaza.rows[r.y - 1]!.indexOf("N");
    expect(ballBlocked(tileCenter(gate), (r.y - 1) * TILE + 12)).toBe(true);
    // the left net: a goal for the ball, a wall for players
    const midY = (r.y + r.h / 2) * TILE;
    const netX = tileCenter(r.x - 1);
    expect(ballBlocked(netX, midY)).toBe(false);
    expect(goalAt(netX, midY)).toBe("left");
    expect(goalAt(tileCenter(r.x + r.w), midY)).toBe("right");
    expect(isSolid(plaza, r.x - 1, Math.floor(midY / TILE))).toBe(true);
    // the fence beside the nets stops the ball
    expect(ballBlocked(netX, r.y * TILE + BALL.radius + 1)).toBe(true);
  });
});
