import Phaser from "phaser";
import type { KeyLayout } from "../input/keys.ts";
import { SFX } from "../audio/sfx.ts";
import { DEFAULT_KEYS, keyLabel, options, setOptions } from "../settings/options.ts";
import { Menu, type MenuItem } from "../ui/Menu.ts";
import { MenuInput } from "../ui/MenuInput.ts";
import { COLORS, text } from "../ui/text.ts";
import { VIEW, fitGame } from "../view.ts";

const ACTIONS: { key: keyof KeyLayout; label: string }[] = [
  { key: "up", label: "CIMA" },
  { key: "down", label: "BAIXO" },
  { key: "left", label: "ESQUERDA" },
  { key: "right", label: "DIREITA" },
  { key: "bomb", label: "BOMBA" },
  { key: "action", label: "AÇÃO" },
];

/** Volume, screen shake and key bindings for the solo/online player. Saved in the browser. */
export class OptionsScene extends Phaser.Scene {
  private input2 = new MenuInput();
  private menu!: Menu;
  private waiting: keyof KeyLayout | null = null;
  private hint!: Phaser.GameObjects.Text;
  private onKey = (e: KeyboardEvent) => this.capture(e);

  constructor() {
    super("Options");
  }

  create(): void {
    const { width } = VIEW.standard;
    fitGame(this.game, VIEW.standard.width, VIEW.standard.height);
    this.cameras.main.setBackgroundColor(COLORS.bg);
    this.waiting = null;
    text(this, width / 2, 16, "OPÇÕES", { size: 16, color: COLORS.gold, align: "center", stroke: true });
    const clamp = (v: number) => Math.max(0, Math.min(10, v));
    const items: MenuItem[] = [
      { label: "MÚSICA", value: () => "|".repeat(options().music).padEnd(10, "."), change: (d) => setOptions({ music: clamp(options().music + d) }) },
      { label: "EFEITOS", value: () => "|".repeat(options().sfx).padEnd(10, "."), change: (d) => (setOptions({ sfx: clamp(options().sfx + d) }), SFX.pickup()) },
      { label: "TREMOR", value: () => (options().shake ? "SIM" : "NÃO"), change: () => setOptions({ shake: !options().shake }) },
      ...ACTIONS.map((a) => ({
        label: `TECLA ${a.label}`,
        value: () => (this.waiting === a.key ? "?" : options().keys[a.key].map(keyLabel).join("/")),
        select: () => this.startCapture(a.key),
      })),
      { label: "RESTAURAR TECLAS", select: () => setOptions({ keys: DEFAULT_KEYS }) },
      { label: "VOLTAR", select: () => this.scene.start("Title") },
    ];
    this.menu = new Menu(this, 40, 50, items, 18);
    this.hint = text(this, width / 2, 316, "ESQ/DIR: AJUSTAR · ENTER: MUDAR TECLA", { color: COLORS.dim, align: "center" });
    window.addEventListener("keydown", this.onKey, true);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => window.removeEventListener("keydown", this.onKey, true));
    this.input2.prime();
  }

  private startCapture(action: keyof KeyLayout): void {
    this.waiting = action;
    this.hint.setText("APERTE A NOVA TECLA (ESC: CANCELAR)");
    this.menu.render();
  }

  private capture(e: KeyboardEvent): void {
    if (!this.waiting) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.code !== "Escape") setOptions({ keys: { ...options().keys, [this.waiting]: [e.code] } });
    this.waiting = null;
    this.hint.setText("ESQ/DIR: AJUSTAR · ENTER: MUDAR TECLA");
    this.input2.prime();
    this.menu.render();
  }

  override update(): void {
    if (this.waiting) {
      this.input2.prime();
      return;
    }
    const a = this.input2.poll();
    if (a.has("back")) return void this.scene.start("Title");
    this.menu.handle(a);
  }
}
