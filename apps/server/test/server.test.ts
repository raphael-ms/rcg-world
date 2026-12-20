import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { WebSocket } from "ws";
import type { ClientMsg, ServerMsg } from "@vb/protocol";
import { createServer, type GameServer } from "../src/server.ts";

let server: GameServer;

class TestClient {
  ws: WebSocket;
  inbox: ServerMsg[] = [];
  private waiters: { pred: (m: ServerMsg) => boolean; resolve: (m: ServerMsg) => void }[] = [];

  constructor(port: number) {
    this.ws = new WebSocket(`ws://127.0.0.1:${port}`);
    this.ws.on("message", (raw) => {
      const m = JSON.parse(String(raw)) as ServerMsg;
      this.inbox.push(m);
      for (const w of [...this.waiters]) if (w.pred(m)) {
        this.waiters.splice(this.waiters.indexOf(w), 1);
        w.resolve(m);
      }
    });
  }

  open() {
    return new Promise<void>((r) => this.ws.once("open", () => r()));
  }

  send(m: ClientMsg) {
    this.ws.send(JSON.stringify(m));
  }

  next<T extends ServerMsg["t"]>(t: T, pred: (m: Extract<ServerMsg, { t: T }>) => boolean = () => true, timeout = 4000) {
    const found = this.inbox.find((m) => m.t === t && pred(m as Extract<ServerMsg, { t: T }>));
    if (found) {
      this.inbox.splice(this.inbox.indexOf(found), 1);
      return Promise.resolve(found as Extract<ServerMsg, { t: T }>);
    }
    return new Promise<Extract<ServerMsg, { t: T }>>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`timeout waiting for ${t}`)), timeout);
      this.waiters.push({
        pred: (m) => m.t === t && pred(m as Extract<ServerMsg, { t: T }>),
        resolve: (m) => {
          clearTimeout(timer);
          this.inbox.splice(this.inbox.indexOf(m), 1);
          resolve(m as Extract<ServerMsg, { t: T }>);
        },
      });
    });
  }

  close() {
    this.ws.close();
  }
}

async function client() {
  const c = new TestClient(server.port);
  await c.open();
  return c;
}

beforeEach(async () => {
  server = await createServer(0);
});
afterEach(async () => {
  await server.close();
});

describe("game server", () => {
  it("creates a room with a 4-letter code and lets a friend join by code", async () => {
    const a = await client();
    a.send({ t: "create" });
    const joined = await a.next("joined");
    expect(joined.code).toMatch(/^[A-Z]{4}$/);
    const b = await client();
    b.send({ t: "join", code: joined.code.toLowerCase() });
    const lobby = await b.next("lobby", (m) => m.members.length === 2);
    expect(lobby.members[0]!.host).toBe(true);
    expect(lobby.members[0]!.character).not.toBe(lobby.members[1]!.character);
    a.close();
    b.close();
  });

  it("rejects unknown codes", async () => {
    const a = await client();
    a.send({ t: "join", code: "ZZZZ" });
    expect((await a.next("error")).message).toMatch(/não encontrada/);
    a.close();
  });

  it("gives each character to one player only", async () => {
    const a = await client();
    a.send({ t: "create" });
    const { code } = await a.next("joined");
    const b = await client();
    b.send({ t: "join", code });
    await b.next("lobby", (m) => m.members.length === 2);
    a.send({ t: "pick", character: "hadam" });
    await b.next("lobby", (m) => m.members[0]!.character === "hadam");
    b.send({ t: "pick", character: "hadam" });
    b.send({ t: "ready", ready: true });
    const lobby = await a.next("lobby", (m) => !!m.members[1]?.ready);
    expect(lobby.members[1]!.character).not.toBe("hadam");
    a.close();
    b.close();
  });

  it("starts when everyone is ready, runs the sim and streams snapshots with input acks", async () => {
    const a = await client();
    a.send({ t: "create" });
    const { code } = await a.next("joined");
    const b = await client();
    b.send({ t: "join", code });
    await a.next("lobby", (m) => m.members.length === 2);
    a.send({ t: "settings", settings: { bots: 2, arena: "castelo" } });
    a.send({ t: "ready", ready: true });
    b.send({ t: "ready", ready: true });
    await a.next("lobby", (m) => m.members.every((x) => x.ready));
    a.send({ t: "start" });
    const start = await a.next("start");
    expect(start.seats).toHaveLength(4);
    expect(start.seats.filter((s) => s.bot)).toHaveLength(2);
    expect(start.config.arena).toBe("castelo");
    const startB = await b.next("start");
    expect(startB.you).not.toBe(start.you);

    for (let i = 1; i <= 5; i++) a.send({ t: "input", seq: i, cmd: { dx: 1, dy: 0, bomb: false, action: false } });
    const snap = await a.next("snap", (m) => m.ack >= 5);
    expect(snap.state.players).toHaveLength(4);
    const later = await a.next("snap", (m) => m.tick > snap.tick + 30);
    expect(later.tick).toBeGreaterThan(snap.tick);
    a.close();
    b.close();
  });

  it("ignores impossible commands", async () => {
    const a = await client();
    a.send({ t: "create" });
    await a.next("joined");
    a.send({ t: "settings", settings: { bots: 1 } });
    a.send({ t: "ready", ready: true });
    await a.next("lobby", (m) => m.members[0]!.ready);
    a.send({ t: "start" });
    await a.next("start");
    a.ws.send(JSON.stringify({ t: "input", seq: 1, cmd: { dx: 5, dy: 0, bomb: false, action: false } }));
    a.send({ t: "input", seq: 2, cmd: { dx: 0, dy: 1, bomb: false, action: false } });
    const snap = await a.next("snap");
    expect(snap.ack).not.toBe(1);
    a.close();
  });

  it("lets a dropped player rejoin the match with their token", async () => {
    const a = await client();
    a.send({ t: "create" });
    const { code, token } = await a.next("joined");
    a.send({ t: "settings", settings: { bots: 1 } });
    a.send({ t: "ready", ready: true });
    await a.next("lobby", (m) => m.members[0]!.ready);
    a.send({ t: "start" });
    const start = await a.next("start");
    a.close();
    await new Promise((r) => setTimeout(r, 100));
    const a2 = await client();
    a2.send({ t: "rejoin", code, token });
    const again = await a2.next("start");
    expect(again.you).toBe(start.you);
    await a2.next("snap");
    a2.close();
  });
});
