import Phaser from "phaser";
import { BALANCE } from "@vb/data";
import type { ServerMsg } from "@vb/protocol";
import type { GameState } from "@vb/sim";
import { connection } from "../net/Connection.ts";
import { Interpolator } from "../net/Interpolator.ts";
import { Predictor } from "../net/Predictor.ts";
import { ArenaView } from "../render/ArenaView.ts";
import { Hud } from "../render/Hud.ts";
import { viewFor } from "../render/layout.ts";
import { COLORS, text } from "../ui/text.ts";
import { fitGame } from "../view.ts";
import { Banner, bannerForEvents, commandSourceFor } from "./MatchScene.ts";

type StartMsg = Extract<ServerMsg, { t: "start" }>;

const TICK_MS = 1000 / BALANCE.tickRate;

/** A match played against the server: our movement is predicted, others are interpolated. */
export class OnlineMatchScene extends Phaser.Scene {
  private start!: StartMsg;
  private view: ArenaView | null = null;
  private hud: Hud | null = null;
  private banner!: Banner;
  private predictor!: Predictor;
  private interp = new Interpolator();
  private source = commandSourceFor({ character: "calebe", control: "solo" });
  private acc = 0;
  private off: (() => void) | null = null;
  private netText!: Phaser.GameObjects.Text;
  private ended = false;
  private lastPing = 0;

  constructor() {
    super("OnlineMatch");
  }

  create(data: { start: StartMsg }): void {
    this.start = data.start;
    this.view = null;
    this.hud = null;
    this.ended = false;
    this.acc = 0;
    this.interp.clear();
    this.predictor = new Predictor(this.start.you);
    const { width, height } = viewFor(this.start.config.mode);
    fitGame(this.game, width, height);
    this.cameras.main.setBackgroundColor(COLORS.bg);
    this.banner = new Banner(this, this.start.config.mode);
    this.netText = text(this, width - 2, height - 9, "", { color: COLORS.dim, align: "right" }).setDepth(5000).setScale(0.75);

    const conn = connection();
    this.off = conn.on((msg) => this.onMessage(msg));
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.off?.());
  }

  private onMessage(msg: ServerMsg): void {
    if (msg.t === "snap") {
      const first = !this.view;
      this.interp.push(msg.state);
      this.predictor.reconcile(msg.state, msg.ack);
      if (first) {
        this.view = new ArenaView(this, msg.state);
        this.hud = new Hud(this, msg.state);
        this.game.events.emit("match-start", msg.state);
      }
      this.view!.onEvents(msg.state, msg.events);
      bannerForEvents(this.banner, msg.state, msg.events, (id) => msg.state.players.find((p) => p.id === id)!.character.toUpperCase());
      this.game.events.emit("sim-events", msg.events);
      if (msg.state.phase === "matchOver" && !this.ended) this.finish(msg.state);
    } else if (msg.t === "lobby") {
      this.scene.start("Lobby", { lobby: msg });
    } else if (msg.t === "start") {
      this.scene.restart({ start: msg });
    } else if (msg.t === "error" && connection().status === "closed") {
      this.scene.start("Online", { error: msg.message.toUpperCase() });
    }
  }

  private finish(state: GameState): void {
    this.ended = true;
    this.time.delayedCall(1500, () =>
      this.scene.start("Results", {
        players: state.players.map((p) => ({ id: p.id, character: p.character, wins: state.wins[p.id] ?? 0 })),
        winner: state.matchWinner,
        online: true,
      }),
    );
  }

  override update(_time: number, delta: number): void {
    const conn = connection();
    const latest = this.interp.latest;
    if (latest) {
      this.acc += Math.min(delta, 200);
      while (this.acc >= TICK_MS) {
        this.acc -= TICK_MS;
        const cmd = this.source(latest, this.start.you);
        const seq = this.predictor.input(cmd);
        conn.send({ t: "input", seq, cmd });
      }
      const now = performance.now();
      const me = this.predictor.player;
      const predicting = !!me && latest.phase === "playing";
      const mine = latest.players.find((p) => p.id === this.start.you);
      const saved = mine ? { facing: mine.facing, moving: mine.moving } : null;
      if (predicting && mine) {
        // Animate from the predicted state so walking starts the moment a key is pressed.
        mine.facing = me!.facing;
        mine.moving = me!.moving;
      }
      this.view!.sync(latest, (p) => {
        if (p.id === this.start.you) return predicting ? { x: me!.x, y: me!.y } : null;
        return this.interp.position(p.id, now);
      });
      if (mine && saved) Object.assign(mine, saved);
      this.hud!.sync(latest);
    }
    if (performance.now() - this.lastPing > 2000) {
      this.lastPing = performance.now();
      conn.ping();
    }
    const status = conn.status === "reconnecting" ? "RECONECTANDO..." : `${Math.round(conn.rtt)} MS`;
    this.netText.setText(status).setColor(conn.status === "reconnecting" ? COLORS.red : COLORS.dim);
  }
}
