import { describe, expect, it } from "vitest";
import { PONG, PongTable, ROBOT, type PongResult, type PongSide } from "../src/index.ts";

function game(random: () => number = () => 0.5) {
  let now = 1000;
  const results: PongResult[] = [];
  const t = new PongTable(random, (r) => results.push(r));
  const run = (ms: number, each?: () => void) => {
    for (let end = now + ms; now < end; ) {
      now += 10;
      each?.();
      t.update(now);
    }
  };
  /** Run until something holds (or 10 minutes pass). */
  const until = (ok: () => boolean, each?: () => void) => {
    for (let i = 0; i < 60_000 && !ok(); i++) run(10, each);
    expect(ok()).toBe(true);
  };
  /** Keep a player's racket under the ball, `off` from its centre. */
  const follow = (id: string, off = 0) => () => {
    const f = t.state(now).flight;
    if (t.phase === "rally" && f && f.from !== t.sideOf(id)) t.pad(id, f.y1 - off, now);
  };
  return { t, run, until, follow, results, now: () => now };
}

describe("table tennis: seats", () => {
  it("gives a lone player the robot, and a friend takes the robot's place", () => {
    const { t, now } = game();
    expect(t.join("ana", now(), 1)).toBe(1);
    expect(t.seats).toEqual([ROBOT, "ana"]);
    t.score = [3, 4];
    expect(t.join("bia", now(), 1)).toBe(0);
    expect(t.seats).toEqual(["bia", "ana"]);
    expect(t.score).toEqual([0, 0]);
    expect(t.join("caio", now())).toBeNull();
    expect(t.join("ana", now())).toBe(1);
  });

  it("puts the robot in for a player who leaves, and empties when nobody is left", () => {
    const { t, now } = game();
    t.join("ana", now());
    t.join("bia", now());
    t.leave("ana", now());
    expect(t.seats).toEqual([ROBOT, "bia"]);
    t.leave("bia", now());
    expect(t.seats).toEqual([null, null]);
    expect(t.phase).toBe("idle");
    expect(t.leave("bia", now())).toBe(false);
  });

  it("frees the side of someone who went away from the keyboard", () => {
    const { t, run, now } = game();
    t.join("ana", now());
    run(PONG.idleMs + 100);
    expect(t.phase).toBe("idle");
  });
});

describe("table tennis: play", () => {
  function duel(random?: () => number) {
    const g = game(random);
    g.t.join("ana", g.now());
    g.t.join("bia", g.now());
    return g;
  }
  const name = (s: PongSide) => (s === 0 ? "ana" : "bia");

  it("only the server's swing serves; a slow server serves by themselves", () => {
    const { t, now } = duel();
    t.swing(name(t.server === 0 ? 1 : 0), now());
    expect(t.phase).toBe("serve");
    t.swing(name(t.server), now());
    expect(t.phase).toBe("rally");
    const b = duel();
    b.run(PONG.autoServeMs + 20);
    expect(b.t.phase).toBe("rally");
  });

  it("a covered ball comes back faster, a missed one is a point", () => {
    const { t, until, follow, now } = duel();
    const s = t.server;
    const receiver = name(s === 0 ? 1 : 0);
    t.swing(name(s), now());
    until(() => t.state(now()).flight!.from !== s, follow(receiver));
    expect(t.state(now()).flight!.dur).toBeLessThan(PONG.flightMs);
    // the server doesn't cover: hit off centre so it lands far from their racket
    const g = duel();
    const s2 = g.t.server;
    g.t.swing(name(s2), g.now());
    g.until(() => g.t.phase === "point", g.follow(name(s2 === 0 ? 1 : 0), 15));
    expect(g.t.score[s2 === 0 ? 1 : 0]).toBe(1);
  });

  it("a timely swing smashes, and a smash off the racket's edge can fly out", () => {
    const { t, run, until, follow, now } = duel();
    const s = t.server;
    const r = name(s === 0 ? 1 : 0);
    t.swing(name(s), now());
    run(PONG.flightMs - 200, follow(r));
    t.swing(r, now());
    run(220, follow(r));
    expect(t.state(now()).flight).toMatchObject({ smash: true, out: false });

    const g = duel();
    const s2 = g.t.server;
    const r2 = name(s2 === 0 ? 1 : 0);
    g.t.swing(name(s2), g.now());
    g.run(PONG.flightMs - 200, g.follow(r2, 16));
    g.t.swing(r2, g.now());
    g.run(220, g.follow(r2, 16));
    expect(g.t.state(g.now()).flight).toMatchObject({ smash: true, out: true });
    g.until(() => g.t.phase === "point");
    expect(g.t.score[s2]).toBe(1); // the smasher loses the point
    until(() => t.phase !== "rally");
  });

  it("still counts a racket position that arrives a moment late", () => {
    const { t, run, now } = duel(() => 0);
    const s = t.server;
    const r = name(s === 0 ? 1 : 0);
    t.swing(name(s), now());
    const f = t.state(now()).flight!;
    run(f.dur + 60);
    expect(t.phase).toBe("rally");
    t.pad(r, f.y1, now());
    run(20);
    expect(t.state(now()).flight!.from).not.toBe(s);
  });

  it("does not let a racket jump across the table", () => {
    const { t, run, now } = duel();
    run(100);
    t.pad("ana", 0, now());
    run(50);
    t.pad("ana", PONG.width, now());
    expect(t.pads[0]).toBeLessThan(80);
    t.pad("ana", NaN, now());
    expect(t.pads[0]).toBeLessThan(80);
  });

  it("changes server every two points, and plays to 11, two ahead", () => {
    const { t, until, follow, results, now, run } = duel();
    const servers: PongSide[] = [];
    // ana returns everything, bia stays in a corner the ball never goes to
    const corner = () => {
      follow("ana")();
      t.pad("bia", 0, now());
      if (t.phase === "serve") {
        servers.push(t.server);
        t.swing(name(t.server), now());
      }
    };
    run(1500, () => t.pad("bia", 0, now()));
    until(() => t.phase === "over", corner);
    expect(servers.slice(0, 6)).toEqual([servers[0], servers[0], servers[2], servers[2], servers[0], servers[0]]);
    expect(servers[2]).not.toBe(servers[0]);
    expect(results).toHaveLength(1);
    expect(results[0]!.score[0]).toBeGreaterThanOrEqual(PONG.winAt);
    expect(results[0]!.score[0] - results[0]!.score[1]).toBeGreaterThanOrEqual(2);
    // a rematch, once the result has been seen
    run(PONG.pointMs + 50);
    t.swing("ana", now());
    expect(t.phase).toBe("serve");
    expect(t.score).toEqual([0, 0]);
  });

  it("the robot can be beaten, but doesn't give points away", () => {
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const { t, until, follow, now, results } = game(rnd);
    t.join("ana", now());
    let hits = 0;
    let last = t.rev;
    // steady but plain play: always returns, a little off centre
    const play = () => {
      if (t.phase === "serve" && t.server === 0) t.swing("ana", now());
      follow("ana", 9)();
      if (t.phase === "rally" && t.rev !== last) hits++;
      last = t.rev;
    };
    until(() => t.phase === "over", play);
    expect(results[0]!.winner).toBe("ana");
    expect(hits / (t.score[0] + t.score[1])).toBeGreaterThan(3);
  });
});
