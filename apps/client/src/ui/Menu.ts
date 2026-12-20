import Phaser from "phaser";
import { SFX } from "../audio/sfx.ts";
import { COLORS, pixelSafe, text } from "./text.ts";
import type { MenuAction } from "./MenuInput.ts";

export interface MenuItem {
  label: string;
  /** Current value shown after the label; items with a value change with left/right. */
  value?: () => string;
  change?: (dir: -1 | 1) => void;
  select?: () => void;
  enabled?: () => boolean;
}

/** A vertical list of options driven by MenuInput actions. */
export class Menu {
  rows: Phaser.GameObjects.Text[] = [];
  cursor: Phaser.GameObjects.Text;
  index = 0;
  /** When false the menu is drawn without a highlighted row (focus is elsewhere). */
  active = true;

  constructor(
    private scene: Phaser.Scene,
    private x: number,
    private y: number,
    private items: MenuItem[],
    private spacing = 14,
  ) {
    items.forEach((_, i) => this.rows.push(text(scene, x, y + i * spacing, "")));
    this.cursor = text(scene, x - 12, y, ">", { color: COLORS.gold });
    this.render();
  }

  handle(actions: Set<MenuAction>): void {
    if (actions.size) SFX.menu();
    const n = this.items.length;
    const move = (d: number) => {
      for (let k = 0; k < n; k++) {
        this.index = (this.index + d + n) % n;
        if (this.items[this.index]!.enabled?.() ?? true) break;
      }
    };
    if (actions.has("up")) move(-1);
    if (actions.has("down")) move(1);
    const item = this.items[this.index]!;
    if (actions.has("left")) item.change?.(-1);
    if (actions.has("right")) item.change?.(1);
    if (actions.has("confirm")) {
      if (item.select) item.select();
      else item.change?.(1);
    }
    this.render();
  }

  destroy(): void {
    for (const r of this.rows) r.destroy();
    this.cursor.destroy();
  }

  render(): void {
    this.items.forEach((item, i) => {
      const enabled = item.enabled?.() ?? true;
      const value = item.value ? `  < ${item.value()} >` : "";
      this.rows[i]!.setText(pixelSafe(item.label + value)).setColor(!enabled ? "#555066" : i === this.index && this.active ? COLORS.gold : COLORS.text);
    });
    this.cursor.setY(this.y + this.index * this.spacing).setVisible(this.active);
    void this.x;
  }
}
