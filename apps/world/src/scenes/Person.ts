import Phaser from "phaser";
import { characterById } from "@vb/data";
import { DIRS, WORLD, type Dir, type Look, type PlayerInfo } from "@vb/world-shared";
import { ensureAvatar } from "../gfx/avatarSprite.ts";
import { ensureBuffalo } from "../gfx/buffalo.ts";
import { FONT } from "../config.ts";

interface Sample {
  t: number;
  x: number;
  y: number;
  dir: Dir;
  moving: boolean;
}

/** Text is rendered at the screen's resolution, so it stays sharp at any zoom. */
export const textRes = () => Math.max(2, Math.min(6, Math.ceil(window.devicePixelRatio * 3)));

/**
 * Someone in the world: a sprite (crew from the atlas, or a generated extra),
 * a name tag, and a speech bubble. Remote people are drawn a little in the past,
 * between the two snapshots around that moment, so they move smoothly.
 */
export class Person {
  readonly sprite: Phaser.GameObjects.Sprite;
  private tag: Phaser.GameObjects.Text;
  private bubble: Phaser.GameObjects.Container | null = null;
  private bubbleUntil = 0;
  /** "…" while this person is writing a chat line. */
  private dots: Phaser.GameObjects.Text | null = null;
  private prefix = "";
  private texture = "";
  private isCrew = false;
  private buffer: Sample[] = [];
  x: number;
  y: number;
  dir: Dir;
  moving = false;
  /** Raises the name tag when it would overlap a neighbour's. */
  lift = 0;
  /** A little hop while Tia Lila's juice keeps this person happy. */
  private hop = 0;

  constructor(
    private scene: Phaser.Scene,
    public info: PlayerInfo,
    readonly isMe: boolean,
  ) {
    this.x = info.x;
    this.y = info.y;
    this.dir = info.dir;
    this.sprite = scene.add.sprite(info.x, info.y, "characters").setOrigin(0.5, 1);
    this.tag = scene.add
      .text(info.x, info.y, "", { fontFamily: FONT, fontSize: "6px", color: "#fcfcfc", stroke: "#1c1018", strokeThickness: 2, align: "center", resolution: textRes() })
      .setOrigin(0.5, 1);
    this.apply(info);
  }

  /** New name, look or status from the server. */
  apply(info: PlayerInfo): void {
    const buffalo = (e: PlayerInfo["effect"]) => e === "buffalo";
    const lookChanged = JSON.stringify(info.look) !== JSON.stringify(this.info.look) || buffalo(info.effect) !== buffalo(this.info.effect) || !this.prefix;
    this.info = info;
    if (lookChanged) this.setLook(info.look);
    const color = info.look.kind === "crew" ? characterById(info.look.id).color : "#fcfcfc";
    this.tag.setColor(color);
    const status = info.playing ? "· jogando ·" : info.effect === "buffalo" ? "· búfalo animal ·" : info.effect === "happy" ? "· feliz ·" : "";
    this.tag.setText(status ? `${info.name}\n${status}` : info.name);
    if (info.effect !== "happy") this.hop = 0;
    this.draw();
  }

  private setLook(look: Look): void {
    if (this.info.effect === "buffalo") {
      this.isCrew = false;
      this.texture = ensureBuffalo(this.scene);
      this.prefix = this.texture;
    } else if (look.kind === "crew") {
      this.isCrew = true;
      this.prefix = look.id;
      this.texture = "characters";
    } else {
      this.isCrew = false;
      this.texture = ensureAvatar(this.scene, look);
      this.prefix = this.texture;
    }
    this.sprite.anims.stop();
    this.idle();
  }

  private idle(): void {
    if (this.isCrew) this.sprite.setTexture("characters", `${this.prefix}/walk_${this.dir}/0`);
    else this.sprite.setTexture(this.texture, DIRS.indexOf(this.dir) * 4);
  }

  /** My standing picture facing `dir`, for drawing outside the scene. */
  portrait(dir: Dir): Phaser.Textures.Frame {
    const t = this.scene.textures;
    return this.isCrew ? t.getFrame("characters", `${this.prefix}/walk_${dir}/0`) : t.getFrame(this.texture, DIRS.indexOf(dir) * 4);
  }

  /** A snapshot row arrived for this (remote) person. */
  push(x: number, y: number, dir: Dir, moving: boolean): void {
    this.buffer.push({ t: performance.now(), x, y, dir, moving });
    if (this.buffer.length > 30) this.buffer.shift();
  }

  /** Jump straight to a position (arriving in an area, or a server correction). */
  teleport(x: number, y: number, dir?: Dir): void {
    this.buffer = [];
    this.x = x;
    this.y = y;
    if (dir) this.dir = dir;
    this.moving = false;
    this.draw();
  }

  /** Move the local player (the scene does collision). */
  setPose(x: number, y: number, dir: Dir, moving: boolean): void {
    this.x = x;
    this.y = y;
    this.dir = dir;
    this.moving = moving;
    this.draw();
  }

