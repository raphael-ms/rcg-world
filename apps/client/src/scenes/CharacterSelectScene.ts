import Phaser from "phaser";
import { CHARACTERS, type CharacterId } from "@vb/data";
import { KeyState, P1_KEYS, P2_KEYS, gamepadCommand, keyboardCommand, type KeyLayout } from "../input/keys.ts";
import { sharedKeys } from "../ui/MenuInput.ts";
import { COLORS, hexColor, text } from "../ui/text.ts";
import { VIEW, fitGame } from "../view.ts";
import type { Control, LocalSlot } from "./MatchScene.ts";
import { resolveArena, type LocalSetup } from "./LocalSetupScene.ts";

const COLS = 5;
const CELL = 40;

interface Picker {
  control: Control;
  cursor: number;
  ready: boolean;
  prev: { dx: number; dy: number; bomb: boolean; action: boolean };
  box: Phaser.GameObjects.Rectangle;
  label: Phaser.GameObjects.Text;
}

/** Each local player moves a cursor over the avatar grid and readies up. First come, first served. */
export class CharacterSelectScene extends Phaser.Scene {
  private pickers: Picker[] = [];
  private setup!: LocalSetup;
  private keys!: KeyState;
  private status!: Phaser.GameObjects.Text;
  private names: Phaser.GameObjects.Text[] = [];
  private shadeRects: Phaser.GameObjects.Rectangle[] = [];

  constructor() {
    super("CharacterSelect");
  }

  create(data: { setup: LocalSetup }): void {
    this.setup = data.setup;
    this.keys = sharedKeys();
    this.pickers = [];
    this.shadeRects = [];
    const { width } = VIEW.standard;
    fitGame(this.game, VIEW.standard.width, VIEW.standard.height);
    this.cameras.main.setBackgroundColor(COLORS.bg);
    text(this, width / 2, 14, "ESCOLHA SEU PERSONAGEM", { size: 8, color: COLORS.gold, align: "center" });

    const gridX = (width - COLS * CELL) / 2;
    CHARACTERS.forEach((c, i) => {
      const x = gridX + (i % COLS) * CELL + CELL / 2;
      const y = 40 + Math.floor(i / COLS) * CELL + CELL / 2;
      this.add.rectangle(x, y, 34, 34, hexColor(c.color)).setStrokeStyle(1, 0x000000);
      this.add.image(x, y, "avatars", `${c.id}/normal`);
      this.shadeRects.push(this.add.rectangle(x, y, 34, 34, 0x000000, 0).setDepth(5));
    });

    const controls: Control[] = this.setup.humans === 1 ? ["solo"] : ["p1", "p2", "pad0", "pad1"].slice(0, this.setup.humans) as Control[];
    const tagColors = [0xe5483e, 0x3b6cf0, 0x4ccb5a, 0xf2c230];
    controls.forEach((control, i) => {
      const box = this.add.rectangle(0, 0, 38, 38).setStrokeStyle(2, tagColors[i]!).setDepth(10);
      const label = text(this, 0, 0, `P${i + 1}`, { size: 8, color: "#ffffff", stroke: true }).setDepth(11);
      this.pickers.push({ control, cursor: i, ready: false, prev: { dx: 0, dy: 0, bomb: true, action: true }, box, label });
    });
    this.names = this.pickers.map((_, i) => text(this, width / 2, 136 + i * 26, "", { align: "center" }));
    this.status = text(this, width / 2, 250, "", { align: "center", color: COLORS.dim });
    text(this, width / 2, 300, "BOMBA: CONFIRMAR · AÇÃO: CANCELAR", { align: "center", color: COLORS.dim });
    text(this, width / 2, 314, "ESC: VOLTAR", { align: "center", color: COLORS.dim });
    this.layout();
  }

