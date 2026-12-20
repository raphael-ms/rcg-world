import Phaser from "phaser";
import { Menu } from "../ui/Menu.ts";
import { MenuInput } from "../ui/MenuInput.ts";
import { COLORS, text } from "../ui/text.ts";
import { VIEW, fitGame } from "../view.ts";

export class TitleScene extends Phaser.Scene {
  private input2 = new MenuInput();
  private menu!: Menu;

  constructor() {
    super("Title");
  }

  create(): void {
    const { width, height } = VIEW.standard;
    fitGame(this.game, width, height);
    this.cameras.main.setBackgroundColor(COLORS.bg);

    // Parade of the cast along the bottom.
    const ids = ["calebe", "rodrigo", "beto", "marcus", "almerindo", "raphael", "arthur", "guilherme", "hadam"];
    ids.forEach((id, i) => {
      const s = this.add.sprite(-30 - i * 34, height - 34, "characters", `${id}/walk_right/0`).setOrigin(0.5, 1);
      s.play(`${id}/walk_right`);
      this.tweens.add({ targets: s, x: width + 330 - i * 34, duration: 14000, repeat: -1 });
    });
    this.add.rectangle(0, height - 34, width, 34, 0x2b2440).setOrigin(0).setDepth(-1);

    text(this, width / 2, 40, "VISCONDE", { size: 32, color: COLORS.gold, align: "center", stroke: true });
    text(this, width / 2, 76, "BATTLE", { size: 32, color: COLORS.red, align: "center", stroke: true });
    text(this, width / 2, 116, "VISCONDE DE ARAÚJO · MACAÉ", { size: 8, color: COLORS.dim, align: "center" });

    this.menu = new Menu(this, 130, 150, [
      { label: "JOGO ONLINE", select: () => this.scene.start("Online") },
      { label: "JOGO LOCAL", select: () => this.scene.start("LocalSetup") },
      { label: "OPÇÕES", select: () => this.scene.start("Options") },
      { label: "GALERIA", select: () => this.scene.start("Gallery") },
    ], 16);
    text(this, width / 2, height - 52, "SETAS/WASD · ESPAÇO/ENTER", { size: 8, color: COLORS.dim, align: "center" });
    this.input2.prime();
  }

  override update(): void {
    this.menu.handle(this.input2.poll());
  }
}
