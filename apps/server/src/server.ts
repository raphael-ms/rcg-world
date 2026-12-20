import { randomBytes } from "node:crypto";
import { createServer as createHttpServer, type IncomingMessage, type Server } from "node:http";
import { WebSocketServer, type WebSocket } from "ws";
import { CODE_ALPHABET, ROOM_CODE_LENGTH, normalizeCode, sanitizeCommand, type ClientMsg, type ServerMsg } from "@vb/protocol";
import { WORLD_PATH } from "@vb/world-shared";
import { Room } from "./Room.ts";
import { World } from "./world/World.ts";
import { attachWorld } from "./world/attach.ts";

const ROOM_IDLE_MS = 5 * 60_000;
const ARENA_HOLD_MS = 90_000;

export interface GameServer {
  port: number;
  rooms: Map<string, Room>;
  /** The open world (Praça do Visconde), on the /world WebSocket path. */
  world: World;
  /** The battle lobby shared by everyone at the world's arena cabinets. */
  openBattle(): string;
  close(): Promise<void>;
}

function newCode(rooms: Map<string, Room>): string {
  for (;;) {
    let code = "";
    for (let i = 0; i < ROOM_CODE_LENGTH; i++) code += CODE_ALPHABET[randomBytes(1)[0]! % CODE_ALPHABET.length];
    if (!rooms.has(code)) return code;
  }
}

function parse(raw: unknown): ClientMsg | null {
  try {
    const msg = JSON.parse(String(raw)) as ClientMsg;
    if (!msg || typeof msg !== "object" || typeof msg.t !== "string") return null;
    if (msg.t === "input") {
      const cmd = sanitizeCommand(msg.cmd);
      return cmd ? { ...msg, cmd } : null;
    }
    return msg;
  } catch {
    return null;
  }
}

export function createServer(port: number, allowedOrigins: string[] = []): Promise<GameServer> {
  const rooms = new Map<string, Room>();
  const idleSince = new Map<string, number>();
  // Rooms opened from the world's arena wait a little for their first player to arrive.
  const held = new Map<string, number>();
  let arenaCode: string | null = null;
  const openBattle = (): string => {
    let room = arenaCode ? rooms.get(arenaCode) : undefined;
    if (!room || room.phase !== "lobby" || room.members.length >= room.capacity()) {
      const code = newCode(rooms);
      room = new Room(code);
      rooms.set(code, room);
      arenaCode = code;
    }
    held.set(room.code, Date.now() + ARENA_HOLD_MS);
    return room.code;
  };
  const world = new World(undefined, openBattle);

  const http: Server = createHttpServer((req, res) => {
    if (req.url === "/health") {
      res.writeHead(200, { "content-type": "application/json", "access-control-allow-origin": "*" });
      res.end(JSON.stringify({ ok: true, rooms: rooms.size, world: world.online }));
      return;
    }
    res.writeHead(404).end();
  });

  const wss = new WebSocketServer({
    server: http,
    maxPayload: 4096,
    verifyClient: ({ origin }: { origin: string }) => allowedOrigins.length === 0 || allowedOrigins.includes(origin),
  });

  wss.on("connection", (ws: WebSocket, req: IncomingMessage) => {
    if (req.url?.split("?")[0] === WORLD_PATH) return attachWorld(world, ws);
    let room: Room | null = null;
    let member: ReturnType<Room["rejoin"]> = null;
    const peer = {
      send(msg: ServerMsg) {
        if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(msg));
      },
    };
    const fail = (message: string) => peer.send({ t: "error", message });

    ws.on("message", (raw) => {
      const msg = parse(raw);
      if (!msg) return;
      if (msg.t === "ping") return peer.send({ t: "pong", at: msg.at });
      if (!room || !member) {
        if (msg.t === "create") {
          const code = newCode(rooms);
          room = new Room(code);
          rooms.set(code, room);
        } else if (msg.t === "join" || msg.t === "rejoin") {
          room = rooms.get(normalizeCode(msg.code)) ?? null;
          if (!room) return fail("Sala não encontrada");
        } else return;
        if (msg.t === "rejoin") {
          member = room.rejoin(peer, msg.token);
          if (!member) {
            room = null;
            return fail("Não foi possível voltar à sala");
          }
          peer.send({ t: "joined", code: room.code, token: msg.token });
          return;
        }
        const token = randomBytes(16).toString("hex");
        peer.send({ t: "joined", code: room.code, token });
        const added = room.addMember(peer, token);
        if (typeof added === "string") {
          room = null;
          return fail(added);
        }
        member = added;
        return;
      }
      if (msg.t === "leave") {
        ws.close();
        return;
      }
      room.handle(member, msg);
    });

    ws.on("close", () => {
      if (room && member) room.disconnect(member);
    });
  });

  // One loop drives every room; each room keeps its own fixed-step accumulator.
  const loop = setInterval(() => {
    const now = Date.now();
    world.update();
    for (const [code, room] of rooms) {
      room.update();
      if (room.empty) {
        const since = idleSince.get(code) ?? now;
        idleSince.set(code, since);
        if ((now - since > ROOM_IDLE_MS || room.members.length === 0) && (held.get(code) ?? 0) < now) {
          rooms.delete(code);
          idleSince.delete(code);
          held.delete(code);
        }
      } else idleSince.delete(code);
    }
  }, 4);

  return new Promise((resolve) => {
    http.listen(port, () => {
      const address = http.address();
      const actual = typeof address === "object" && address ? address.port : port;
      resolve({
        port: actual,
        rooms,
        world,
        openBattle,
        close: () =>
          new Promise<void>((done) => {
            clearInterval(loop);
            for (const c of wss.clients) c.terminate();
            wss.close();
            http.close(() => done());
          }),
      });
    });
  });
}
