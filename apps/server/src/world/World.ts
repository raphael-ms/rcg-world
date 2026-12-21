import { randomBytes } from "node:crypto";
import { characterById } from "@vb/data";
import {
  AREAS,
  BALL,
  MEETS,
  ballBlocked,
  ballSpot,
  goalAt,
  interactableNear,
  parseMeet,
  type BallState,
  type Effect,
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
  PONG,
  PONG_AREA,
  PONG_TABLE,
  PongTable,
  ROBOT,
  parseDevice,
  parseEmote,
  parseGame,
  parseLook,
  parseMove,
  parsePong,
  parsePongPad,
  pongStand,
  parseTravel,
  spawnPoint,
  type AreaId,
  type ChatLine,
  type JoinErrorCode,
  type Look,
  type PlayerInfo,
  type PongResult,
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
  pongTimes: number[];
  peer: WorldPeer | null;
  droppedAt: number;
  lastMoveAt: number;
  chatTimes: number[];
  dirty: boolean;
  effectUntil: number;
  drinkTimes: number[];
  kickTimes: number[];
  meetTimes: number[];
}

/** How far a door may be from the player asking to go through it. */
const DOOR_REACH = TILE * 1.5;
/** Extra distance allowed per move, on top of speed × elapsed time, for jitter. */
const MOVE_SLACK = TILE;
/** How close to the table one must be to take a side. */
const PONG_REACH = TILE * 2;
/** How often racket positions go out while they move. */
const PONG_PADS_MS = 50;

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
  private ball: BallState = { ...ballSpot(), vx: 0, vy: 0, left: 0, right: 0 };
  private ballAt = 0;
  /** Was the ball moving at the last snapshot? (one more snapshot goes out when it stops) */
  private ballSent = true;
  /** Name of whoever touched the ball last, for "GOOOL de ...". */
  private lastTouch = "";
  /** After a goal, the ball sits in the net until this time, then goes back to the middle. */
  private kickoffAt = 0;
  private pong = new PongTable(Math.random, (r) => this.onPongResult(r));
  private pongRev = 0;
  private pongPadsAt = 0;
  private pongPads = "";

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
    else if (t === "drink") this.onDrink(seat);
    else if (t === "kick") this.onKick(seat);
    else if (t === "meet") this.onMeet(seat, d);
    else if (t === "table") this.onPong(seat, d);
    else if (t === "pad") {
      const y = parsePongPad(d);
      if (y !== null) this.pong.pad(seat.id, y, this.clock.now());
    }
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
    this.leavePong(seat);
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
      else if (s.effect && now >= s.effectUntil) {
        s.effect = null;
        this.broadcast({ t: "updated", d: this.info(s) });
      }
    }
    this.stepBall(now);
    this.updatePong(now);
    if (now - this.lastSnap >= 1000 / WORLD.snapHz) {
      this.lastSnap = now;
      this.sendSnapshots();
      const moving = this.ball.vx !== 0 || this.ball.vy !== 0;
      if (moving || this.ballSent) this.sendBall();
      this.ballSent = moving;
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
      effect: null,
      effectUntil: 0,
      drinkTimes: [],
      kickTimes: [],
      meetTimes: [],
      lastMoveAt: this.clock.now(),
      chatTimes: [],
      battleTimes: [],
      emoteTimes: [],
      typing: false,
      typingTimes: [],
      pongTimes: [],
      dirty: true,
    };
    this.seats.set(seat.id, seat);
    this.welcome(seat);
    this.broadcast({ t: "joined", d: this.info(seat) }, seat.id);
    return seat.id;
  }

  private welcome(seat: Seat): void {
    seat.peer?.send({ t: "welcome", d: { you: seat.id, players: [...this.seats.values()].map((s) => this.info(s)), chat: this.history(seat.area) } });
    if (seat.area === "plaza") seat.peer?.send({ t: "ball", d: this.ballState() });
    this.showPong(seat);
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
    const { id, name, look, area, x, y, dir, moving, playing, effect } = s;
    return { id, name, look, area, x, y, dir, moving, playing, effect };
  }

  private history(area: AreaId): ChatLine[] {
    return this.chat.get(area) ?? [];
  }

  private onMove(seat: Seat, raw: unknown): void {
    const msg = parseMove(raw);
    // at the table, the racket moves the player
    if (!msg || this.pong.sideOf(seat.id) !== null) return;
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
    if (!to || to === seat.area || this.pong.sideOf(seat.id) !== null) return;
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
    if (to === "plaza") seat.peer?.send({ t: "ball", d: this.ballState() });
    this.showPong(seat);
    this.broadcast({ t: "updated", d: this.info(seat) });
  }

  /** At the arena: everyone gets the same battle lobby, so friends play together. */
  private onBattle(seat: Seat): void {
    if (!this.openBattle || AREAS[seat.area].game !== "battle") return;
    if (!allow(seat.battleTimes, this.clock.now(), 3, 10_000)) return;
    const code = this.openBattle();
    seat.peer?.send({ t: "battleRoom", d: { code } });
    this.notice(seat.area, `${seat.name} entrou na sala ${code} do Visconde Battle. Aperte E num fliperama para jogar junto!`);
  }

  private notice(area: AreaId, text: string): void {
    for (const s of this.seats.values()) if (s.area === area) s.peer?.send({ t: "notice", d: { area, text } });
  }

  private onPong(seat: Seat, raw: unknown): void {
    const act = parsePong(raw);
    const now = this.clock.now();
    if (act === "swing") return this.pong.swing(seat.id, now);
    if (act === "leave") return this.leavePong(seat);
    if (act !== "join" || seat.area !== PONG_AREA || this.pong.sideOf(seat.id) !== null) return;
    const t = PONG_TABLE;
    const far = Math.hypot(Math.max(t.x - seat.x, 0, seat.x - t.x - t.w), Math.max(t.y - seat.y, 0, seat.y - t.y - t.h));
    if (far > PONG_REACH || !allow(seat.pongTimes, now, 4, 10_000)) return;
    // the nearer end, if it's free
    const side = this.pong.join(seat.id, now, seat.x < t.x + t.w / 2 ? 0 : 1);
    if (side === null) return;
    const rival = this.seats.get(this.pong.seats[side === 0 ? 1 : 0] ?? "");
    this.notice(PONG_AREA, rival ? `Ping-pong: ${seat.name} x ${rival.name}!` : `${seat.name} foi para a mesa de ping-pong. Aperte E na mesa para desafiar!`);
  }

  private leavePong(seat: Seat): void {
    if (this.pong.leave(seat.id, this.clock.now())) Object.assign(seat, { moving: false, dirty: true, lastMoveAt: this.clock.now() });
  }

  private onPongResult(r: PongResult): void {
    const name = (id: string) => (id === ROBOT ? "o robô" : (this.seats.get(id)?.name ?? "?"));
    const text = `Ping-pong: ${name(r.winner)} venceu ${name(r.loser)} por ${r.score[0]} a ${r.score[1]}!`;
    this.notice(PONG_AREA, text);
  }

  /** The table as it is now, for someone who just got to it. */
  private showPong(seat: Seat): void {
    if (seat.area === PONG_AREA) seat.peer?.send({ t: "table", d: this.pong.state(this.clock.now()) });
  }

  private updatePong(now: number): void {
    this.pong.update(now);
    for (const side of [0, 1] as const) {
      const seat = this.seats.get(this.pong.seats[side] ?? "");
      if (!seat) continue;
      const p = pongStand(side, this.pong.pads[side] / PONG.width);
      const moving = Math.abs(p.y - seat.y) > 0.2;
      if (moving || moving !== seat.moving || p.x !== seat.x || p.dir !== seat.dir) Object.assign(seat, { ...p, moving, lastMoveAt: now, dirty: true });
    }
    const pads = this.pong.pads.map((y) => Math.round(y)).join();
    let msg: WorldServerMsg | null = null;
    if (this.pong.rev !== this.pongRev) msg = { t: "table", d: this.pong.state(now) };
    else if (pads !== this.pongPads && now - this.pongPadsAt >= PONG_PADS_MS) msg = { t: "pads", d: { pads: [...this.pong.pads] } };
    if (!msg) return;
    this.pongRev = this.pong.rev;
    this.pongPads = pads;
    this.pongPadsAt = now;
    for (const s of this.seats.values()) if (s.area === PONG_AREA) s.peer?.send(msg);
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
    // only Arthur can be the buffalo: anyone else keeps the juice's good mood
    if (seat.effect === "buffalo" && !isArthur(look)) seat.effect = "happy";
    this.broadcast({ t: "updated", d: this.info(seat) });
  }

  // ---------- Tia Lila's juice ----------

  /** At Tia Lila's counter: happier for a while, and Arthur turns into the Búfalo Animal. */
  private onDrink(seat: Seat): void {
    if (interactableNear(AREAS[seat.area], seat.x, seat.y, TILE * 2)?.kind !== "juice") return;
    const now = this.clock.now();
    if (!allow(seat.drinkTimes, now, 3, 10_000)) return;
    const effect: Effect = isArthur(seat.look) ? "buffalo" : "happy";
    seat.effect = effect;
    seat.effectUntil = now + (effect === "buffalo" ? WORLD.buffaloMs : WORLD.happyMs);
    this.broadcast({ t: "updated", d: this.info(seat) });
    const text =
      effect === "buffalo"
        ? `${seat.name} tomou o Suco com água de bica e... virou o BÚFALO ANIMAL!`
        : `${seat.name} tomou um Suco com água de bica da Tia Lila e ficou mais feliz!`;
    for (const s of this.seats.values()) {
      if (s.area !== seat.area) continue;
      s.peer?.send({ t: "drank", d: { id: seat.id, area: seat.area, effect } });
      s.peer?.send({ t: "notice", d: { area: seat.area, text } });
    }
  }

  // ---------- meeting someone ----------

  /** A high five or a hug: both must be in the same area, close together. */
  private onMeet(seat: Seat, raw: unknown): void {
    const m = parseMeet(raw);
    const other = m ? this.seats.get(m.with) : undefined;
    if (!m || !other || other === seat || !other.peer || other.area !== seat.area) return;
    if (Math.hypot(other.x - seat.x, other.y - seat.y) > WORLD.meetReach + MOVE_SLACK / 2) return;
    if (!allow(seat.meetTimes, this.clock.now(), 4, 6000)) return;
    const text = `${seat.name} ${MEETS[m.kind]!.line} ${other.name}!`;
    for (const s of this.seats.values()) {
      if (s.area !== seat.area) continue;
      s.peer?.send({ t: "met", d: { a: seat.id, b: other.id, area: seat.area, kind: m.kind } });
      s.peer?.send({ t: "notice", d: { area: seat.area, text } });
    }
  }

  // ---------- the ball ----------

  private ballState(): BallState {
    const b = this.ball;
    return { x: Math.round(b.x * 10) / 10, y: Math.round(b.y * 10) / 10, vx: Math.round(b.vx), vy: Math.round(b.vy), left: b.left, right: b.right };
  }

  private sendBall(): void {
    const msg: WorldServerMsg = { t: "ball", d: this.ballState() };
    for (const s of this.seats.values()) if (s.area === "plaza") s.peer?.send(msg);
  }

  /** Kick: the way from my feet to the ball (or the way I face, if I'm on top of it). */
  private onKick(seat: Seat): void {
    if (seat.area !== "plaza" || this.kickoffAt) return;
    const b = this.ball;
    const dx = b.x - seat.x;
    const dy = b.y - (seat.y - 4);
    const d = Math.hypot(dx, dy);
    if (d > BALL.kickReach || !allow(seat.kickTimes, this.clock.now(), 6, 3000)) return;
    let ux = dx / d;
    let uy = dy / d;
    if (!(d > 3)) [ux, uy] = facing(seat.dir);
    b.vx = ux * BALL.kick;
    b.vy = uy * BALL.kick;
    this.lastTouch = seat.name;
    this.ballSent = true;
    this.sendBall();
  }

  /** Roll the ball: friction, players' touches, walls, and goals. */
  private stepBall(now: number): void {
    const b = this.ball;
    const dt = this.ballAt ? Math.min(0.05, (now - this.ballAt) / 1000) : 0;
    this.ballAt = now;
    if (this.kickoffAt) {
      if (now < this.kickoffAt) return;
      this.kickoffAt = 0;
      Object.assign(b, ballSpot(), { vx: 0, vy: 0 });
      this.ballSent = true;
      return;
    }
    if (dt <= 0) return;
    // touches: walking into the ball pushes it ahead of you
    for (const s of this.seats.values()) {
      if (s.area !== "plaza" || !s.peer) continue;
      const fx = s.x;
      const fy = s.y - 3;
      const dx = b.x - fx;
      const dy = b.y - fy;
      const d = Math.hypot(dx, dy);
      const reach = BALL.radius + 8;
      if (d >= reach) continue;
      const ux = d > 0.01 ? dx / d : facing(s.dir)[0];
      const uy = d > 0.01 ? dy / d : facing(s.dir)[1];
      const along = b.vx * ux + b.vy * uy;
      if (along < BALL.dribble) {
        b.vx += (BALL.dribble - along) * ux;
        b.vy += (BALL.dribble - along) * uy;
      }
      // step out of the player's feet, if the way is clear
      const nx = fx + ux * reach;
      const ny = fy + uy * reach;
      if (!ballBlocked(nx, ny)) {
        b.x = nx;
        b.y = ny;
      }
      this.lastTouch = s.name;
    }
    if (b.vx === 0 && b.vy === 0) return;
    const keep = Math.pow(BALL.friction, dt);
    b.vx *= keep;
    b.vy *= keep;
    if (Math.hypot(b.vx, b.vy) < 6) {
      b.vx = 0;
      b.vy = 0;
      return;
    }
    // move one axis at a time, bouncing off what it hits
    const nx = b.x + b.vx * dt;
    if (ballBlocked(nx, b.y)) b.vx = -b.vx * BALL.bounce;
    else b.x = nx;
    const ny = b.y + b.vy * dt;
    if (ballBlocked(b.x, ny)) b.vy = -b.vy * BALL.bounce;
    else b.y = ny;
    const side = goalAt(b.x, b.y);
    if (side) this.scored(side, now);
  }

  /** The ball is in a net: a point for the other side, then kick-off from the middle. */
  private scored(side: "left" | "right", now: number): void {
    const b = this.ball;
    if (side === "left") b.right++;
    else b.left++;
    b.vx = 0;
    b.vy = 0;
    this.kickoffAt = now + BALL.goalPauseMs;
    this.ballSent = true;
    const by = this.lastTouch;
    const text = `GOOOL${by ? ` de ${by}` : ""}! Placar: ${b.left} x ${b.right}`;
    for (const s of this.seats.values()) {
      if (s.area !== "plaza") continue;
      s.peer?.send({ t: "goal", d: { side, by, left: b.left, right: b.right } });
      s.peer?.send({ t: "notice", d: { area: "plaza", text } });
    }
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

const isArthur = (look: Look) => look.kind === "crew" && look.id === "arthur";

function facing(dir: (typeof DIRS)[number]): [number, number] {
  return dir === "up" ? [0, -1] : dir === "down" ? [0, 1] : dir === "left" ? [-1, 0] : [1, 0];
}
