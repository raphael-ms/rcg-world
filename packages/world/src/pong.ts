/**
 * The table tennis table on the plaza. One `PongTable` holds the rules: the server
 * runs it for everyone, and the client runs its own when it is offline.
 *
 * The table lies along x: side 0 plays on the left, side 1 on the right, and rackets
 * slide along y. A ball in play is a "flight", a straight line from one racket to a
 * point on the other end, so clients can draw it from a single message.
 */
export const PONG = {
  length: 240,
  width: 120,
  /** How far from a racket's centre the ball can still be hit. */
  reach: 18,
  /** Racket speed, table units per second. */
  speed: 210,
  winAt: 11,
  /** First flight of a rally, and the fastest a normal rally gets. */
  flightMs: 1150,
  minFlightMs: 560,
  /** A smash takes this share of a normal flight. */
  smash: 0.7,
  /** A swing this long before the ball arrives makes a smash. */
  swingMs: 320,
  swingCooldownMs: 700,
  /** Extra time for a racket position that is still on the wire. */
  graceMs: 140,
  autoServeMs: 6000,
  robotServeMs: 1000,
  pointMs: 1300,
  /** A player who touches nothing for this long gives up their side. */
  idleMs: 45_000,
} as const;

export type PongSide = 0 | 1;
/** Who holds a side: a player's id, the robot, or nobody. */
export type PongSeat = string | null;
export const ROBOT = "robot";

export interface PongFlight {
  from: PongSide;
  y0: number;
  y1: number;
  dur: number;
  serve: boolean;
  smash: boolean;
  /** It will miss the table. */
  out: boolean;
}

export type PongPhase = "idle" | "serve" | "rally" | "point" | "over";

export interface PongState {
  seats: [PongSeat, PongSeat];
  score: [number, number];
  phase: PongPhase;
  server: PongSide;
  pads: [number, number];
  /** The ball in play, or the one that just ended the point. */
  flight: PongFlight | null;
  /** How long ago the flight began, in ms, when this was sent. */
  elapsed: number;
  /** Who won the last point (or, when it's over, the match). */
  winner: PongSide | null;
}

export interface PongResult {
  winner: string;
  loser: string;
  score: [number, number];
}

const other = (s: PongSide): PongSide => (s === 0 ? 1 : 0);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const clampPad = (y: number) => clamp(y, 0, PONG.width);

export class PongTable {
  seats: [PongSeat, PongSeat] = [null, null];
  score: [number, number] = [0, 0];
  phase: PongPhase = "idle";
  server: PongSide = 0;
  pads: [number, number] = [PONG.width / 2, PONG.width / 2];
  winner: PongSide | null = null;
  /** Goes up whenever something other than a racket's position changes. */
  rev = 0;
  private flight: PongFlight | null = null;
  private flightAt = 0;
  private phaseAt = 0;
  private hits = 0;
  private lastInput: [number, number] = [0, 0];
  private lastPad: [number, number] = [0, 0];
  private swingAt: [number, number] = [-Infinity, -Infinity];
  private robotAim = 0;
  private robotAt = 0;

  constructor(
    private random: () => number = Math.random,
    private onFinish: (r: PongResult) => void = () => {},
  ) {}

  sideOf(id: string): PongSide | null {
    return this.seats[0] === id ? 0 : this.seats[1] === id ? 1 : null;
  }

  state(now: number): PongState {
    return {
      seats: [...this.seats],
      score: [...this.score],
      phase: this.phase,
      server: this.server,
      pads: [...this.pads],
      flight: this.flight,
      elapsed: this.flight ? now - this.flightAt : 0,
      winner: this.winner,
    };
  }

  /** Take a side (the preferred one if it can be had). The robot fills the other until someone comes. */
  join(id: string, now: number, prefer: PongSide = 0): PongSide | null {
    const mine = this.sideOf(id);
    if (mine !== null) return mine;
    const free = (s: PongSide) => this.seats[s] === null || this.seats[s] === ROBOT;
    const side = free(prefer) ? prefer : free(other(prefer)) ? other(prefer) : null;
    if (side === null) return null;
    this.seats[side] = id;
    if (this.seats[other(side)] === null) this.seats[other(side)] = ROBOT;
    this.pads[side] = PONG.width / 2;
    this.lastPad[side] = now;
    this.lastInput = [now, now];
    this.newMatch(now);
    return side;
  }

  /** Give up a side: the robot takes over from someone who still has a person across the table. */
  leave(id: string, now: number): boolean {
    const side = this.sideOf(id);
    if (side === null) return false;
    const rival = this.seats[other(side)];
    if (rival && rival !== ROBOT) {
      this.seats[side] = ROBOT;
      this.newMatch(now);
    } else {
      this.seats = [null, null];
      this.score = [0, 0];
      this.flight = null;
      this.winner = null;
      this.setPhase("idle", now);
    }
    return true;
  }

  /** A player's racket moved. It can't go faster than a racket goes. */
  pad(id: string, y: number, now: number): void {
    const side = this.sideOf(id);
    if (side === null || !Number.isFinite(y)) return;
    const most = PONG.speed * clamp((now - this.lastPad[side]) / 1000, 0, 1) + 16;
    this.pads[side] = clampPad(clamp(y, this.pads[side] - most, this.pads[side] + most));
    this.lastPad[side] = now;
    this.lastInput[side] = now;
  }

