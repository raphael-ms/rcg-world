import { ARENAS, BALANCE, CHARACTERS, type CharacterId } from "@vb/data";
import { Bot } from "@vb/ai";
import { IDLE, createGame, maxPlayers, step, type Command, type GameState, type SimEvent } from "@vb/sim";
import {
  RECONNECT_GRACE_MS,
  SNAPSHOT_HZ,
  type ClientMsg,
  type LobbyMember,
  type RoomSettings,
  type SeatInfo,
  type ServerMsg,
} from "@vb/protocol";

/** Anything that can receive server messages: a WebSocket in production, a stub in tests. */
export interface Peer {
  send(msg: ServerMsg): void;
}

interface Member {
  token: string;
  peer: Peer | null;
  character: CharacterId | null;
  ready: boolean;
  disconnectedAt: number;
}

interface Seat {
  id: number;
  character: CharacterId;
  member: Member | null;
  bot: Bot | null;
  queue: Command[];
  last: Command;
  ack: number;
}

const TICK_MS = 1000 / BALANCE.tickRate;
const SNAP_EVERY = BALANCE.tickRate / SNAPSHOT_HZ;
const MAX_QUEUE = 6;
const LOBBY_RETURN_MS = 6000;

export interface Clock {
  now(): number;
}

/** One room: a lobby, then matches running the shared simulation at 60 ticks per second. */
export class Room {
  readonly members: Member[] = [];
  settings: RoomSettings = { mode: "standard", arena: "random", bots: 3, difficulty: "normal" };
  phase: "lobby" | "match" = "lobby";
  state: GameState | null = null;
  seats: Seat[] = [];
  private events: SimEvent[] = [];
  private lastTime = 0;
  private acc = 0;
  private endedAt = 0;

  constructor(readonly code: string, private clock: Clock = { now: () => performance.now() }) {}

  get host(): Member | undefined {
    return this.members.find((m) => m.peer) ?? this.members[0];
  }

  get empty(): boolean {
    return this.members.every((m) => !m.peer);
  }

  capacity(): number {
    return maxPlayers(this.settings.mode);
  }

  addMember(peer: Peer, token: string): Member | string {
    if (this.phase !== "lobby") return "A partida já começou";
    if (this.members.length >= this.capacity()) return "Sala cheia";
    const m: Member = { token, peer, character: this.firstFreeCharacter(), ready: false, disconnectedAt: 0 };
    this.members.push(m);
    this.clampBots();
    this.broadcastLobby();
    return m;
  }

  rejoin(peer: Peer, token: string): Member | null {
    const m = this.members.find((x) => x.token === token);
    if (!m) return null;
    m.peer = peer;
    m.disconnectedAt = 0;
    const seat = this.seats.find((s) => s.member === m);
    if (seat) seat.bot = null;
    if (this.phase === "lobby") this.broadcastLobby();
    else if (this.state && seat) {
      peer.send({ t: "start", config: this.state.config, seats: this.seatInfo(), you: seat.id });
      peer.send({ t: "snap", tick: this.state.tick, ack: seat.ack, state: this.state, events: [] });
    }
    return m;
  }

  disconnect(m: Member): void {
    m.peer = null;
    m.disconnectedAt = this.clock.now();
    if (this.phase === "lobby") {
      this.members.splice(this.members.indexOf(m), 1);
      this.broadcastLobby();
    }
  }

  private firstFreeCharacter(): CharacterId | null {
    return CHARACTERS.find((c) => !this.members.some((m) => m.character === c.id))?.id ?? null;
  }

  private clampBots(): void {
    this.settings.bots = Math.max(0, Math.min(this.settings.bots, this.capacity() - this.members.length));
  }

  handle(m: Member, msg: ClientMsg): void {
    switch (msg.t) {
      case "pick":
        if (this.phase !== "lobby" || m.ready) return;
        if (!CHARACTERS.some((c) => c.id === msg.character)) return;
        if (this.members.some((o) => o !== m && o.character === msg.character)) return;
        m.character = msg.character;
        this.broadcastLobby();
        break;
      case "ready":
        if (this.phase !== "lobby" || !m.character) return;
        m.ready = msg.ready;
        this.broadcastLobby();
        break;
      case "settings": {
        if (this.phase !== "lobby" || m !== this.host) return;
        const s = msg.settings;
        if (s.mode === "standard" || s.mode === "battle8") {
          if (this.members.length <= maxPlayers(s.mode)) this.settings.mode = s.mode;
        }
        if (typeof s.arena === "string" && (s.arena === "random" || ARENAS.some((a) => a.id === s.arena))) this.settings.arena = s.arena;
        if (typeof s.bots === "number" && Number.isInteger(s.bots)) this.settings.bots = s.bots;
        if (s.difficulty === "easy" || s.difficulty === "normal" || s.difficulty === "hard") this.settings.difficulty = s.difficulty;
        this.clampBots();
        this.broadcastLobby();
        break;
      }
      case "start":
        if (m === this.host) this.tryStart();
        break;
      case "input": {
        const seat = this.seats.find((x) => x.member === m);
        if (!seat || this.phase !== "match" || !Number.isInteger(msg.seq) || msg.seq <= seat.ack) return;
        if (seat.queue.length >= MAX_QUEUE) {
          // Too far ahead: drop the oldest input but keep a bomb press it carried.
          const dropped = seat.queue.shift()!;
          if (dropped.bomb && seat.queue[0]) seat.queue[0] = { ...seat.queue[0], bomb: true };
        }
        seat.queue.push(msg.cmd);
        seat.ack = msg.seq;
        break;
      }
      default:
        break;
    }
  }

