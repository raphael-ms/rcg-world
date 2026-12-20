import { randomBytes } from "node:crypto";
import { characterById } from "@vb/data";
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
  EMOTE_BURST,
  EMOTE_WINDOW_MS,
  parseDevice,
  parseEmote,
  parseGame,
  parseLook,
  parseMove,
  parseTravel,
  spawnPoint,
  type AreaId,
  type ChatLine,
  type JoinErrorCode,
  type Look,
  type PlayerInfo,
  type SnapRow,
  type WorldServerMsg,
} from "@vb/world-shared";

/** A connected browser: a WebSocket in production, a stub in tests. */
export interface WorldPeer {
  send(msg: WorldServerMsg): void;
  close(): void;
}

export interface WorldClock {
  now(): number;
}

/** Opens (or reuses) the battle lobby that everyone in the arena joins. */
export type OpenBattle = () => string;

interface Seat extends PlayerInfo {
  device: string | null;
  battleTimes: number[];
  emoteTimes: number[];
  typing: boolean;
  typingTimes: number[];
  peer: WorldPeer | null;
  droppedAt: number;
  lastMoveAt: number;
  chatTimes: number[];
  dirty: boolean;
}

/** How far a door may be from the player asking to go through it. */
const DOOR_REACH = TILE * 1.5;
/** Extra distance allowed per move, on top of speed × elapsed time, for jitter. */
const MOVE_SLACK = TILE;

/**
 * The open world: everyone online walks Praça do Visconde and the game rooms,
 * and chats with whoever is in the same area. Clients move themselves (it is a
 * hangout, not a match) and the world checks that each move is possible.
 *
 * A browser that drops keeps its seat for a while; when it joins again with the
 * same device id it gets the seat back, where it was.
 */
export class World {
  private seats = new Map<string, Seat>();
  private chat = new Map<AreaId, ChatLine[]>();
  private lastSnap = 0;

  constructor(
    private clock: WorldClock = { now: () => Date.now() },
    private openBattle: OpenBattle | null = null,
  ) {}

  get online(): number {
    return this.seats.size;
  }

  /** Handle one decoded message from a peer. Returns the peer's seat id once joined. */
  receive(peer: WorldPeer, seatId: string | null, raw: unknown): string | null {
    if (!raw || typeof raw !== "object") return seatId;
    const { t, d } = raw as { t?: unknown; d?: unknown };
    if (t === "ping") {
      peer.send({ t: "pong" });
      return seatId;
    }
    if (!seatId) {
      if (t !== "join") return null;
      const r = this.join(peer, d);
      if (typeof r === "string") return r;
      peer.send({ t: "error", d: r.error });
      return null;
    }
    const seat = this.seats.get(seatId);
    if (!seat || seat.peer !== peer) return seatId;
    if (t === "move") this.onMove(seat, d);
    else if (t === "chat") this.onChat(seat, d);
    else if (t === "travel") this.onTravel(seat, d);
    else if (t === "look") this.onLook(seat, d);
    else if (t === "battle") this.onBattle(seat);
    else if (t === "emote") this.onEmote(seat, d);
    else if (t === "typing") {
      const on = !!d && typeof d === "object" && (d as { on?: unknown }).on === true;
      if (on === seat.typing || allow(seat.typingTimes, this.clock.now(), 12, 6000)) this.setTyping(seat, on);
    }
    else if (t === "playing") {
      seat.playing = parseGame(d);
      this.broadcast({ t: "updated", d: this.info(seat) });
    }
    return seatId;
  }

  /** The peer's socket closed: keep the seat for a reconnection. */
  drop(peer: WorldPeer, seatId: string | null): void {
    const seat = seatId ? this.seats.get(seatId) : undefined;
    if (!seat || seat.peer !== peer) return;
    this.setTyping(seat, false);
    seat.peer = null;
    seat.droppedAt = this.clock.now();
    seat.moving = false;
    seat.dirty = true;
  }

  /** Call often: sends snapshots and lets go of seats whose browser never came back. */
  update(): void {
    const now = this.clock.now();
    for (const s of [...this.seats.values()]) {
      if (!s.peer && now - s.droppedAt > WORLD.reconnectSeconds * 1000) this.remove(s.id);
    }
    if (now - this.lastSnap >= 1000 / WORLD.snapHz) {
      this.lastSnap = now;
      this.sendSnapshots();
    }
  }

  private join(peer: WorldPeer, raw: unknown): string | { error: { code: JoinErrorCode } } {
    const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
    const look = parseLook(o.look);
    if (!look) return { error: { code: "bad-look" } };
    const device = parseDevice(o.device);

    // the same browser again (a refresh, a dropped connection, a second tab): give its seat back
    const mine = device ? [...this.seats.values()].find((s) => s.device === device) : undefined;
    if (mine) {
      if (this.crewTaken(look, mine.id)) return { error: { code: "taken" } };
      const old = mine.peer;
      mine.peer = peer;
      mine.droppedAt = 0;
      if (old && old !== peer) old.close();
      mine.look = look;
      mine.name = this.nameFor(look, o.name);
      mine.dirty = true;
      mine.lastMoveAt = this.clock.now();
      this.welcome(mine);
      this.broadcast({ t: "updated", d: this.info(mine) }, mine.id);
      return mine.id;
    }

    if (this.crewTaken(look)) return { error: { code: "taken" } };
    if (this.seats.size >= WORLD.maxPlayers) return { error: { code: "full" } };
    const spawn = spawnPoint("plaza", undefined, this.seats.size);
    const seat: Seat = {
      id: randomBytes(6).toString("hex"),
      name: this.nameFor(look, o.name),
      look,
      device,
      peer,
      droppedAt: 0,
      area: "plaza",
      x: spawn.x,
      y: spawn.y,
      dir: "down",
      moving: false,
      playing: null,
      lastMoveAt: this.clock.now(),
      chatTimes: [],
      battleTimes: [],
      emoteTimes: [],
      typing: false,
      typingTimes: [],
      dirty: true,
    };
    this.seats.set(seat.id, seat);
    this.welcome(seat);
    this.broadcast({ t: "joined", d: this.info(seat) }, seat.id);
    return seat.id;
  }

