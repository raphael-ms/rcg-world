import { describe, expect, it } from "vitest";
import WebSocket from "ws";
import { EMOTE_BURST, EMOTE_WINDOW_MS, PONG, PONG_TABLE, ROBOT, TILE, WORLD, WORLD_PATH, doorTiles, pongStand, spawnPoint, type WorldServerMsg } from "@vb/world-shared";
import { World, type WorldPeer } from "../src/world/World.ts";
import { createServer } from "../src/server.ts";

type Payload<T> = Extract<WorldServerMsg, { t: T }> extends { d: infer D } ? D : never;

/** A fake browser: records what the world sends it. */
class Peer implements WorldPeer {
  inbox: WorldServerMsg[] = [];
  closed = false;
  seat: string | null = null;
  constructor(private world: World) {}
  send(msg: WorldServerMsg) {
    this.inbox.push(msg);
  }
  close() {
    this.closed = true;
  }
  say(t: string, d?: unknown) {
    this.seat = this.world.receive(this, this.seat, { t, d });
    return this;
  }
  last<T extends WorldServerMsg["t"]>(t: T): Payload<T> | undefined {
    const hit = [...this.inbox].reverse().find((m) => m.t === t) as { d?: unknown } | undefined;
    return hit?.d as never;
  }
  all<T extends WorldServerMsg["t"]>(t: T): Payload<T>[] {
    return this.inbox.filter((m) => m.t === t).map((m) => (m as { d?: unknown }).d) as never;
  }
}

function setup(openBattle?: () => string) {
  let now = 1_000_000;
  const world = new World({ now: () => now }, openBattle ?? null);
  const join = (look: object, name = "", device?: string) => new Peer(world).say("join", { look, name, device });
  const tick = (ms: number) => {
    now += ms;
    world.update();
  };
  /** Walk through waypoints in legal steps, as a real client would. */
  const walk = (p: Peer, waypoints: { x: number; y: number }[]) => {
    const w = p.last("welcome")!;
    const me = w.players.find((x) => x.id === w.you)!;
    let pos = { x: me.x, y: me.y };
    for (const wp of waypoints) {
      while (Math.hypot(wp.x - pos.x, wp.y - pos.y) > 0.5) {
        const d = Math.hypot(wp.x - pos.x, wp.y - pos.y);
        const step = Math.min(d, 9);
        pos = { x: pos.x + ((wp.x - pos.x) / d) * step, y: pos.y + ((wp.y - pos.y) / d) * step };
        tick(100);
        p.say("move", { x: pos.x, y: pos.y, dir: "up", moving: true });
      }
    }
  };
  /** From the plaza's spawn into a room, round the fountain. */
  const enter = (p: Peer, to: "orla" | "traffic" | "arena") => {
    const door = doorTiles("plaza").find((d) => d.to === to)!;
    const s = spawnPoint("plaza");
    walk(p, [{ x: 12 * TILE + 12, y: s.y }, { x: 12 * TILE + 12, y: 10 * TILE }, { x: door.tx * TILE + 12, y: 10 * TILE }, { x: door.tx * TILE + 12, y: door.ty * TILE + 16 }]);
    p.say("travel", { to });
  };
  return { world, join, tick, walk, enter };
}

const custom = { kind: "custom", skin: "skin", style: "curly", hair: "black", shirt: "ruby", pants: "navy", eyes: "none", extra: "none" };
const crew = (id: string) => ({ kind: "crew", id });

