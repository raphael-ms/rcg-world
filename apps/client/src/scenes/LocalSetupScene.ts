import Phaser from "phaser";
import { ARENAS } from "@vb/data";
import { maxPlayers, type Mode } from "@vb/sim";
import { Menu } from "../ui/Menu.ts";
import { MenuInput } from "../ui/MenuInput.ts";
import { COLORS, text } from "../ui/text.ts";
import { VIEW, fitGame } from "../view.ts";

export type { Difficulty } from "@vb/ai";
import type { Difficulty } from "@vb/ai";
export const DIFFICULTIES: Difficulty[] = ["easy", "normal", "hard"];
export const DIFFICULTY_LABEL: Record<Difficulty, string> = { easy: "FÁCIL", normal: "NORMAL", hard: "DIFÍCIL" };

export interface LocalSetup {
  mode: Mode;
  arena: string; // arena id or "random"
  humans: number;
  bots: number;
  difficulty: Difficulty;
}

const setup: LocalSetup = { mode: "standard", arena: "castelo", humans: 1, bots: 3, difficulty: "normal" };

export function resolveArena(id: string): string {
  return id === "random" ? ARENAS[Math.floor(Math.random() * ARENAS.length)]!.id : id;
}

/** Offline match settings: mode, arena, local humans and bots. */
export class LocalSetupScene extends Phaser.Scene {
  private input2 = new MenuInput();
  private menu!: Menu;

  constructor() {
    super("LocalSetup");
  }

  create(): void {
    const { width } = VIEW.standard;
    fitGame(this.game, VIEW.standard.width, VIEW.standard.height);
    this.cameras.main.setBackgroundColor(COLORS.bg);
    text(this, width / 2, 24, "JOGO LOCAL", { size: 16, color: COLORS.gold, align: "center", stroke: true });

    const arenaIds = ["random", ...ARENAS.map((a) => a.id)];
    const cap = () => maxPlayers(setup.mode);
    const clamp = () => {
      setup.humans = Math.max(1, Math.min(4, setup.humans, cap()));
      setup.bots = Math.max(0, Math.min(setup.bots, cap() - setup.humans));
      if (setup.humans + setup.bots < 2) setup.bots = 1;
    };
    const cycle = <T>(list: T[], cur: T, d: number) => list[(list.indexOf(cur) + d + list.length) % list.length]!;

    this.menu = new Menu(this, 36, 70, [
      {
        label: "MODO",
        value: () => (setup.mode === "standard" ? "ATÉ 5" : "BATALHA 8"),
        change: () => {
          setup.mode = setup.mode === "standard" ? "battle8" : "standard";
          clamp();
        },
      },
      {
        label: "ARENA",
        value: () => (setup.arena === "random" ? "ALEATÓRIA" : ARENAS.find((a) => a.id === setup.arena)!.name.toUpperCase()),
        change: (d) => (setup.arena = cycle(arenaIds, setup.arena, d)),
      },
      { label: "JOGADORES", value: () => String(setup.humans), change: (d) => ((setup.humans += d), clamp()) },
      { label: "CPU", value: () => String(setup.bots), change: (d) => ((setup.bots += d), clamp()) },
      { label: "DIFICULDADE", value: () => DIFFICULTY_LABEL[setup.difficulty], change: (d) => (setup.difficulty = cycle(DIFFICULTIES, setup.difficulty, d)) },
      { label: "ESCOLHER PERSONAGENS", select: () => this.scene.start("CharacterSelect", { setup: { ...setup } }) },
      { label: "VOLTAR", select: () => this.scene.start("Title") },
    ], 20);
    clamp();
    this.menu.render();

    text(this, width / 2, 232, "P1: WASD + ESPAÇO + SHIFT ESQ.", { color: COLORS.dim, align: "center" });
    text(this, width / 2, 246, "P2: SETAS + ENTER + SHIFT DIR.", { color: COLORS.dim, align: "center" });
    text(this, width / 2, 260, "P3, P4: CONTROLE (A BOMBA, B AÇÃO)", { color: COLORS.dim, align: "center" });
    this.input2.prime();
  }

  override update(): void {
    const a = this.input2.poll();
    if (a.has("back")) return void this.scene.start("Title");
    this.menu.handle(a);
  }
}