  private welcome(seat: Seat): void {
    seat.peer?.send({ t: "welcome", d: { you: seat.id, players: [...this.seats.values()].map((s) => this.info(s)), chat: this.history(seat.area) } });
  }

  private remove(id: string): void {
    if (!this.seats.delete(id)) return;
    this.broadcast({ t: "left", d: { id } });
  }

  private broadcast(msg: WorldServerMsg, except?: string): void {
    for (const s of this.seats.values()) if (s.id !== except) s.peer?.send(msg);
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

  private onMove(seat: Seat, raw: unknown): void {
    const msg = parseMove(raw);
    if (!msg) return;
    const t = this.clock.now();
    const elapsed = Math.min(1, Math.max(0, (t - seat.lastMoveAt) / 1000));
    const dist = Math.hypot(msg.x - seat.x, msg.y - seat.y);
    if (dist > WORLD.speed * elapsed + MOVE_SLACK || collides(AREAS[seat.area], msg.x, msg.y)) {
      seat.peer?.send({ t: "correct", d: { x: seat.x, y: seat.y } });
      return;
    }
    Object.assign(seat, { lastMoveAt: t, x: msg.x, y: msg.y, dir: msg.dir, moving: msg.moving, dirty: true });
  }

  private onChat(seat: Seat, raw: unknown): void {
    const text = cleanChat(raw && typeof raw === "object" ? (raw as { text?: unknown }).text : undefined);
    const now = this.clock.now();
    if (!text || !allow(seat.chatTimes, now, WORLD.chatBurst, WORLD.chatWindowMs)) return;
    this.setTyping(seat, false);
    const line: ChatLine = { id: seat.id, name: seat.name, text, at: Date.now() };
    const log = this.chat.get(seat.area) ?? [];
    log.push(line);
    if (log.length > WORLD.chatHistory) log.splice(0, log.length - WORLD.chatHistory);
    this.chat.set(seat.area, log);
    this.broadcast({ t: "chat", d: { ...line, area: seat.area } });
  }

  /** Go through a door or exit: only if the player is standing at it. */
  private onTravel(seat: Seat, raw: unknown): void {
    const to = parseTravel(raw);
    if (!to || to === seat.area) return;
    const door = doorTiles(seat.area).find((d) => d.to === to);
    if (!door) return;
    if (Math.hypot(seat.x - (door.tx * TILE + TILE / 2), seat.y - (door.ty * TILE + TILE / 2)) > DOOR_REACH) {
      seat.peer?.send({ t: "correct", d: { x: seat.x, y: seat.y } });
      return;
    }
    this.setTyping(seat, false);
    const p = spawnPoint(to, seat.area);
    Object.assign(seat, { area: to, x: p.x, y: p.y, dir: to === "plaza" ? "down" : "up", moving: false, dirty: true, lastMoveAt: this.clock.now() });
    seat.peer?.send({ t: "arrived", d: { area: to, x: p.x, y: p.y, chat: this.history(to) } });
    this.broadcast({ t: "updated", d: this.info(seat) });
  }

  /** At the arena: everyone gets the same battle lobby, so friends play together. */
  private onBattle(seat: Seat): void {
    if (!this.openBattle || AREAS[seat.area].game !== "battle") return;
    if (!allow(seat.battleTimes, this.clock.now(), 3, 10_000)) return;
    const code = this.openBattle();
    seat.peer?.send({ t: "battleRoom", d: { code } });
    const text = `${seat.name} entrou na sala ${code} do Visconde Battle. Aperte E num fliperama para jogar junto!`;
    for (const s of this.seats.values()) if (s.area === seat.area) s.peer?.send({ t: "notice", d: { area: seat.area, text } });
  }

  private setTyping(seat: Seat, on: boolean): void {
    if (seat.typing === on) return;
    seat.typing = on;
    const msg: WorldServerMsg = { t: "typing", d: { id: seat.id, area: seat.area, on } };
    for (const s of this.seats.values()) if (s.id !== seat.id && s.area === seat.area) s.peer?.send(msg);
  }

  private onEmote(seat: Seat, raw: unknown): void {
    const e = parseEmote(raw);
    if (e === null || !allow(seat.emoteTimes, this.clock.now(), EMOTE_BURST, EMOTE_WINDOW_MS)) return;
    const msg: WorldServerMsg = { t: "emote", d: { id: seat.id, area: seat.area, e } };
    for (const s of this.seats.values()) if (s.id !== seat.id && s.area === seat.area) s.peer?.send(msg);
  }

  private onLook(seat: Seat, raw: unknown): void {
    if (!raw || typeof raw !== "object") return;
    const o = raw as { look?: unknown; name?: unknown };
    const look = parseLook(o.look);
    if (!look || this.crewTaken(look, seat.id)) return;
    seat.look = look;
    seat.name = this.nameFor(look, o.name);
    this.broadcast({ t: "updated", d: this.info(seat) });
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
    for (const s of this.seats.values()) {
      const rows = byArea.get(s.area);
      if (rows) s.peer?.send({ t: "snap", d: { area: s.area, rows } });
    }
  }
}
