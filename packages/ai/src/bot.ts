import { BALANCE, type ItemKind } from "@vb/data";
import { DIRS, FLOOR, SOFT, cellAt, center, playerSpeed, tileOf, walkable, type Command, type GameState, type Player } from "@vb/sim";
import { dangerMap, unsafeAt, type DangerMap } from "./danger.ts";

export type Difficulty = "easy" | "normal" | "hard";

export interface BotProfile {
  /** Ticks between decisions (choosing a goal, deciding to bomb). */
  think: number;
  /** Chance per decision of ignoring the escape check when bombing. */
  blunder: number;
  /** Chance of ignoring a bombing opportunity. */
  hesitate: number;
}

export const PROFILES: Record<Difficulty, BotProfile> = {
  easy: { think: 24, blunder: 0.08, hesitate: 0.5 },
  normal: { think: 10, blunder: 0.015, hesitate: 0.15 },
  hard: { think: 3, blunder: 0, hesitate: 0 },
};

const GOOD_ITEMS: ItemKind[] = ["bombUp", "fireUp", "speedUp", "fullFire", "kick", "glove"];

interface Node {
  idx: number;
  dist: number;
  first: number; // index of the first step from the start, -1 for the start itself
}

export class Bot {
  private rng: number;
  private nextThink = 0;
  private goal: number | null = null;
  private wantBomb = false;
  private lastBomb = false;

  constructor(readonly playerId: number, readonly difficulty: Difficulty = "normal", seed = playerId * 7919) {
    this.rng = seed | 0;
  }

