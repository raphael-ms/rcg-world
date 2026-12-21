import { PONG, type PongFlight } from "@vb/world-shared";

/** Where the ball meets a racket, this far outside the table's end. */
export const RACKET_X = 8;
/** When a returned ball bounces, as a share of its flight. */
const BOUNCE = 0.72;
const SERVE_BOUNCE = 0.24;

export interface Ball {
  x: number;
  y: number;
  /** Height over the table; below 0 it is falling to the ground. */
  z: number;
  alpha: number;
}

const arc = (z0: number, z1: number, h: number, u: number) => z0 + (z1 - z0) * u + 4 * h * u * (1 - u);

/** The ball `t` of the way through a flight (past 1, it flew by the racket). */
export function ballAt(f: PongFlight, t: number): Ball {
  const x0 = f.from === 0 ? -RACKET_X : PONG.length + RACKET_X;
  const x1 = f.from === 0 ? PONG.length + RACKET_X : -RACKET_X;
  let z: number;
  if (f.out) z = t < 1 ? arc(10, 4, 8, t) : 4 - (t - 1) * 60;
  else if (f.serve && t < SERVE_BOUNCE) z = arc(10, 0, 2, t / SERVE_BOUNCE);
  else if (f.serve && t < BOUNCE) z = arc(0, 0, 15, (t - SERVE_BOUNCE) / (BOUNCE - SERVE_BOUNCE));
  else if (t < BOUNCE) z = arc(10, 0, f.smash ? 7 : 16, t / BOUNCE);
  else if (t < 1) z = arc(0, 9, 4, (t - BOUNCE) / (1 - BOUNCE));
  else z = 9 - (t - 1) * 50;
  return { x: x0 + (x1 - x0) * t, y: f.y0 + (f.y1 - f.y0) * t, z, alpha: Math.max(0, Math.min(1, (1.45 - t) / 0.25)) };
}

/** How many times the ball has hit the table by `t`. */
export function bouncesBy(f: PongFlight, t: number): number {
  return (f.serve && t >= SERVE_BOUNCE ? 1 : 0) + (!f.out && t >= BOUNCE ? 1 : 0);
}
