import Phaser from "phaser";

/** Loads the crew atlas; everything else is drawn in code. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super("Boot");
  }

  preload(): void {
    this.load.setPath("assets/gen");
    this.load.atlas("characters", "characters.png", "characters.json");
    this.load.animation("character-anims", "characters.anims.json");
  }

  create(): void {
    this.game.events.emit("booted");
  }
}
