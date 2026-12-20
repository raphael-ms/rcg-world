import Phaser from "phaser";
import { BALANCE, type CharacterId } from "@vb/data";
import type { GameState, MatchConfig, Mode, SimEvent } from "@vb/sim";
import { KeyState, P1_KEYS, P2_KEYS, gamepadCommand, soloKeys, keyboardCommand, mergeCommands, type KeyLayout } from "../input/keys.ts";
import { LocalMatch, type CommandSource } from "../match/LocalMatch.ts";
import { botSource } from "../match/bots.ts";
import { ArenaView } from "../render/ArenaView.ts";
import { Hud } from "../render/Hud.ts";
import { HUD_H, viewFor } from "../render/layout.ts";
import { sharedKeys } from "../ui/MenuInput.ts";
import { COLORS, pixelSafe, text } from "../ui/text.ts";
import { fitGame } from "../view.ts";
import type { Difficulty, LocalSetup } from "./LocalSetupScene.ts";

export type Control = "solo" | "p1" | "p2" | "pad0" | "pad1" | "pad2" | "pad3" | "bot";

export interface LocalSlot {
  character: CharacterId;
  control: Control;
  difficulty?: Difficulty;
}

export interface MatchSceneData {
  config: Partial<MatchConfig> & { mode: Mode };
  slots: LocalSlot[];
  seed?: number;
  setup?: LocalSetup;
}

export function commandSourceFor(slot: LocalSlot): CommandSource {
  if (slot.control === "bot") return botSource(slot.difficulty ?? "normal");
  const k: KeyState = sharedKeys();
  const layouts: Partial<Record<Control, () => KeyLayout>> = { solo: soloKeys, p1: () => P1_KEYS, p2: () => P2_KEYS };
  const layout = layouts[slot.control];
  const pad = slot.control.startsWith("pad") ? Number(slot.control.slice(3)) : slot.control === "solo" ? 0 : -1;
  return () => {
    const fromKeys = layout ? keyboardCommand(k, layout()) : { dx: 0 as const, dy: 0 as const, bomb: false, action: false };
    return mergeCommands(fromKeys, pad >= 0 ? gamepadCommand(pad) : null);
  };
}

/** Big centred messages: countdown, GO!, sudden death, round results. */
export class Banner {
  private t: Phaser.GameObjects.Text;
  constructor(private scene: Phaser.Scene, mode: Mode) {
    const v = viewFor(mode);
    this.t = text(scene, v.width / 2, HUD_H + (v.height - HUD_H) / 2 - 12, "", { size: 24, align: "center", stroke: true }).setDepth(3000);
  }
  show(msg: string, color: string = COLORS.text, ms = 900, size = 24): void {
    this.scene.tweens.killTweensOf(this.t);
    this.t.setText(pixelSafe(msg)).setColor(color).setFontSize(size).setAlpha(1).setScale(1.4);
    this.scene.tweens.add({ targets: this.t, scale: 1, duration: 150, ease: "Back.easeOut" });
    if (ms > 0) this.scene.tweens.add({ targets: this.t, alpha: 0, delay: ms, duration: 250 });
  }
}

export function bannerForEvents(banner: Banner, state: GameState, events: SimEvent[], nameOf: (id: number) => string): void {
  for (const e of events) {
    if (e.type === "countdown") banner.show(String(e.seconds), COLORS.gold, 700);
    else if (e.type === "go") banner.show("VAI!", COLORS.red, 600);
    else if (e.type === "roundStart") banner.show(`ROUND ${e.round}`, COLORS.text, 800, 16);
    else if (e.type === "suddenDeath") banner.show("MORTE SÚBITA!", COLORS.red, 1500, 16);
    else if (e.type === "roundOver") banner.show(e.winner > 0 ? `${nameOf(e.winner)} VENCEU!` : "EMPATE!", COLORS.gold, (BALANCE.roundOverTicks / 60) * 1000 - 300, 16);
  }
  void state;
}

/** An offline match: local players and bots sharing the computer. */
export class MatchScene extends Phaser.Scene {
  private match!: LocalMatch;
  private view!: ArenaView;
  private hud!: Hud;
  private banner!: Banner;
  private data2!: MatchSceneData;
  private paused = false;
  private pauseText!: Phaser.GameObjects.Text;
  private escHeld = true;
  private ended = false;

  constructor() {
    super("Match");
  }

  create(data: Partial<MatchSceneData>): void {
    // Dev shortcut: ?scene=Match&arena=quadra&mode=battle8&bots=4
    const params = new URLSearchParams(location.search);
    const devMode = params.get("mode") === "battle8" ? ("battle8" as const) : ("standard" as const);
    const config = data.config ?? { mode: devMode, arena: params.get("arena") ?? "castelo" };
    const cast = ["calebe", "rodrigo", "beto", "marcus", "almerindo", "raphael", "arthur", "guilherme"] as const;
    const devBots = Math.min(Number(params.get("bots") ?? 1), devMode === "battle8" ? 7 : 4);
    const slots: LocalSlot[] = data.slots ?? [
      { character: "calebe", control: "solo" },
      ...Array.from({ length: devBots }, (_, i) => ({ character: cast[i + 1]!, control: "bot" as const })),
    ];
    this.data2 = { config, slots, setup: data.setup, seed: data.seed };
    this.paused = false;
    this.ended = false;
    const { width, height } = viewFor(config.mode);
    fitGame(this.game, width, height);
    this.cameras.main.setBackgroundColor(COLORS.bg);

    const sources = new Map<number, CommandSource>();
    const players = slots.map((s, i) => {
      sources.set(i + 1, commandSourceFor(s));
      return { id: i + 1, character: s.character };
    });
    this.match = new LocalMatch(config, players, sources, data.seed);
    this.view = new ArenaView(this, this.match.state);
    this.hud = new Hud(this, this.match.state);
    this.banner = new Banner(this, config.mode);
    this.pauseText = text(this, width / 2, height / 2, "PAUSA\n\nESC: CONTINUAR\nQ: SAIR", { size: 8, align: "center", stroke: true }).setDepth(4000).setVisible(false);
    this.game.events.emit("match-start", this.match.state);
  }

  override update(_time: number, delta: number): void {
    const keys = sharedKeys();
    const esc = keys.down("Escape");
    if (esc && !this.escHeld) {
      this.paused = !this.paused;
      this.pauseText.setVisible(this.paused);
    }
    this.escHeld = esc;
    if (this.paused) {
      if (keys.down("KeyQ")) this.scene.start("Title");
      return;
    }
    const state = this.match.state;
    const events = this.match.update(delta);
    this.view.onEvents(state, events);
    this.view.sync(state);
    this.hud.sync(state);
    bannerForEvents(this.banner, state, events, (id) => state.players.find((p) => p.id === id)!.character.toUpperCase());
    this.game.events.emit("sim-events", events);
    if (state.phase === "matchOver" && !this.ended) {
      this.ended = true;
      this.time.delayedCall(1200, () =>
        this.scene.start("Results", {
          players: state.players.map((p) => ({ id: p.id, character: p.character, wins: state.wins[p.id] ?? 0 })),
          winner: state.matchWinner,
          again: { scene: "Match", data: { ...this.data2, seed: undefined } },
        }),
      );
    }
  }
}
