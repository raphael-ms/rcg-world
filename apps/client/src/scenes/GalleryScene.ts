import Phaser from "phaser";
import { ANIMATIONS, CHARACTERS, SPRITE } from "@vb/data";
import { FONT, fitGame } from "../view.ts";

const COL_W = 40;
const ROW_H = 40;
const LEFT = 52;
const TOP = 30;

/** Debug gallery: every character playing every animation. */
export class GalleryScene extends Phaser.Scene {
  constructor() {
    super("Gallery");
  }

  create(): void {
    const width = LEFT + CHARACTERS.length * COL_W + 8;
    const height = TOP + ANIMATIONS.length * ROW_H + 8 + 2 * (SPRITE.avatarSize + 6);
    fitGame(this.game, width, height);
    this.cameras.main.setBackgroundColor("#2b2440");

    const label = { fontFamily: FONT, fontSize: "8px", color: "#ffffff" };
    this.add.text(4, 4, "VISCONDE BATTLE - GALERIA", { ...label, color: "#f2c230" });

    ANIMATIONS.forEach((anim, row) => {
      const y = TOP + row * ROW_H;
      this.add.text(4, y + 14, anim.key.replace("walk_", "").slice(0, 6), { ...label, fontSize: "8px", color: "#c8c2d8" });
    });

    CHARACTERS.forEach((c, col) => {
      const x = LEFT + col * COL_W + COL_W / 2;
      this.add.rectangle(x, TOP - 6, COL_W - 6, 3, Phaser.Display.Color.HexStringToColor(c.color).color);
      ANIMATIONS.forEach((anim, row) => {
        const y = TOP + row * ROW_H + SPRITE.frameHeight + 2;
        this.add.rectangle(x, y - 1, SPRITE.frameWidth, 2, 0x000000, 0.3);
        const sprite = this.add.sprite(x, y, "characters", `${c.id}/${anim.key}/0`).setOrigin(0.5, 1);
        sprite.play(`${c.id}/${anim.key}`);
        if (!anim.loop) {
          // Replay one-shot animations so they can be inspected; defeat holds its last frame for a while.
          sprite.on(Phaser.Animations.Events.ANIMATION_COMPLETE, () =>
            this.time.delayedCall(anim.key === "defeat" ? 1200 : 400, () => sprite.play(`${c.id}/${anim.key}`)),
          );
        }
      });
    });

    // Avatars: normal row, then defeated row.
    const avatarTop = TOP + ANIMATIONS.length * ROW_H + 4;
    this.add.text(4, avatarTop + 12, "avatar", { ...label, color: "#c8c2d8" });
    CHARACTERS.forEach((c, col) => {
      const x = LEFT + col * COL_W + COL_W / 2;
      ["normal", "defeated"].forEach((state, i) => {
        const y = avatarTop + i * (SPRITE.avatarSize + 6);
        this.add.rectangle(x, y + SPRITE.avatarSize / 2, SPRITE.avatarSize + 2, SPRITE.avatarSize + 2, Phaser.Display.Color.HexStringToColor(c.color).color);
        this.add.image(x, y, "avatars", `${c.id}/${state}`).setOrigin(0.5, 0);
      });
    });
  }
}