  canStart(): boolean {
    const humans = this.members.filter((m) => m.peer);
    return humans.length >= 1 && humans.every((m) => m.ready && m.character) && humans.length + this.settings.bots >= 2;
  }

  tryStart(): boolean {
    if (this.phase !== "lobby" || !this.canStart()) return false;
    const humans = this.members.filter((m) => m.peer);
    const taken = new Set(humans.map((m) => m.character!));
    const free = CHARACTERS.map((c) => c.id).filter((id) => !taken.has(id));
    const arena = this.settings.arena === "random" ? ARENAS[Math.floor(Math.random() * ARENAS.length)]!.id : this.settings.arena;
    this.seats = humans.map((m, i) => ({ id: i + 1, character: m.character!, member: m, bot: null, queue: [], last: IDLE, ack: 0 }));
    for (let i = 0; i < this.settings.bots; i++) {
      const character = free.splice(Math.floor(Math.random() * free.length), 1)[0]!;
      const id = this.seats.length + 1;
      this.seats.push({ id, character, member: null, bot: new Bot(id, this.settings.difficulty, (Math.random() * 2 ** 31) | 0), queue: [], last: IDLE, ack: 0 });
    }
    this.state = createGame(
      { mode: this.settings.mode, arena },
      this.seats.map((s) => ({ id: s.id, character: s.character })),
      (Math.random() * 2 ** 31) | 0,
    );
    this.phase = "match";
    this.events = [];
    this.acc = 0;
    this.endedAt = 0;
    this.lastTime = this.clock.now();
    for (const s of this.seats) s.member?.peer?.send({ t: "start", config: this.state.config, seats: this.seatInfo(), you: s.id });
    return true;
  }

  seatInfo(): SeatInfo[] {
    return this.seats.map((s) => ({ id: s.id, character: s.character, bot: !s.member }));
  }

  /** Called often by the server loop; runs as many 60 Hz ticks as real time allows. */
  update(): void {
    if (this.phase !== "match" || !this.state) return;
    const now = this.clock.now();
    this.acc += Math.min(now - this.lastTime, TICK_MS * 10);
    this.lastTime = now;
    while (this.acc >= TICK_MS) {
      this.acc -= TICK_MS;
      this.tick(now);
      if (this.phase !== "match") return;
    }
  }

  private tick(now: number): void {
    const s = this.state!;
    const commands: Record<number, Command> = {};
    for (const seat of this.seats) {
      const m = seat.member;
      if (m && !m.peer && !seat.bot && now - m.disconnectedAt > RECONNECT_GRACE_MS) {
        seat.bot = new Bot(seat.id, this.settings.difficulty);
      }
      if (seat.bot) commands[seat.id] = seat.bot.command(s);
      else {
        const next = seat.queue.shift();
        if (next) seat.last = next;
        // Hold movement but never repeat a bomb or action press.
        commands[seat.id] = next ?? { ...seat.last, bomb: false, action: false };
      }
    }
    const { events } = step(s, commands);
    this.events.push(...events);
    if (s.tick % SNAP_EVERY === 0) this.broadcastSnapshot();
    if (s.phase === "matchOver") {
      if (!this.endedAt) {
        this.endedAt = now;
        this.broadcastSnapshot();
      } else if (now - this.endedAt > LOBBY_RETURN_MS) this.returnToLobby();
    }
  }

  private broadcastSnapshot(): void {
    const s = this.state!;
    const events = this.events;
    this.events = [];
    for (const seat of this.seats) seat.member?.peer?.send({ t: "snap", tick: s.tick, ack: seat.ack, state: s, events });
  }

  returnToLobby(): void {
    this.phase = "lobby";
    this.state = null;
    this.seats = [];
    for (let i = this.members.length - 1; i >= 0; i--) if (!this.members[i]!.peer) this.members.splice(i, 1);
    for (const m of this.members) m.ready = false;
    this.clampBots();
    this.broadcastLobby();
  }

  broadcastLobby(): void {
    const host = this.host;
    const members: LobbyMember[] = this.members.map((m) => ({
      id: m.token.slice(0, 8),
      character: m.character,
      ready: m.ready,
      connected: !!m.peer,
      host: m === host,
    }));
    for (const m of this.members)
      m.peer?.send({ t: "lobby", code: this.code, you: m.token.slice(0, 8), members, settings: this.settings, maxPlayers: this.capacity() });
  }
}
