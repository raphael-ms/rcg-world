import type Phaser from "phaser";
import { PONG, PONG_TABLE, pongStand } from "@vb/world-shared";
import { FONT } from "../config.ts";
import { registerSheet } from "../gfx/pix.ts";
import { robot } from "../gfx/worldArt.ts";
import { textRes } from "../scenes/Person.ts";
import type { PongGame } from "./PongGame.ts";

const T = PONG_TABLE;
/** Table units to world px, on the sprite's tabletop. */
const wx = (x: number) => T.x + 2 + (x / PONG.length) * (T.w - 4);
const wy = (y: number) => T.y - 6 + (y / PONG.width) * (T.h - 8);

/** The live match on the plaza's own table: rackets, ball, score, and the robot when it plays. */
export class PongTableView {
  readonly objects: Phaser.GameObjects.GameObject[];
  private rackets: Phaser.GameObjects.Rectangle[];
  private shadow: Phaser.GameObjects.Rectangle;
  private ball: Phaser.GameObjects.Rectangle;
  private label: Phaser.GameObjects.Text;
  private robot: Phaser.GameObjects.Image;

  constructor(scene: Phaser.Scene, private game: PongGame, private nameOf: (seat: string) => string) {
    if (!scene.textures.exists("robot")) registerSheet(scene, "robot", [robot()]);
    const depth = T.y + T.h - 0.5;
    this.rackets = [0xd82800, 0x141c50].map((c) => scene.add.rectangle(0, 0, 3, 11, c).setStrokeStyle(1, 0x1c1018).setDepth(depth));
    this.shadow = scene.add.rectangle(0, 0, 3, 2, 0x000000, 0.35).setDepth(depth + 0.1);
    this.ball = scene.add.rectangle(0, 0, 3, 3, 0xfcfcfc).setDepth(depth + 0.2);
    this.robot = scene.add.image(0, 0, "robot").setOrigin(0.5, 1);
    this.label = scene.add
      .text(T.x + T.w / 2, T.y - 28, "", { fontFamily: FONT, fontSize: "6px", color: "#f2c230", stroke: "#1c1018", strokeThickness: 3, align: "center", resolution: textRes() })
      .setOrigin(0.5, 1)
      .setDepth(90_000);
    this.objects = [...this.rackets, this.shadow, this.ball, this.robot, this.label];
    this.update();
  }

  update(): void {
    const s = this.game.state;
    const live = !!s && s.phase !== "idle";
    this.rackets.forEach((r, i) => r.setVisible(live).setPosition(i === 0 ? T.x - 1 : T.x + T.w + 1, wy(this.game.pads[i as 0 | 1]) - 3));

    const b = live ? this.game.ball() : null;
    this.ball.setVisible(!!b);
    this.shadow.setVisible(!!b && b.z >= 0);
    if (b) {
      this.ball.setPosition(wx(b.x), wy(b.y) - b.z * 0.35).setAlpha(b.alpha);
      this.shadow.setPosition(wx(b.x), wy(b.y) + 1);
    }

    const side = this.game.isRobot(0) ? 0 : this.game.isRobot(1) ? 1 : null;
    this.robot.setVisible(live && side !== null);
    if (side !== null) {
      const p = pongStand(side, this.game.pads[side] / PONG.width);
      this.robot.setPosition(p.x, Math.round(p.y) + 2).setDepth(p.y).setFlipX(side === 1);
    }

    const text = live ? `${this.nameOf(s.seats[0]!)} ${s.score[0]} x ${s.score[1]} ${this.nameOf(s.seats[1]!)}` : "Ping-pong";
    if (this.label.text !== text) this.label.setText(text);
  }
}