  /** Serve, smash or ask for a rematch, whichever fits the moment. */
  swing(id: string, now: number): void {
    const side = this.sideOf(id);
    if (side === null) return;
    this.lastInput[side] = now;
    if (this.phase === "serve") {
      if (side === this.server) this.serve(now);
    } else if (this.phase === "rally") {
      if (now - this.swingAt[side] >= PONG.swingCooldownMs) this.swingAt[side] = now;
    } else if (this.phase === "over" && now - this.phaseAt > PONG.pointMs) {
      this.newMatch(now);
    }
  }

  update(now: number): void {
    if (this.phase === "idle") return;
    for (const s of [0, 1] as const) {
      const id = this.seats[s];
      if (id && id !== ROBOT && now - this.lastInput[s] > PONG.idleMs) this.leave(id, now);
    }
    this.moveRobot(now);
    if (this.phase === "serve") {
      const wait = this.seats[this.server] === ROBOT ? PONG.robotServeMs : PONG.autoServeMs;
      if (now - this.phaseAt >= wait) this.serve(now);
    } else if (this.phase === "rally") {
      this.updateRally(now);
    } else if (this.phase === "point" && now - this.phaseAt >= PONG.pointMs) {
      this.flight = null;
      // two serves each, then one each from 10-10
      const played = this.score[0] + this.score[1];
      const deuce = this.score[0] >= PONG.winAt - 1 && this.score[1] >= PONG.winAt - 1;
      if (deuce || played % 2 === 0) this.server = other(this.server);
      this.setPhase("serve", now);
    }
  }

  private setPhase(p: PongPhase, now: number): void {
    this.phase = p;
    this.phaseAt = now;
    this.rev++;
  }

  private newMatch(now: number): void {
    this.score = [0, 0];
    this.flight = null;
    this.winner = null;
    // a person serves first
    this.server = this.seats[0] === ROBOT ? 1 : this.seats[1] === ROBOT ? 0 : this.random() < 0.5 ? 0 : 1;
    this.setPhase("serve", now);
  }

  private serve(now: number): void {
    this.hits = 0;
    this.swingAt = [-Infinity, -Infinity];
    // across the diagonal, like the real thing, with a little surprise
    const y = this.pads[this.server];
    this.launch(this.server, y, PONG.width - y + (this.random() - 0.5) * 40, now, false);
    this.setPhase("rally", now);
  }

  private launch(from: PongSide, y0: number, y1: number, at: number, smash: boolean): void {
    // only a smash is risky: a normal hit always lands
    const out = smash && (y1 < -4 || y1 > PONG.width + 4);
    const pace = Math.max(PONG.minFlightMs, PONG.flightMs * 0.94 ** this.hits);
    this.flight = { from, y0, y1: out ? y1 : clamp(y1, 6, PONG.width - 6), dur: Math.round(pace * (smash ? PONG.smash : 1)), serve: this.hits === 0, smash, out };
    this.flightAt = at;
    this.hits++;
    this.rev++;
    // the robot misjudges the ball more as the rally heats up
    this.robotAim = (this.random() + this.random() - 1) * (15 + this.hits * 1.6 + (smash ? 10 : 0));
  }

  private updateRally(now: number): void {
    const f = this.flight!;
    const due = this.flightAt + f.dur;
    if (now < due) return;
    const side = other(f.from);
    if (f.out) return this.point(side, now);
    const off = f.y1 - this.pads[side];
    if (Math.abs(off) <= PONG.reach) {
      const robot = this.seats[side] === ROBOT;
      const early = due - this.swingAt[side];
      const smash = robot ? this.random() < 0.12 && Math.abs(off) < 6 : early <= PONG.swingMs && early >= -PONG.graceMs;
      // off the racket's centre, the ball goes that way; a smash more so
      const y1 = f.y1 + (off / PONG.reach) * (smash ? 105 : 80);
      this.launch(side, f.y1, y1, now - due > 60 ? now : due, smash);
    } else if (this.seats[side] === ROBOT || now >= due + PONG.graceMs) {
      this.point(f.from, now);
    }
  }

  private point(to: PongSide, now: number): void {
    this.score[to]++;
    this.winner = to;
    const won = this.score[to] >= PONG.winAt && this.score[to] - this.score[other(to)] >= 2;
    this.setPhase(won ? "over" : "point", now);
    if (won) this.onFinish({ winner: this.seats[to]!, loser: this.seats[other(to)]!, score: [this.score[to], this.score[other(to)]] });
  }

  private moveRobot(now: number): void {
    const dt = clamp((now - this.robotAt) / 1000, 0, 0.1);
    this.robotAt = now;
    for (const s of [0, 1] as const) {
      if (this.seats[s] !== ROBOT) continue;
      const incoming = this.phase === "rally" && this.flight && this.flight.from !== s;
      const want = clampPad(incoming ? this.flight!.y1 + this.robotAim : PONG.width / 2);
      const step = (incoming ? 125 : 70) * dt;
      this.pads[s] += clamp(want - this.pads[s], -step, step);
    }
  }
}
