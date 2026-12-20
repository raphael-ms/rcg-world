import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Client, type Room } from "@colyseus/sdk";
import { TILE, doorTiles, spawnPoint, type ChatLine, type PlayerInfo, type ServerMessages } from "@vb/world-shared";
import { createServer } from "../src/main.ts";

const PORT = 25670 + Math.floor(Math.random() * 1000);
let server: ReturnType<typeof createServer>;

beforeAll(async () => {
  server = createServer();
  await server.listen(PORT, "127.0.0.1");
});

afterAll(async () => {
  await server.gracefullyShutdown(false);
});

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** A connected player that records every message it receives. */
async function join(look: object, name = "", device?: string) {
  const client = new Client(`http://127.0.0.1:${PORT}`);
  const inbox: { type: string; msg: any }[] = [];
  const room: Room = await client.joinOrCreate("world", { look, name, device });
  room.onMessage("*", (type, msg) => inbox.push({ type: String(type), msg }));
  const wait = async <K extends keyof ServerMessages>(type: K, pred: (m: ServerMessages[K]) => boolean = () => true, ms = 2000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      const hit = inbox.find((m) => m.type === type && pred(m.msg));
      if (hit) return hit.msg as ServerMessages[K];
      await sleep(20);
    }
    throw new Error(`no ${type} within ${ms} ms`);
  };
  return { room, inbox, wait };
}

const custom = { kind: "custom", skin: "skin", style: "curly", hair: "black", shirt: "ruby", pants: "navy", eyes: "none", extra: "none" };

describe("world room", () => {
  it("welcomes a player with the roster, and tells the others", async () => {
    const a = await join({ kind: "crew", id: "calebe" });
    const welcome = await a.wait("welcome");
    expect(welcome.you).toBe(a.room.sessionId);
    expect(welcome.players.find((p: PlayerInfo) => p.id === a.room.sessionId)).toMatchObject({ name: "Calebe", area: "plaza" });

    const b = await join(custom, "  Luiz <3 ");
    const joined = await a.wait("joined", (p) => p.id === b.room.sessionId);
    expect(joined.name).toBe("Luiz 3");
    expect(joined.look).toEqual(custom);
    await Promise.all([a.room.leave(), b.room.leave()]);
  });

  it("lets only one person be each crew member", async () => {
    const a = await join({ kind: "crew", id: "beto" });
    await expect(join({ kind: "crew", id: "beto" })).rejects.toThrow(/taken/);
    await expect(join({ kind: "crew", id: "ghost" })).rejects.toThrow(/bad-look/);
    await a.room.leave();
    const again = await join({ kind: "crew", id: "beto" });
    await again.room.leave();
  });

  it("lets the same browser take back its crew member after a refresh", async () => {
    const watcher = await join(custom, "Watcher");
    const first = await join({ kind: "crew", id: "raphael" }, "", "device00001");
    // the first tab vanishes without leaving (a refresh): its seat is held for reconnection
    await first.room.leave(false);
    await expect(join({ kind: "crew", id: "raphael" }, "", "otherdevice9")).rejects.toThrow(/taken/);
    const second = await join({ kind: "crew", id: "raphael" }, "", "device00001");
    await watcher.wait("left", (m) => m.id === first.room.sessionId);
    const roster = (await second.wait("welcome")).players.filter((p: PlayerInfo) => p.name === "Raphael");
    expect(roster).toHaveLength(1);
    await Promise.all([second.room.leave(), watcher.room.leave()]);
  });

  it("broadcasts cleaned chat and keeps a short history for newcomers", async () => {
    const a = await join({ kind: "crew", id: "marcus" });
    const b = await join(custom, "Bia");
    a.room.send("chat", { text: "  bora   jogar?\n" });
    const line = await b.wait("chat", (m) => m.id === a.room.sessionId);
    expect(line).toMatchObject({ name: "Marcus", text: "bora jogar?", area: "plaza" });

    const c = await join(custom, "Caio");
    const welcome = await c.wait("welcome");
    expect(welcome.chat.map((l: ChatLine) => l.text)).toContain("bora jogar?");
    await Promise.all([a.room.leave(), b.room.leave(), c.room.leave()]);
  });

  it("drops chat floods", async () => {
    const a = await join(custom, "Spam");
    for (let i = 0; i < 12; i++) a.room.send("chat", { text: `msg ${i}` });
    await sleep(300);
    const mine = a.inbox.filter((m) => m.type === "chat" && m.msg.id === a.room.sessionId);
    expect(mine.length).toBe(5);
    await a.room.leave();
  });

  it("shares moves with players in the same area and corrects teleports", async () => {
    const a = await join({ kind: "crew", id: "hadam" });
    const b = await join(custom, "Viewer");
    const start = spawnPoint("plaza");
    await sleep(150);
    a.room.send("move", { x: start.x + 10, y: start.y, dir: "right", moving: true });
    const snap = await b.wait("snap", (s) => s.rows.some((r) => r[0] === a.room.sessionId && r[3] === 3));
    expect(snap.area).toBe("plaza");

    a.room.send("move", { x: start.x + 600, y: start.y, dir: "right", moving: true });
    const fix = await a.wait("correct");
    expect(fix.x).toBeCloseTo(start.x + 10);
    await Promise.all([a.room.leave(), b.room.leave()]);
  });

  it("only lets players through a door they are standing at", async () => {
    const a = await join({ kind: "crew", id: "arthur" });
    a.room.send("travel", { to: "orla" });
    await a.wait("correct");

    // walk to the Orla door in small legal steps, then go in
    const door = doorTiles("plaza").find((d) => d.to === "orla")!;
    const target = { x: door.tx * TILE + TILE / 2, y: door.ty * TILE + TILE / 2 + 4 };
    const welcome = await a.wait("welcome");
    let p = welcome.players.find((x: PlayerInfo) => x.id === a.room.sessionId)!;
    // the server checks distance against time, so move in steps within its slack
    // round the fountain: west along the spawn row, north up a clear column, then to the door
    const path = [
      { x: 12 * TILE + TILE / 2, y: p.y },
      { x: 12 * TILE + TILE / 2, y: 10 * TILE },
      { x: target.x, y: 10 * TILE },
      { x: target.x, y: target.y },
    ];
    for (const wp of path) {
      while (Math.hypot(wp.x - p.x, wp.y - p.y) > 0.5) {
        const d = Math.hypot(wp.x - p.x, wp.y - p.y);
        const s = Math.min(d, 20);
        p = { ...p, x: p.x + ((wp.x - p.x) / d) * s, y: p.y + ((wp.y - p.y) / d) * s };
        a.room.send("move", { x: p.x, y: p.y, dir: "up", moving: true });
        await sleep(15);
      }
    }
    a.room.send("travel", { to: "orla" });
    const arrived = await a.wait("arrived");
    expect(arrived.area).toBe("orla");
    expect(arrived).toMatchObject(spawnPoint("orla", "plaza"));
    await a.room.leave();
  });
});
