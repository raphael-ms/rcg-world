import { describe, expect, it } from "vitest";
import WebSocket from "ws";
import { TILE, WORLD, WORLD_PATH, doorTiles, spawnPoint, type WorldServerMsg } from "@vb/world-shared";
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

function setup() {
  let now = 1_000_000;
  const world = new World({ now: () => now });
  const join = (look: object, name = "", device?: string) => new Peer(world).say("join", { look, name, device });
  const tick = (ms: number) => {
    now += ms;
    world.update();
  };
  return { world, join, tick };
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

describe("world over WebSocket", () => {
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
