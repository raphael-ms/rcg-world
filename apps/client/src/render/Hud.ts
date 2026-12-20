import Phaser from "phaser";
import { BALANCE, characterById } from "@vb/data";
import type { GameState } from "@vb/sim";
import { COLORS, hexColor, text } from "../ui/text.ts";
import { HUD_H, viewFor } from "./layout.ts";

interface Cell {
  frame: Phaser.GameObjects.Rectangle;
  avatar: Phaser.GameObjects.Image;
  pips: Phaser.GameObjects.Rectangle[];
}

/** Top strip: one avatar per player with round wins, and the round clock in the middle. */
export class Hud {
  private cells = new Map<number, Cell>();
  private clock: Phaser.GameObjects.Text;
  private clockBox: Phaser.GameObjects.Rectangle;

  constructor(scene: Phaser.Scene, state: GameState) {
    const view = viewFor(state.config.mode);
    scene.add.rectangle(0, 0, view.width, HUD_H, hexColor(COLORS.panelDark)).setOrigin(0).setDepth(2000);
    const cx = view.width / 2;
    this.clockBox = scene.add.rectangle(cx, 2, 44, 20, 0x000000).setOrigin(0.5, 0).setDepth(2001).setStrokeStyle(1, 0x4a4060);
    this.clock = text(scene, cx, 8, "3:00", { align: "center" }).setDepth(2002);

    const n = state.players.length;
    const perSide = Math.ceil(n / 2);
    const sideW = cx - 26;
    const cellW = Math.min(56, Math.floor(sideW / perSide));
    state.players.forEach((p, i) => {
      const left = i < perSide;
      const slot = left ? i : i - perSide;
      const x = left ? 4 + slot * cellW : cx + 26 + slot * cellW;
      const color = hexColor(characterById(p.character).color);
      const frame = scene.add.rectangle(x, 1, 22, 22, color).setOrigin(0).setDepth(2001).setStrokeStyle(1, 0x000000);
      const avatar = scene.add.image(x + 1 - 6, 2 - 4, "avatars", `${p.character}/normal`).setOrigin(0).setDepth(2002);
      avatar.setCrop(6, 4, 20, 20);
      const pips: Phaser.GameObjects.Rectangle[] = [];
      for (let w = 0; w < state.config.winsToTakeMatch; w++) {
        pips.push(scene.add.rectangle(x + 25 + w * 6, 8, 4, 4, 0x3a3450).setOrigin(0).setDepth(2002).setStrokeStyle(1, 0x000000));
      }
      this.cells.set(p.id, { frame, avatar, pips });
    });
  }

  sync(state: GameState): void {
    const secs = Math.max(0, Math.ceil(state.timeLeft / BALANCE.tickRate));
    this.clock.setText(`${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`);
    const sudden = state.timeLeft <= BALANCE.suddenDeathAtTicksLeft;
    this.clock.setColor(sudden && state.tick % 30 < 15 ? COLORS.red : COLORS.text);
    this.clockBox.setStrokeStyle(1, sudden ? 0xe5483e : 0x4a4060);
    for (const p of state.players) {
      const c = this.cells.get(p.id);
      if (!c) continue;
      c.avatar.setFrame(`${p.character}/${p.alive ? "normal" : "defeated"}`);
      c.avatar.setCrop(6, 4, 20, 20);
      c.frame.setAlpha(p.alive ? 1 : 0.4);
      const wins = state.wins[p.id] ?? 0;
      c.pips.forEach((pip, i) => pip.setFillStyle(i < wins ? 0xf2c230 : 0x3a3450));
    }
  }
}
