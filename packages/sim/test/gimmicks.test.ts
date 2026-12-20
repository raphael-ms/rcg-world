import { describe, expect, it } from "vitest";
import { ARENAS, BALANCE } from "@vb/data";
import { center, tileOf, walkable } from "../src/index.ts";
import { cmd, emptyArena, hold, place, run } from "./helpers.ts";

const arena = (id: string, players = 1, mode: "standard" | "battle8" = "standard") => emptyArena(players, { arena: id, mode });

describe("arena gimmicks", () => {
  it("every arena has a gimmick that works in both sizes without errors", () => {
    for (const a of ARENAS) for (const mode of ["standard", "battle8"] as const) {
      const s = arena(a.id, 2, mode);
      run(s, 60 * 30, (t) => ({ 1: cmd({ dx: t % 120 < 60 ? 1 : -1 }), 2: cmd({ dy: t % 90 < 45 ? 1 : -1 }) }));
      expect(s.tick).toBe(60 * 30);
    }
  });

  it("Quadra: a ball rolls across every 20 s and pushes bombs", () => {
    const s = arena("quadra");
    place(s, 1, 13, 11);
    run(s, BALANCE.ballIntervalTicks, () => ({}));
    const ball = s.gimmick.objects.find((o) => o.kind === "ball")!;
    expect(ball).toBeDefined();
    // Put a bomb in its path and let it roll into it.
    const ty = tileOf(ball.y);
    const tx = ball.vx > 0 ? 5 : 9;
    s.bombs.push({ id: 77, owner: 1, x: center(tx), y: center(ty), fuse: 999, range: 1, vx: 0, vy: 0, kickedBy: 0, flight: null });
    run(s, 40, () => ({}));
    expect(s.bombs[0]!.x).not.toBe(center(tx));
  });

  it("Colégio Visconde: doors close and open every 10 s and block the way while closed", () => {
    const s = arena("visconde");
    const door = s.gimmick.objects.find((o) => o.kind === "door")!;
    expect(walkable(s, door.x, door.y)).toBe(true);
    run(s, BALANCE.doorIntervalTicks, () => ({}));
    expect(door.data).toBe(0);
    expect(walkable(s, door.x, door.y)).toBe(false);
    run(s, BALANCE.doorIntervalTicks, () => ({}));
    expect(door.data).toBe(1);
  });

  it("Colégio Visconde: a door does not close on a player", () => {
    const s = arena("visconde");
    const door = s.gimmick.objects.find((o) => o.kind === "door")!;
    place(s, 1, door.x, door.y);
    run(s, BALANCE.doorIntervalTicks, () => ({}));
    expect(door.data).toBe(1);
  });

  it("Praça do Rodo: stepping on a bus stop warps to the other one, once", () => {
    const s = arena("rodo");
    const [a, b] = s.gimmick.objects.filter((o) => o.kind === "warp");
    place(s, 1, a!.x - 1, a!.y);
    const events = run(s, 30, hold(1, { dx: 1 }));
    expect(events.filter((e) => e.type === "warped")).toHaveLength(1);
    const p = s.players[0]!;
    expect(tileOf(p.y)).toBe(b!.y);
    expect(Math.abs(tileOf(p.x) - b!.x)).toBeLessThanOrEqual(1);
  });

  it("Carol e Ju: a cart pushes a player standing in its aisle", () => {
    const s = arena("carol-e-ju");
    run(s, BALANCE.cartIntervalTicks, () => ({}));
    const cart = s.gimmick.objects.find((o) => o.kind === "cart")!;
    const tx = tileOf(cart.x);
    const ty = cart.vy > 0 ? 5 : 7;
    place(s, 1, tx, ty);
    run(s, 90, () => ({}));
    expect(tileOf(s.players[0]!.y)).not.toBe(ty);
  });

  it("Estacionamento do Extra: the car knocks a player out of its lane", () => {
    const s = arena("extra");
    run(s, BALANCE.carIntervalTicks, () => ({}));
    const car = s.gimmick.objects.find((o) => o.kind === "car")!;
    const ty = tileOf(car.y);
    place(s, 1, 7, ty);
    run(s, 60, () => ({}));
    expect(tileOf(s.players[0]!.y)).not.toBe(ty);
    expect(s.players[0]!.alive).toBe(true);
  });

  it("8-player mode has two of each moving object", () => {
    const s = arena("extra", 1, "battle8");
    run(s, BALANCE.carIntervalTicks, () => ({}));
    expect(s.gimmick.objects.filter((o) => o.kind === "car")).toHaveLength(2);
  });

  it("8-player mode seats 8 players in a 21x13 arena", () => {
    const s = emptyArena(8, { mode: "battle8" });
    expect(s.width).toBe(21);
    expect(new Set(s.players.map((p) => `${p.x},${p.y}`)).size).toBe(8);
  });
});