describe("world", () => {
  it("welcomes a player with the roster, and tells the others", () => {
    const { join } = setup();
    const a = join(crew("calebe"));
    const w = a.last("welcome")!;
    expect(w.you).toBe(a.seat);
    expect(w.players[0]).toMatchObject({ name: "Calebe", area: "plaza" });
    const b = join(custom, "  Luiz <3 ");
    expect(a.last("joined")).toMatchObject({ id: b.seat, name: "Luiz 3", look: custom });
  });

  it("lets only one person be each crew member, and rejects bad looks", () => {
    const { join } = setup();
    join(crew("beto"), "", "devicea1");
    const b = join(crew("beto"), "", "deviceb2");
    expect(b.last("error")).toEqual({ code: "taken" });
    expect(b.seat).toBeNull();
    expect(join(crew("ghost")).last("error")).toEqual({ code: "bad-look" });
  });

  it("gives a dropped browser its seat back, where it was", () => {
    const { world, join, tick } = setup();
    const watcher = join(custom, "Watcher");
    const first = join(crew("raphael"), "", "device00001");
    world.drop(first, first.seat);
    tick(5000);
    // someone else can't take Raphael while the seat is held
    expect(join(crew("raphael"), "", "otherdevice9").last("error")).toEqual({ code: "taken" });
    const again = join(crew("raphael"), "", "device00001");
    expect(again.seat).toBe(first.seat);
    expect(again.last("welcome")!.players.filter((p) => p.name === "Raphael")).toHaveLength(1);
    expect(watcher.all("left")).toHaveLength(0);
  });

  it("replaces an open tab of the same browser", () => {
    const { join } = setup();
    const tab1 = join(crew("arthur"), "", "device00002");
    const tab2 = join(crew("arthur"), "", "device00002");
    expect(tab1.closed).toBe(true);
    expect(tab2.seat).toBe(tab1.seat);
    // the old tab no longer controls the seat
    tab1.say("chat", { text: "ghost" });
    expect(tab2.all("chat")).toHaveLength(0);
  });

  it("lets go of a seat whose browser never comes back", () => {
    const { world, join, tick } = setup();
    const watcher = join(custom, "Watcher");
    const gone = join(crew("hadam"), "", "device00003");
    world.drop(gone, gone.seat);
    tick(WORLD.reconnectSeconds * 1000 + 100);
    expect(watcher.last("left")).toEqual({ id: gone.seat });
    expect(join(crew("hadam"), "", "otherdevice8").seat).not.toBeNull();
  });

  it("broadcasts cleaned chat and keeps a short history for newcomers", () => {
    const { join } = setup();
    const a = join(crew("marcus"));
    const b = join(custom, "Bia");
    a.say("chat", { text: "  bora   jogar?\n" });
    expect(b.last("chat")).toMatchObject({ name: "Marcus", text: "bora jogar?", area: "plaza" });
    const c = join(custom, "Caio");
    expect(c.last("welcome")!.chat.map((l) => l.text)).toContain("bora jogar?");
  });

  it("drops chat floods", () => {
    const { join } = setup();
    const a = join(custom, "Spam");
    for (let i = 0; i < 12; i++) a.say("chat", { text: `msg ${i}` });
    expect(a.all("chat")).toHaveLength(WORLD.chatBurst);
  });

  it("sends emotes to the rest of the area, rate limited and validated", () => {
    const { join, tick, enter } = setup();
    const a = join(crew("marcus"));
    const b = join(custom, "Bia");
    const c = join(custom, "Caio");
    enter(c, "orla");
    a.say("emote", { e: 2 });
    expect(b.last("emote")).toEqual({ id: a.seat, area: "plaza", e: 2 });
    expect(a.all("emote")).toHaveLength(0);
    expect(c.all("emote")).toHaveLength(0);
    a.say("emote", { e: 9 }).say("emote", { e: "1" }).say("emote", {});
    expect(b.all("emote")).toHaveLength(1);
    for (let i = 0; i < 10; i++) a.say("emote", { e: 0 });
    expect(b.all("emote")).toHaveLength(EMOTE_BURST);
    tick(EMOTE_WINDOW_MS + 10);
    a.say("emote", { e: 3 });
    expect(b.last("emote")!.e).toBe(3);
  });

  it("tells the area who is typing, and stops on send, travel or drop", () => {
    const { world, join, enter } = setup();
    const a = join(crew("marcus"));
    const b = join(custom, "Bia");
    a.say("typing", { on: true }).say("typing", { on: true });
    expect(b.all("typing")).toEqual([{ id: a.seat, area: "plaza", on: true }]);
    expect(a.all("typing")).toHaveLength(0);
    a.say("chat", { text: "oi" });
    expect(b.last("typing")).toEqual({ id: a.seat, area: "plaza", on: false });
    a.say("typing", { on: true });
    enter(a, "orla");
    expect(b.last("typing")!.on).toBe(false);
    const c = join(custom, "Caio");
    b.say("typing", { on: true });
    expect(a.all("typing")).toHaveLength(0); // a is in another area now
    expect(c.last("typing")).toEqual({ id: b.seat, area: "plaza", on: true });
    world.drop(b, b.seat);
    expect(c.last("typing")).toEqual({ id: b.seat, area: "plaza", on: false });
  });

  it("shares moves with the same area and corrects teleports and walls", () => {
    const { join, tick } = setup();
    const a = join(crew("rodrigo"));
    const b = join(custom, "Viewer");
    const s = spawnPoint("plaza");
    tick(200);
    a.say("move", { x: s.x + 10, y: s.y, dir: "right", moving: true });
    tick(200);
    expect(b.last("snap")!.rows.find((r) => r[0] === a.seat)).toEqual([a.seat, s.x + 10, s.y, 3, 1]);
    a.say("move", { x: s.x + 600, y: s.y, dir: "right", moving: true });
    expect(a.last("correct")).toEqual({ x: s.x + 10, y: s.y });
    tick(1000);
    a.say("move", { x: 2, y: 2, dir: "up", moving: true }); // inside the hedge
    expect(a.all("correct")).toHaveLength(2);
  });

  it("only lets players through a door they are standing at", () => {
    const { join, tick } = setup();
    const a = join(crew("almerindo"));
    const b = join(custom, "Viewer");
    a.say("travel", { to: "orla" });
    expect(a.last("arrived")).toBeUndefined();
    expect(a.last("correct")).toBeDefined();

    // walk to the Orla door in legal steps: west, north round the fountain, then to the door
    const door = doorTiles("plaza").find((d) => d.to === "orla")!;
    const s = spawnPoint("plaza");
    let p = { x: s.x, y: s.y };
    for (const wp of [{ x: 12 * TILE + 12, y: s.y }, { x: 12 * TILE + 12, y: 10 * TILE }, { x: door.tx * TILE + 12, y: 10 * TILE }, { x: door.tx * TILE + 12, y: door.ty * TILE + 16 }]) {
      while (Math.hypot(wp.x - p.x, wp.y - p.y) > 0.5) {
        const d = Math.hypot(wp.x - p.x, wp.y - p.y);
        const step = Math.min(d, 9);
        p = { x: p.x + ((wp.x - p.x) / d) * step, y: p.y + ((wp.y - p.y) / d) * step };
        tick(100);
        a.say("move", { x: p.x, y: p.y, dir: "up", moving: true });
      }
    }
    a.say("travel", { to: "orla" });
    expect(a.last("arrived")).toMatchObject({ area: "orla", ...spawnPoint("orla", "plaza") });
    expect(b.last("updated")).toMatchObject({ id: a.seat, area: "orla" });
    // the plaza no longer gets their moves
    const before = b.all("snap").length;
    tick(200);
    a.say("move", { ...spawnPoint("orla", "plaza"), dir: "up", moving: false });
    tick(200);
    expect(b.all("snap").slice(before).some((s) => s.rows.some((r) => r[0] === a.seat))).toBe(false);
  });
});