  private random(): number {
    let t = (this.rng = (this.rng + 0x6d2b79f5) | 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Ticks it takes the player to cross one tile. */
  private tileTicks(p: Player): number {
    return Math.ceil((BALANCE.tile * BALANCE.subPixels) / playerSpeed(p));
  }

  /** BFS over walkable tiles. Tiles that will be burning when we arrive are not entered. */
  private search(s: GameState, p: Player, danger: DangerMap): Node[] {
    const start = tileOf(p.y) * s.width + tileOf(p.x);
    const per = this.tileTicks(p);
    const seen = new Map<number, Node>([[start, { idx: start, dist: 0, first: -1 }]]);
    const queue: Node[] = [seen.get(start)!];
    const out: Node[] = [];
    while (queue.length) {
      const n = queue.shift()!;
      out.push(n);
      const x = n.idx % s.width;
      const y = Math.floor(n.idx / s.width);
      for (const d of Object.values(DIRS)) {
        const nx = x + d.dx;
        const ny = y + d.dy;
        const ni = ny * s.width + nx;
        if (seen.has(ni) || !walkable(s, nx, ny)) continue;
        const arrive = (n.dist + 1) * per;
        // Unsafe while we would be passing through.
        if (unsafeAt(danger, ni, arrive) || unsafeAt(danger, ni, arrive - per)) continue;
        const node = { idx: ni, dist: n.dist + 1, first: n.first === -1 ? ni : n.first };
        seen.set(ni, node);
        queue.push(node);
      }
    }
    return out;
  }

  private isSafe(danger: DangerMap, idx: number): boolean {
    return !danger.has(idx);
  }

  /** Is there a safe tile we could reach in time if we dropped a bomb here now? */
  private canEscapeAfterBomb(s: GameState, p: Player): boolean {
    const tx = tileOf(p.x);
    const ty = tileOf(p.y);
    const withBomb = dangerMap(s, [{ tx, ty, range: p.curse === "tiny" ? 1 : p.range, time: BALANCE.fuseTicks }]);
    const per = this.tileTicks(p);
    return this.search(s, p, withBomb).some((n) => n.dist > 0 && this.isSafe(withBomb, n.idx) && n.dist * per < BALANCE.fuseTicks - 20);
  }

  private enemyInRange(s: GameState, p: Player): boolean {
    const tx = tileOf(p.x);
    const ty = tileOf(p.y);
    for (const e of s.players) {
      if (e.id === p.id || !e.alive) continue;
      const ex = tileOf(e.x);
      const ey = tileOf(e.y);
      if (ex !== tx && ey !== ty) continue;
      const dist = Math.abs(ex - tx) + Math.abs(ey - ty);
      if (dist > p.range) continue;
      const dx = Math.sign(ex - tx);
      const dy = Math.sign(ey - ty);
      let clear = true;
      for (let i = 1; i < dist; i++) if (cellAt(s, tx + dx * i, ty + dy * i) !== FLOOR) clear = false;
      if (clear) return true;
    }
    return false;
  }

  private nextToSoft(s: GameState, idx: number): boolean {
    const x = idx % s.width;
    const y = Math.floor(idx / s.width);
    return Object.values(DIRS).some((d) => cellAt(s, x + d.dx, y + d.dy) === SOFT);
  }

  private decide(s: GameState, p: Player, danger: DangerMap, nodes: Node[]): void {
    const here = tileOf(p.y) * s.width + tileOf(p.x);
    this.wantBomb = false;
    this.goal = null;

    if (!this.isSafe(danger, here)) {
      const safe = nodes.find((n) => this.isSafe(danger, n.idx));
      this.goal = safe ? safe.idx : null;
      return;
    }

    const ownBombs = s.bombs.filter((b) => b.owner === p.id).length;
    const canBomb = ownBombs < p.bombs;
    const opportunity = this.enemyInRange(s, p) || this.nextToSoft(s, here);
    if (canBomb && opportunity && this.random() >= PROFILES[this.difficulty].hesitate) {
      if (this.canEscapeAfterBomb(s, p) || this.random() < PROFILES[this.difficulty].blunder) {
        this.wantBomb = true;
        return;
      }
    }

    const safeNodes = nodes.filter((n) => this.isSafe(danger, n.idx));
    const item = safeNodes.find((n) => s.items.some((i) => i.ty * s.width + i.tx === n.idx && GOOD_ITEMS.includes(i.kind)));
    if (item) return void (this.goal = item.idx);

    // Head toward the nearest enemy if one is reachable, otherwise toward soft blocks to dig.
    const enemyTiles = new Set(s.players.filter((e) => e.alive && e.id !== p.id).map((e) => tileOf(e.y) * s.width + tileOf(e.x)));
    const nearEnemy = safeNodes.find((n) => {
      const x = n.idx % s.width;
      const y = Math.floor(n.idx / s.width);
      return n.dist > 0 && [...enemyTiles].some((t) => Math.abs((t % s.width) - x) + Math.abs(Math.floor(t / s.width) - y) <= 2);
    });
    const dig = safeNodes.find((n) => n.dist > 0 && this.nextToSoft(s, n.idx));
    const choice = this.random() < 0.5 ? nearEnemy ?? dig : dig ?? nearEnemy;
    if (choice) return void (this.goal = choice.idx);
    // Nothing to do: wander a little.
    if (safeNodes.length > 1) this.goal = safeNodes[1 + Math.floor(this.random() * (safeNodes.length - 1))]!.idx;
  }

  private steer(s: GameState, p: Player, nodes: Node[]): Command {
    const cmd: Command = { dx: 0, dy: 0, bomb: false, action: false };
    if (this.goal === null) return cmd;
    const target = nodes.find((n) => n.idx === this.goal);
    if (!target) {
      this.goal = null;
      return cmd;
    }
    const tx = tileOf(p.x);
    const ty = tileOf(p.y);
    const stepIdx = target.first;
    if (stepIdx === -1) {
      // We are on the goal tile: settle on its centre.
      const ox = center(tx) - p.x;
      const oy = center(ty) - p.y;
      cmd.dx = Math.sign(ox) as -1 | 0 | 1;
      if (cmd.dx === 0) cmd.dy = Math.sign(oy) as -1 | 0 | 1;
      if (ox === 0 && oy === 0) this.goal = null;
      return cmd;
    }
    const sx = stepIdx % s.width;
    const sy = Math.floor(stepIdx / s.width);
    const assist = BALANCE.cornerAssistPx * BALANCE.subPixels;
    if (sx !== tx) {
      const off = center(ty) - p.y;
      if (Math.abs(off) > assist) cmd.dy = Math.sign(off) as -1 | 1;
      else cmd.dx = Math.sign(sx - tx) as -1 | 1;
    } else {
      const off = center(tx) - p.x;
      if (Math.abs(off) > assist) cmd.dx = Math.sign(off) as -1 | 1;
      else cmd.dy = Math.sign(sy - ty) as -1 | 1;
    }
    return cmd;
  }

  /** The bot's command for this tick. */
  command(s: GameState): Command {
    const p = s.players.find((pl) => pl.id === this.playerId);
    if (!p || !p.alive || s.phase !== "playing") return { dx: 0, dy: 0, bomb: false, action: false };
    const danger = dangerMap(s);
    const nodes = this.search(s, p, danger);
    const here = tileOf(p.y) * s.width + tileOf(p.x);
    const threatened = !this.isSafe(danger, here) && (this.goal === null || !this.isSafe(danger, this.goal));
    if (s.tick >= this.nextThink || threatened) {
      // Even easy bots react to immediate danger, just a little later.
      if (!threatened || s.tick >= this.nextThink - PROFILES[this.difficulty].think + Math.ceil(PROFILES[this.difficulty].think / 3)) {
        this.decide(s, p, danger, nodes);
        this.nextThink = s.tick + PROFILES[this.difficulty].think;
      }
    }
    const cmd = this.steer(s, p, nodes);
    if (this.wantBomb) {
      // Release then press, so the sim sees a fresh press.
      cmd.bomb = !this.lastBomb;
      if (cmd.bomb) this.wantBomb = false;
    }
    this.lastBomb = cmd.bomb;
    return cmd;
  }
}
