import Phaser from "phaser";
import { ARENAS, TILE } from "@vb/data";
import { FONT } from "../view.ts";

export class BootScene extends Phaser.Scene {
  constructor() {
    super("Boot");
  }

  preload(): void {
    const { width, height } = this.scale;
    const bar = this.add.rectangle(width / 2 - 80, height / 2, 0, 6, 0xf2c230).setOrigin(0, 0.5);
    this.add.rectangle(width / 2, height / 2, 162, 8).setStrokeStyle(1, 0xffffff);
    this.load.on("progress", (p: number) => (bar.width = 160 * p));

    this.load.setPath("assets/gen");
    this.load.atlas("characters", "characters.png", "characters.json");
    this.load.atlas("avatars", "avatars.png", "avatars.json");
    this.load.animation("character-anims", "characters.anims.json");
    this.load.spritesheet("fx", "fx.png", { frameWidth: TILE, frameHeight: TILE });
    for (const a of ARENAS) this.load.spritesheet(`tiles-${a.id}`, `tiles-${a.id}.png`, { frameWidth: TILE, frameHeight: TILE });
  }

  create(): void {
    this.add.text(0, 0, "", { fontFamily: FONT }); // warm the font
    const params = new URLSearchParams(location.search);
    const resume = params.has("room") || sessionStorage.getItem("vb-session");
    const next = params.get("scene") ?? (resume ? "Online" : "Title");
    this.scene.start(next);
  }
}