describe("arena battle rooms", () => {
  it("gives everyone at the arena the same battle room, and tells the arena", () => {
    let opened = 0;
    const { join, enter } = setup(() => (opened++, "ABCD"));
    const a = join(crew("calebe"));
    const b = join(crew("beto"));
    const outside = join(custom, "Fora");
    a.say("battle");
    expect(a.last("battleRoom")).toBeUndefined(); // not in the arena yet
    enter(a, "arena");
    enter(b, "arena");
    expect(b.last("arrived")?.area).toBe("arena");
    a.say("battle");
    expect(a.last("battleRoom")).toEqual({ code: "ABCD" });
    expect(b.last("notice")).toMatchObject({ area: "arena" });
    expect(b.last("notice")!.text).toContain("ABCD");
    expect(outside.last("notice")).toBeUndefined();
    for (let i = 0; i < 5; i++) a.say("battle");
    expect(opened).toBe(3); // rate limited
  });
});

describe("the table tennis table", () => {
  /** From the plaza's spawn to one end of the table. */
  function atTable() {
    const g = setup();
    const go = (p: Peer, side: 0 | 1) => {
      const y = PONG_TABLE.y - 8;
      const end = pongStand(side, 0.5);
      g.walk(p, [{ x: 21 * TILE, y: spawnPoint("plaza").y }, { x: 21 * TILE, y }, { x: end.x, y }, end]);
    };
    return { ...g, go };
  }

  it("seats whoever is at the table, against the robot and then a friend", () => {
    const { join, tick, go } = atTable();
    const a = join(crew("calebe"));
    const b = join(crew("beto"));
    a.say("table", { do: "join" });
    tick(20);
    expect(a.last("table")!.seats).toEqual([null, null]); // too far away
    go(a, 0);
    a.say("table", { do: "join" });
    tick(20);
    expect(b.last("table")!.seats).toEqual([a.seat, ROBOT]);
    expect(b.last("notice")!.text).toContain("Calebe");
    go(b, 1);
    b.say("table", { do: "join" });
    tick(20);
    expect(a.last("table")).toMatchObject({ seats: [a.seat, b.seat], score: [0, 0], phase: "serve" });
    expect(a.last("notice")!.text).toBe("Ping-pong: Beto x Calebe!");
  });

  it("moves the player with their racket, not by walking, until they leave", () => {
    const { join, tick, go } = atTable();
    const a = join(crew("calebe"));
    const b = join(custom, "Bia");
    go(a, 0);
    a.say("table", { do: "join" });
    tick(500);
    a.say("pad", { y: 0 });
    tick(100);
    const top = pongStand(0, 0);
    expect(b.last("pads")!.pads[0]).toBe(0);
    expect(b.last("snap")!.rows.find((r) => r[0] === a.seat)!.slice(1, 3)).toEqual([top.x, top.y]);
    a.say("move", { x: top.x, y: top.y - 10, dir: "up", moving: true });
    tick(200);
    expect(b.last("snap")!.rows.find((r) => r[0] === a.seat)![2]).toBe(top.y);
    a.say("table", { do: "leave" });
    tick(20);
    expect(b.last("table")!.seats).toEqual([null, null]);
    a.say("move", { x: top.x, y: top.y - 10, dir: "up", moving: true });
    expect(a.last("correct")).toBeUndefined();
    tick(200);
    expect(b.last("snap")!.rows.find((r) => r[0] === a.seat)![2]).toBe(top.y - 10);
  });

  it("frees a dropped player's side, and shows the table to newcomers", () => {
    const { world, join, tick, go } = atTable();
    const a = join(crew("calebe"));
    const b = join(crew("beto"));
    go(a, 0);
    go(b, 1);
    a.say("table", { do: "join" });
    b.say("table", { do: "join" });
    tick(20);
    expect(join(custom, "Nova").last("table")!.seats).toEqual([a.seat, b.seat]);
    world.drop(a, a.seat);
    tick(20);
    expect(b.last("table")!.seats).toEqual([ROBOT, b.seat]);
  });

  it("plays a rally and ignores junk", () => {
    const { join, tick, go } = atTable();
    const a = join(crew("calebe"));
    go(a, 0);
    a.say("table", { do: "join" }).say("table", { do: "fly" }).say("table", null).say("pad", { y: "9" });
    tick(20);
    a.say("table", { do: "swing" });
    tick(20);
    expect(a.last("table")).toMatchObject({ phase: "rally", server: 0, flight: { from: 0 } });
    for (let i = 0; i < PONG.flightMs / 20 + 2; i++) tick(20);
    // the robot returned it, or missed and the point was mine
    const now = a.last("table")!;
    expect(now.flight!.from === 1 || now.score[0] === 1).toBe(true);
  });
});

