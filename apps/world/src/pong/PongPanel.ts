import type Phaser from "phaser";
import { PONG, type PongSide } from "@vb/world-shared";
import { PAL } from "../gfx/palette.ts";
import { RACKET_X } from "./ball.ts";
import type { PongGame } from "./PongGame.ts";

const W = 336;
const H = 190;
/** The table's top-left corner on the canvas. */
const OX = (W - PONG.length) / 2;
const OY = 40;

const RACKET = [PAL.red, PAL.blue] as const;

export interface PongPanelHooks {
  nameOf(seat: string): string;
  /** A player's picture facing the table, or null if there's none. */
  portrait(side: PongSide): Phaser.Textures.Frame | null;
}

/** The big view of the table for whoever is playing, with mouse and touch controls. */
export class PongPanel {
  private root = document.getElementById("pong")!;
  private canvas = document.createElement("canvas");
  private names: [HTMLElement, HTMLElement];
  private score = document.createElement("b");
  private button = document.createElement("button");
  /** Where the pointer wants my racket, in table units. */
  target: number | null = null;
  private trail: { x: number; y: number }[] = [];

  constructor(private game: PongGame, private hooks: PongPanelHooks) {
    this.canvas.width = W;
    this.canvas.height = H;
    const head = document.createElement("div");
    head.className = "score";
    this.names = [document.createElement("span"), document.createElement("span")];
    head.append(this.names[0], this.score, this.names[1]);
    const keys = document.createElement("div");
    keys.className = "keys";
    keys.textContent = matchMedia("(pointer: coarse)").matches
      ? "Arraste na mesa para mover a raquete. Corte um pouco antes de a bola chegar!"
      : "↑ ↓, W S ou mouse: raquete · Espaço ou clique: sacar e cortar · Esc: sair\nPara cortar, aperte um pouco antes de a bola chegar.";
    const row = document.createElement("div");
    row.className = "row";
    const leave = document.createElement("button");
    for (const b of [this.button, leave]) {
      b.type = "button";
      b.className = "btn";
      // keep the keyboard on the game: a focused button would also take the space bar
      b.addEventListener("pointerdown", (e) => e.preventDefault());
      b.tabIndex = -1;
    }
    this.button.classList.add("go");
    this.button.addEventListener("pointerdown", () => game.act("swing"));
    leave.textContent = "Sair";
    leave.addEventListener("click", () => game.act("leave"));
    row.append(this.button, leave);
    this.root.replaceChildren(head, this.canvas, keys, row);

    const aim = (e: PointerEvent) => {
      const r = this.canvas.getBoundingClientRect();
      this.target = Math.max(0, Math.min(PONG.width, ((e.clientY - r.top) / r.height) * H - OY));
    };
    this.canvas.addEventListener("pointermove", aim);
    this.canvas.addEventListener("pointerdown", (e) => {
      (document.activeElement as HTMLElement | null)?.blur();
      this.canvas.setPointerCapture(e.pointerId);
      aim(e);
      // a finger on the table only moves the racket: the button swings
      if (e.pointerType === "mouse") game.act("swing");
    });
  }

  get open(): boolean {
    return !this.root.classList.contains("hidden");
  }

  update(): void {
    const side = this.game.mySide;
    if ((side !== null) !== this.open) {
      this.root.classList.toggle("hidden", side === null);
      this.target = null;
      this.trail = [];
    }
    if (side === null) return;
    this.fit();
    const s = this.game.state!;
    for (const i of [0, 1] as const) {
      this.names[i].textContent = this.hooks.nameOf(s.seats[i]!);
      this.names[i].className = i === side ? "me" : "";
    }
    this.score.textContent = `${s.score[0]} x ${s.score[1]}`;
    this.button.textContent = s.phase === "serve" ? "Sacar" : s.phase === "over" ? "Revanche" : "Cortar";
    this.draw(side);
  }

  /** The largest half-step scale that leaves room for the score and the chat. */
  private fit(): void {
    const room = Math.min((window.innerWidth - 40) / W, (window.innerHeight * 0.62) / H);
    const scale = room < 1 ? room : Math.floor(room * 2) / 2;
    const w = `${Math.round(W * scale)}px`;
    if (this.canvas.style.width === w) return;
    this.canvas.style.width = w;
    this.canvas.style.height = `${Math.round(H * scale)}px`;
  }

  private message(side: PongSide): string {
    const s = this.game.state!;
    const winner = s.winner !== null ? this.hooks.nameOf(s.seats[s.winner]!) : "";
    if (s.phase === "serve") return s.server === side ? "Seu saque!" : `Saque: ${this.hooks.nameOf(s.seats[s.server]!)}`;
    if (s.phase === "point") return s.flight?.out ? `Fora! Ponto: ${winner}` : `Ponto: ${winner}`;
    if (s.phase === "over") return s.winner === side ? "Você venceu!" : `${winner} venceu!`;
    return "";
  }

