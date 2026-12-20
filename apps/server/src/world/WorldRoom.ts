import { Room, type Client } from "@colyseus/core";
import {
  AREAS,
  DIRS,
  TILE,
  WORLD,
  allow,
  cleanChat,
  cleanName,
  collides,
  doorTiles,
  parseGame,
  parseDevice,
  parseLook,
  parseMove,
  parseTravel,
  spawnPoint,
  type AreaId,
  type ChatLine,
  type JoinOptions,
  type Look,
  type PlayerInfo,
  type SnapRow,
} from "@vb/world-shared";
import { characterById } from "@vb/data";

interface Seat extends PlayerInfo {
  device: string | null;
  lastMoveAt: number;
  chatTimes: number[];
  dirty: boolean;
}

/** Thrown from onJoin; the client shows the message. */
export const JOIN_ERRORS = {
  taken: "taken",
  badLook: "bad-look",
} as const;

/** How far a door may be from the player asking to go through it. */
const DOOR_REACH = TILE * 1.5;
/** Extra distance allowed per move, on top of speed × elapsed time, for jitter. */
const MOVE_SLACK = TILE;

/**
 * The open world: everyone online walks Praça do Visconde and the game rooms,
 * and chats with whoever is in the same area. Clients move themselves (it is a
 * hangout, not a match) and the server checks that each move is possible.
 */
export class WorldRoom extends Room {
  override maxClients: number = WORLD.maxPlayers;
  private seats = new Map<string, Seat>();
  private chat = new Map<AreaId, ChatLine[]>();
  private now: () => number = Date.now;

  override onCreate(): void {
    this.patchRate = null; // no schema state: positions go out as "snap" messages
    this.autoDispose = false; // keep chat history while the server is up
    this.clock.setInterval(() => this.sendSnapshots(), 1000 / WORLD.snapHz);

    this.onMessage("move", (client, msg) => this.onMove(client, msg));
    this.onMessage("chat", (client, msg) => this.onChat(client, msg));
    this.onMessage("travel", (client, msg) => this.onTravel(client, msg));
    this.onMessage("look", (client, msg) => this.onLook(client, msg));
    this.onMessage("playing", (client, msg) => {
      const seat = this.seats.get(client.sessionId);
      if (!seat) return;
      seat.playing = parseGame(msg);
      this.broadcast("updated", this.info(seat));
    });
    this.onMessage("*", () => {
      /* ignore unknown messages */
    });
  }

  override onJoin(client: Client, options: Partial<JoinOptions> = {}): void {
    const look = parseLook(options.look);
    if (!look) throw new Error(JOIN_ERRORS.badLook);
    const device = parseDevice(options.device);
    // the same browser joining again (a refresh, a second tab) takes over its old seat
    if (device) for (const s of [...this.seats.values()]) if (s.device === device) this.evict(s.id);
    if (this.crewTaken(look)) throw new Error(JOIN_ERRORS.taken);
    const name = this.nameFor(look, options.name);
    const spawn = spawnPoint("plaza", undefined, this.seats.size);
    const seat: Seat = {
      id: client.sessionId,
      name,
      look,
      device,
      area: "plaza",
      x: spawn.x,
      y: spawn.y,
      dir: "down",
      moving: false,
      playing: null,
      lastMoveAt: this.now(),
      chatTimes: [],
      dirty: true,
    };
    this.seats.set(client.sessionId, seat);
    client.send("welcome", { you: client.sessionId, players: [...this.seats.values()].map((s) => this.info(s)), chat: this.history("plaza") });
    this.broadcast("joined", this.info(seat), { except: client });
  }

  override async onDrop(client: Client): Promise<void> {
    try {
      await this.allowReconnection(client, WORLD.reconnectSeconds);
    } catch {
      // the room is shutting down, or the wait ran out: onLeave tidies up
    }
  }

  override onReconnect(client: Client): void {
    // the seat was taken over by a newer join from the same browser
    if (!this.seats.has(client.sessionId)) client.leave();
  }

  override onLeave(client: Client): void {
    if (!this.seats.delete(client.sessionId)) return;
    this.broadcast("left", { id: client.sessionId });
  }

  private evict(id: string): void {
    this.seats.delete(id);
    this.broadcast("left", { id });
    this.clients.find((c) => c.sessionId === id)?.leave();
  }

  /** For tests: a fake clock. */
  setNow(fn: () => number): void {
    this.now = fn;
  }

  private crewTaken(look: Look, except?: string): boolean {
    if (look.kind !== "crew") return false;
    for (const s of this.seats.values()) if (s.id !== except && s.look.kind === "crew" && s.look.id === look.id) return true;
    return false;
  }

