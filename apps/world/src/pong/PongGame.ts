import { PONG, PongTable, ROBOT, type PongAction, type PongSide, type PongState } from "@vb/world-shared";
import { sfx } from "../audio/sfx.ts";
import type { WorldClient } from "../net/WorldClient.ts";
import { ballAt, bouncesBy, type Ball } from "./ball.ts";

/** How often my racket's position is sent while it moves. */
const PAD_SEND_MS = 40;

/**
 * The table tennis table as this browser sees it: the server's table when there is
 * one, or a table of my own (me against the robot) when I'm offline. My own racket
 * moves at once; the other one glides to where the server last put it.
 */
export class PongGame {
  state: PongState | null = null;
  /** Racket positions to draw. */
  pads: [number, number] = [PONG.width / 2, PONG.width / 2];
  private flightAt = 0;
  private local: PongTable | null = null;
  private localRev = -1;
  private side: PongSide | null = null;
  private seenAt = 0;
  private sentAt = 0;
  private sentY = -1;
  private bounces = 0;

  constructor(
    private client: WorldClient,
    private myId: () => string,
    /** 0 to 1: how loud the table is from where I am. */
    private volume: () => number,
  ) {}

  /** My side, while I'm playing. */
  get mySide(): PongSide | null {
    return this.side;
  }

  private get remote(): boolean {
    return this.client.status === "online" && this.client.lastTable !== null;
  }

  act(a: PongAction): void {
    if (this.remote) return this.client.table(a);
    const now = performance.now();
    if (a === "join") {
      this.local = new PongTable();
      this.localRev = -1;
      this.local.join(this.myId(), now);
    } else if (a === "leave") this.local?.leave(this.myId(), now);
    else this.local?.swing(this.myId(), now);
  }

  /** Move my racket towards `target` (a place on the table) or by `dir`, no faster than it can go. */
  steer(dir: number, target: number | null, dt: number): void {
    if (this.side === null) return;
    const most = PONG.speed * dt;
    const step = dir !== 0 ? dir * most : target === null ? 0 : Math.max(-most, Math.min(most, target - this.pads[this.side]));
    this.pads[this.side] = Math.max(0, Math.min(PONG.width, this.pads[this.side] + step));
  }

  private take(s: PongState, at: number): void {
    const before = this.state;
    this.state = s;
    this.flightAt = at - s.elapsed;
    const me = this.myId();
    const side = s.seats[0] === me ? 0 : s.seats[1] === me ? 1 : null;
    if (side !== this.side) {
      this.side = side;
      this.sentY = -1;
      if (side !== null) this.pads[side] = s.pads[side];
    }
    const f = s.flight;
    const old = before?.flight;
    const hit = f && s.phase === "rally" && (!old || before!.phase !== "rally" || old.from !== f.from || old.y0 !== f.y0);
    if (hit) {
      this.bounces = 0;
      sfx.racket(this.volume(), f.smash);
    }
    if (side !== null && before && before.phase !== s.phase) {
      if (s.phase === "point") sfx.point(s.winner === side);
      else if (s.phase === "over") sfx.match(s.winner === side);
    }
  }

  update(dt: number): void {
    const now = performance.now();
    if (this.remote) {
      this.local = null;
      const last = this.client.lastTable!;
      if (last.at !== this.seenAt) {
        this.seenAt = last.at;
        this.take(last.state, last.at);
      }
    } else if (this.local) {
      if (this.side !== null) this.local.pad(this.myId(), this.pads[this.side], now);
      this.local.update(now);
      if (this.local.rev !== this.localRev) {
        this.localRev = this.local.rev;
        this.take(this.local.state(now), now);
      } else this.state!.pads = [...this.local.pads];
    } else if (this.state) {
      // the server went away: nobody is at the table any more
      this.state = null;
      this.side = null;
    }

    const s = this.state;
    if (!s) return;
    const k = 1 - Math.exp(-dt * 18);
    for (const i of [0, 1] as const) if (i !== this.side) this.pads[i] += (s.pads[i] - this.pads[i]) * k;
    if (this.side !== null && this.remote) {
      const y = Math.round(this.pads[this.side] * 10) / 10;
      if (y !== this.sentY && now - this.sentAt >= PAD_SEND_MS) {
        this.sentY = y;
        this.sentAt = now;
        this.client.pad(y);
      }
    }
    if (s.flight && s.phase !== "serve") {
      const n = bouncesBy(s.flight, (now - this.flightAt) / s.flight.dur);
      if (n > this.bounces) sfx.bounce(this.volume());
      this.bounces = n;
    }
  }

  /** The rackets moved on the server. */
  onPads(pads: [number, number]): void {
    if (this.state && this.remote) this.state.pads = pads;
  }

  ball(): Ball | null {
    const s = this.state;
    if (!s || s.phase === "idle") return null;
    if (s.phase === "serve") {
      const x = s.server === 0 ? -2 : PONG.length + 2;
      return { x, y: this.pads[s.server], z: 9 + Math.abs(Math.sin(performance.now() / 260)) * 7, alpha: 1 };
    }
    return s.flight ? ballAt(s.flight, (performance.now() - this.flightAt) / s.flight.dur) : null;
  }

  /** The other side's holder, if it's a person. */
  isRobot(side: PongSide): boolean {
    return this.state?.seats[side] === ROBOT;
  }
}