  private draw(side: PongSide): void {
    const g = this.canvas.getContext("2d")!;
    const rect = (x: number, y: number, w: number, h: number, c: string) => {
      g.fillStyle = c;
      g.fillRect(Math.round(x), Math.round(y), w, h);
    };
    g.imageSmoothingEnabled = false;
    rect(0, 0, W, H, PAL.grassDark);
    for (let y = 0; y < H; y += 16) for (let x = (y / 16) % 2 ? 16 : 0; x < W; x += 32) rect(x, y, 16, 16, "#479a45");

    // the table: legs, edge, top, lines
    const { length: L, width: D } = PONG;
    rect(OX + 6, OY + D + 6, L - 4, 14, "rgba(0,0,0,.25)");
    for (const x of [OX + 10, OX + L - 18]) rect(x, OY + D, 8, 18, PAL.darkGrey);
    rect(OX - 1, OY - 1, L + 2, D + 9, PAL.outline);
    rect(OX, OY + D, L, 7, PAL.navy);
    rect(OX, OY, L, D, "#1c5cb8");
    for (const [x, y, w, h] of [[0, 0, L, 2], [0, D - 2, L, 2], [0, 0, 2, D], [L - 2, 0, 2, D]] as const) rect(OX + x, OY + y, w, h, PAL.white);
    rect(OX, OY + D / 2, L, 1, "#8cb4e8");

    // players, behind their rackets
    for (const i of [0, 1] as const) {
      const f = this.hooks.portrait(i);
      if (!f) continue;
      const cx = i === 0 ? OX - 30 : OX + L + 30;
      const feet = OY + this.game.pads[i] + 16;
      rect(cx - 8, feet - 2, 16, 3, "rgba(0,0,0,.3)");
      const x = Math.round(cx - f.realWidth / 2) + f.x;
      const y = Math.round(feet - f.realHeight) + f.y;
      const src = f.source.image as CanvasImageSource;
      if (this.game.isRobot(i) && i === 1) {
        g.save();
        g.translate(x + f.cutWidth, y);
        g.scale(-1, 1);
        g.drawImage(src, f.cutX, f.cutY, f.cutWidth, f.cutHeight, 0, 0, f.cutWidth, f.cutHeight);
        g.restore();
      } else g.drawImage(src, f.cutX, f.cutY, f.cutWidth, f.cutHeight, x, y, f.cutWidth, f.cutHeight);
    }

    const ball = this.game.ball();
    const bx = ball ? OX + ball.x : 0;
    const by = ball ? OY + ball.y : 0;
    if (ball && ball.z >= 0) {
      g.globalAlpha = 0.35 * ball.alpha;
      rect(bx - 2, by - 1, 5, 3, "#000");
      g.globalAlpha = 1;
    }

    // the net
    const nx = OX + L / 2;
    rect(nx - 1, OY - 10, 3, D + 14, PAL.outline);
    for (let y = -9; y < D + 3; y += 3) rect(nx, OY + y, 1, 2, PAL.white);

    // rackets: as long as their reach
    for (const i of [0, 1] as const) {
      const x = i === 0 ? OX - RACKET_X - 5 : OX + L + RACKET_X - 1;
      const y = OY + this.game.pads[i];
      const r = PONG.reach;
      rect(x - 1, y - r + 1, 8, r * 2 - 2, i === side ? PAL.gold : PAL.outline);
      rect(x, y - r, 6, r * 2, i === side ? PAL.gold : PAL.outline);
      rect(x + 1, y - r + 2, 4, r * 2 - 4, RACKET[i]);
      rect(i === 0 ? x - 6 : x + 7, y - 2, 5, 4, PAL.wood);
    }

    if (ball) {
      const smash = this.game.state!.flight?.smash && this.game.state!.phase === "rally";
      this.trail.push({ x: bx, y: by - ball.z });
      if (this.trail.length > (smash ? 9 : 4)) this.trail.splice(0, this.trail.length - (smash ? 9 : 4));
      this.trail.forEach((p, k) => {
        g.globalAlpha = ((k + 1) / this.trail.length) * 0.4 * ball.alpha;
        rect(p.x - 1, p.y - 1, 3, 3, smash ? PAL.gold : PAL.white);
      });
      g.globalAlpha = ball.alpha;
      rect(bx - 3, by - ball.z - 2, 7, 5, PAL.outline);
      rect(bx - 2, by - ball.z - 3, 5, 7, PAL.outline);
      rect(bx - 2, by - ball.z - 2, 5, 5, PAL.white);
      g.globalAlpha = 1;
    } else this.trail = [];

    const text = this.message(side);
    if (text) {
      g.font = '8px "Press Start 2P", monospace';
      g.textAlign = "center";
      g.textBaseline = "top";
      g.fillStyle = PAL.outline;
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 2], [1, 1], [-1, 1]] as const) g.fillText(text, W / 2 + dx, 14 + dy);
      g.fillStyle = PAL.gold;
      g.fillText(text, W / 2, 14);
    }
  }
}