  /** A crew member is always called by their name; an extra picks one. */
  private nameFor(look: Look, raw: unknown): string {
    if (look.kind === "crew") return characterById(look.id).name;
    return cleanName(raw) || "Visitante";
  }

  private info(s: Seat): PlayerInfo {
    const { id, name, look, area, x, y, dir, moving, playing } = s;
    return { id, name, look, area, x, y, dir, moving, playing };
  }

  private history(area: AreaId): ChatLine[] {
    return this.chat.get(area) ?? [];
  }

  private onMove(client: Client, raw: unknown): void {
    const seat = this.seats.get(client.sessionId);
    const msg = parseMove(raw);
    if (!seat || !msg) return;
    const t = this.now();
    const elapsed = Math.min(1, Math.max(0, (t - seat.lastMoveAt) / 1000));
    const dist = Math.hypot(msg.x - seat.x, msg.y - seat.y);
    const tooFar = dist > WORLD.speed * elapsed + MOVE_SLACK;
    if (tooFar || collides(AREAS[seat.area], msg.x, msg.y)) {
      client.send("correct", { x: seat.x, y: seat.y });
      return;
    }
    seat.lastMoveAt = t;
    seat.x = msg.x;
    seat.y = msg.y;
    seat.dir = msg.dir;
    seat.moving = msg.moving;
    seat.dirty = true;
  }

  private onChat(client: Client, raw: unknown): void {
    const seat = this.seats.get(client.sessionId);
    if (!seat) return;
    const text = cleanChat(raw && typeof raw === "object" ? (raw as { text?: unknown }).text : undefined);
    if (!text || !allow(seat.chatTimes, this.now(), WORLD.chatBurst, WORLD.chatWindowMs)) return;
    const line: ChatLine = { id: seat.id, name: seat.name, text, at: this.now() };
    const log = this.chat.get(seat.area) ?? [];
    log.push(line);
    if (log.length > WORLD.chatHistory) log.splice(0, log.length - WORLD.chatHistory);
    this.chat.set(seat.area, log);
    // everyone gets it (so the room list can show activity), clients show their own area's
    this.broadcast("chat", { ...line, area: seat.area });
  }

  /** Go through a door or exit: only if the player is standing at it. */
  private onTravel(client: Client, raw: unknown): void {
    const seat = this.seats.get(client.sessionId);
    const to = parseTravel(raw);
    if (!seat || !to || to === seat.area) return;
    const door = doorTiles(seat.area).find((d) => d.to === to);
    if (!door) return;
    const dx = seat.x - (door.tx * TILE + TILE / 2);
    const dy = seat.y - (door.ty * TILE + TILE / 2);
    if (Math.hypot(dx, dy) > DOOR_REACH) {
      client.send("correct", { x: seat.x, y: seat.y });
      return;
    }
    const from = seat.area;
    const p = spawnPoint(to, from);
    Object.assign(seat, { area: to, x: p.x, y: p.y, dir: to === "plaza" ? "down" : "up", moving: false, dirty: true, lastMoveAt: this.now() });
    client.send("arrived", { area: to, x: p.x, y: p.y, chat: this.history(to) });
    this.broadcast("updated", this.info(seat));
  }

  private onLook(client: Client, raw: unknown): void {
    const seat = this.seats.get(client.sessionId);
    if (!seat || !raw || typeof raw !== "object") return;
    const o = raw as { look?: unknown; name?: unknown };
    const look = parseLook(o.look);
    if (!look || this.crewTaken(look, seat.id)) return;
    seat.look = look;
    seat.name = this.nameFor(look, o.name);
    this.broadcast("updated", this.info(seat));
  }

  /** Positions of everyone who moved, sent to the players in the same area. */
  private sendSnapshots(): void {
    const byArea = new Map<AreaId, SnapRow[]>();
    for (const s of this.seats.values()) {
      if (!s.dirty) continue;
      s.dirty = false;
      const rows = byArea.get(s.area) ?? [];
      rows.push([s.id, Math.round(s.x * 10) / 10, Math.round(s.y * 10) / 10, DIRS.indexOf(s.dir), s.moving ? 1 : 0]);
      byArea.set(s.area, rows);
    }
    if (!byArea.size) return;
    for (const client of this.clients) {
      const seat = this.seats.get(client.sessionId);
      const rows = seat && byArea.get(seat.area);
      if (rows) client.send("snap", { area: seat.area, rows });
    }
  }
}