describe("world over WebSocket", () => {
  it("keeps the arena's battle room open for its first player, who can join it by code", async () => {
    const server = await createServer(0);
    try {
      const code = server.openBattle();
      expect(server.openBattle()).toBe(code); // the same lobby for the next friend
      await new Promise((r) => setTimeout(r, 100)); // several cleanup passes
      expect(server.rooms.has(code)).toBe(true);
      const ws = new WebSocket(`ws://127.0.0.1:${server.port}`);
      const reply = await new Promise<{ t: string; code?: string }>((resolve, reject) => {
        ws.on("open", () => ws.send(JSON.stringify({ t: "join", code })));
        ws.on("message", (m) => resolve(JSON.parse(String(m))));
        ws.on("error", reject);
      });
      expect(reply).toMatchObject({ t: "joined", code });
      ws.close();
    } finally {
      await server.close();
    }
  });

  it("joins and chats on the game server's /world path", async () => {
    const server = await createServer(0);
    try {
      const open = (device: string) =>
        new Promise<{ ws: WebSocket; inbox: WorldServerMsg[] }>((resolve, reject) => {
          const ws = new WebSocket(`ws://127.0.0.1:${server.port}${WORLD_PATH}`);
          const inbox: WorldServerMsg[] = [];
          ws.on("message", (m) => inbox.push(JSON.parse(String(m))));
          ws.on("open", () => resolve({ ws, inbox }));
          ws.on("error", reject);
          ws.on("open", () => ws.send(JSON.stringify({ t: "join", d: { look: custom, name: device, device: `device${device}` } })));
        });
      const wait = async (inbox: WorldServerMsg[], t: string) => {
        for (let i = 0; i < 100 && !inbox.some((m) => m.t === t); i++) await new Promise((r) => setTimeout(r, 20));
        return inbox.find((m) => m.t === t);
      };
      const a = await open("aaaa");
      const b = await open("bbbb");
      expect(await wait(a.inbox, "welcome")).toBeDefined();
      expect(await wait(a.inbox, "joined")).toMatchObject({ d: { name: "bbbb" } });
      b.ws.send(JSON.stringify({ t: "chat", d: { text: "oi!" } }));
      expect(await wait(a.inbox, "chat")).toMatchObject({ d: { text: "oi!", name: "bbbb" } });
      expect(server.world.online).toBe(2);
      a.ws.close();
      b.ws.close();
    } finally {
      await server.close();
    }
  });
});