  private commandFor(control: Control) {
    const layouts: Partial<Record<Control, KeyLayout>> = { solo: P1_KEYS, p1: P1_KEYS, p2: P2_KEYS };
    const layout = layouts[control];
    if (layout) {
      const c = keyboardCommand(this.keys, layout);
      if (control === "solo") {
        const arrows = keyboardCommand(this.keys, P2_KEYS);
        const pad = gamepadCommand(0);
        return {
          dx: c.dx || arrows.dx || pad?.dx || 0,
          dy: c.dy || arrows.dy || pad?.dy || 0,
          bomb: c.bomb || arrows.bomb || !!pad?.bomb,
          action: c.action || this.keys.down("ShiftRight") || !!pad?.action,
        };
      }
      return c;
    }
    return gamepadCommand(Number(control.slice(3))) ?? { dx: 0, dy: 0, bomb: false, action: false };
  }

  private taken(index: number, except: Picker): boolean {
    return this.pickers.some((p) => p !== except && p.ready && p.cursor === index);
  }

  override update(): void {
    if (this.keys.down("Escape")) return void this.scene.start("LocalSetup");
    for (const p of this.pickers) {
      const c = this.commandFor(p.control);
      const press = (k: "dx" | "dy", v: number) => c[k] === v && p.prev[k] !== v;
      if (!p.ready) {
        let col = p.cursor % COLS;
        let row = Math.floor(p.cursor / COLS);
        if (press("dx", 1)) col++;
        if (press("dx", -1)) col--;
        if (press("dy", 1)) row++;
        if (press("dy", -1)) row--;
        row = (row + 2) % 2;
        const rowLen = row === 0 ? COLS : CHARACTERS.length - COLS;
        col = (col + rowLen) % rowLen;
        p.cursor = row * COLS + col;
        if (c.bomb && !p.prev.bomb && !this.taken(p.cursor, p)) p.ready = true;
      } else if (c.action && !p.prev.action) p.ready = false;
      p.prev = { ...c };
    }
    this.layout();
    if (this.pickers.every((p) => p.ready)) this.startMatch();
  }

  private layout(): void {
    const gridX = (VIEW.standard.width - COLS * CELL) / 2;
    const stack = new Map<number, number>();
    for (const p of this.pickers) {
      const n = stack.get(p.cursor) ?? 0;
      stack.set(p.cursor, n + 1);
      const x = gridX + (p.cursor % COLS) * CELL + CELL / 2;
      const y = 40 + Math.floor(p.cursor / COLS) * CELL + CELL / 2;
      p.box.setPosition(x, y).setSize(38 + n * 4, 38 + n * 4).setFillStyle(0xffffff, p.ready ? 0.25 : 0);
      p.label.setPosition(x - 18 + n * 10, y - 26);
    }
    this.shadeRects.forEach((r, i) => r.setFillStyle(0x000000, this.pickers.some((p) => p.ready && p.cursor === i) ? 0.45 : 0));
    this.pickers.forEach((p, i) => {
      const c = CHARACTERS[p.cursor]!;
      this.names[i]!.setText(`P${i + 1} ${c.name.toUpperCase()}\n"${c.nickname}"`).setColor(p.ready ? c.color : COLORS.text);
    });
    const waiting = this.pickers.filter((p) => !p.ready).map((p) => `P${this.pickers.indexOf(p) + 1}`);
    this.status.setText(waiting.length ? `AGUARDANDO ${waiting.join(" ")}` : "PRONTO!");
  }

  private startMatch(): void {
    const chosen = new Set<CharacterId>(this.pickers.map((p) => CHARACTERS[p.cursor]!.id));
    const slots: LocalSlot[] = this.pickers.map((p) => ({ character: CHARACTERS[p.cursor]!.id, control: p.control }));
    const free = CHARACTERS.filter((c) => !chosen.has(c.id));
    for (let i = 0; i < this.setup.bots; i++) {
      const c = free.splice(Math.floor(Math.random() * free.length), 1)[0]!;
      slots.push({ character: c.id, control: "bot", difficulty: this.setup.difficulty });
    }
    this.scene.start("Match", {
      config: { mode: this.setup.mode, arena: resolveArena(this.setup.arena) },
      slots,
      setup: this.setup,
    });
  }
}