  update(now: number): void {
    if (!this.isMe && this.buffer.length) {
      const rt = now - WORLD.interpDelayMs;
      const b = this.buffer;
      while (b.length > 2 && b[1]!.t <= rt) b.shift();
      const a = b[0]!;
      const n = b[1];
      if (n && rt > a.t) {
        const k = Math.min(1, (rt - a.t) / Math.max(1, n.t - a.t));
        this.x = a.x + (n.x - a.x) * k;
        this.y = a.y + (n.y - a.y) * k;
        this.dir = n.dir;
        this.moving = n.moving || (k < 1 && (a.x !== n.x || a.y !== n.y));
      } else if (!n) {
        this.x = a.x;
        this.y = a.y;
        this.dir = a.dir;
        this.moving = a.moving && now - a.t < 400;
      }
      this.draw();
    }
    if (this.bubble && now > this.bubbleUntil) {
      this.bubble.destroy();
      this.bubble = null;
      this.draw();
    }
    if (this.dots) this.dots.setText(".".repeat(1 + (Math.floor(now / 320) % 3)).padEnd(3, " "));
    if (this.info.effect === "happy") {
      const hop = this.moving ? 0 : Math.round(Math.abs(Math.sin(now / 170)) * 3);
      if (hop !== this.hop) {
        this.hop = hop;
        this.draw();
      }
    }
  }

  private draw(): void {
    const x = Math.round(this.x);
    const y = Math.round(this.y);
    this.sprite.setPosition(x, y + 2 - this.hop).setDepth(y);
    if (this.moving) {
      const key = `${this.prefix}/walk_${this.dir}`;
      if (this.sprite.anims.currentAnim?.key !== key || !this.sprite.anims.isPlaying) this.sprite.play(key, true);
    } else if (this.sprite.anims.isPlaying || this.sprite.anims.currentAnim) {
      this.sprite.anims.stop();
      this.idle();
    } else {
      this.idle();
    }
    this.tag.setPosition(x, y - 30 - this.lift).setDepth(100_000 + y);
    this.bubble?.setPosition(x, y - 30 - this.lift - this.tag.height - 2).setDepth(200_000 + y);
    this.dots?.setPosition(x, y - 30 - this.lift - this.tag.height - 2).setDepth(200_000 + y).setVisible(!this.bubble && this.sprite.visible);
  }

  /** Show or hide the "…" bubble. */
  setTyping(on: boolean): void {
    if (on === !!this.dots) return;
    if (!on) {
      this.dots?.destroy();
      this.dots = null;
      return;
    }
    this.dots = this.scene.add
      .text(0, 0, ".  ", { fontFamily: FONT, fontSize: "6px", color: "#1c1018", backgroundColor: "#fcfcfc", padding: { x: 4, y: 3 }, resolution: textRes() })
      .setOrigin(0.5, 1);
    this.draw();
  }

  say(text: string): void {
    this.bubble?.destroy();
    const label = this.scene.add
      .text(0, 0, text, { fontFamily: FONT, fontSize: "6px", color: "#1c1018", align: "left", lineSpacing: 2, wordWrap: { width: 110 }, resolution: textRes() })
      .setOrigin(0.5, 1);
    const w = Math.ceil(label.width) + 8;
    const h = Math.ceil(label.height) + 6;
    const g = this.scene.add.graphics();
    g.fillStyle(0x1c1018).fillRoundedRect(-w / 2 - 1, -h - 4, w + 2, h + 2, 3);
    g.fillStyle(0xfcfcfc).fillRoundedRect(-w / 2, -h - 3, w, h, 3);
    g.fillStyle(0x1c1018).fillTriangle(-3, -2, 3, -2, 0, 2);
    g.fillStyle(0xfcfcfc).fillTriangle(-2, -3, 2, -3, 0, 1);
    label.setPosition(0, -6);
    this.bubble = this.scene.add.container(0, 0, [g, label]);
    this.bubbleUntil = performance.now() + WORLD.bubbleMs + text.length * 40;
    this.draw();
  }

  /** Pop an emoji over my head that floats up and fades. */
  emote(emoji: string): void {
    const t = this.scene.add
      .text(0, 0, emoji, { fontFamily: "system-ui, 'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji', sans-serif", fontSize: "14px", resolution: textRes() })
      .setOrigin(0.5, 1);
    const place = (rise: number) =>
      t.setPosition(Math.round(this.x), Math.round(this.y) - 32 - this.lift - this.tag.height - rise).setDepth(300_000 + this.y);
    place(0);
    const s = { rise: 0 };
    this.scene.tweens.add({
      targets: s,
      rise: 14,
      duration: 1600,
      ease: "Quad.easeOut",
      onUpdate: () => {
        place(s.rise);
        t.setAlpha(s.rise < 9 ? 1 : 1 - (s.rise - 9) / 5).setVisible(this.sprite.visible);
      },
      onComplete: () => t.destroy(),
    });
    this.scene.tweens.add({ targets: t, scale: { from: 0.4, to: 1 }, duration: 180, ease: "Back.easeOut" });
  }

  /** The name tag's box, for spotting overlaps. */
  tagBox(): { x: number; y: number; w: number; h: number } {
    return { x: this.x, y: this.y, w: this.tag.width, h: this.tag.height };
  }

  setLift(lift: number): void {
    if (lift === this.lift) return;
    this.lift = lift;
    this.draw();
  }

  setVisible(v: boolean): void {
    this.sprite.setVisible(v);
    this.tag.setVisible(v);
    this.bubble?.setVisible(v);
    this.dots?.setVisible(v && !this.bubble);
  }

  destroy(): void {
    this.sprite.destroy();
    this.tag.destroy();
    this.bubble?.destroy();
    this.dots?.destroy();
  }
}
