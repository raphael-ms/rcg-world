import Phaser from "phaser";
import type { CharacterId } from "@vb/data";
import type { MatchConfig, Mode } from "@vb/sim";
import { KeyState, P1_KEYS, P2_KEYS, SOLO_KEYS, gamepadCommand, keyboardCommand, mergeCommands, type KeyLayout } from "../input/keys.ts";
import { LocalMatch, type CommandSource } from "../match/LocalMatch.ts";
import { ArenaView } from "../render/ArenaView.ts";
import { viewFor } from "../render/layout.ts";
import { fitGame } from "../view.ts";

export type Control = "solo" | "p1" | "p2" | "pad0" | "pad1" | "pad2" | "pad3";

export interface LocalSlot {
  character: CharacterId;
  control: Control;
}

export interface MatchSceneData {
  config: Partial<MatchConfig> & { mode: Mode };
  slots: LocalSlot[];
  seed?: number;
}

let keys: KeyState | null = null;

export function commandSourceFor(control: Control): CommandSource {
  keys ??= new KeyState();
  const k = keys;
  const layouts: Partial<Record<Control, KeyLayout>> = { solo: SOLO_KEYS, p1: P1_KEYS, p2: P2_KEYS };
  const layout = layouts[control];
  const pad = control.startsWith("pad") ? Number(control.slice(3)) : control === "solo" ? 0 : -1;
  return () => {
    const fromKeys = layout ? keyboardCommand(k, layout) : { dx: 0 as const, dy: 0 as const, bomb: false, action: false };
    return mergeCommands(fromKeys, pad >= 0 ? gamepadCommand(pad) : null);
  };
}

/** An offline match: local players sharing the computer. */
export class MatchScene extends Phaser.Scene {
  private match!: LocalMatch;
  private view!: ArenaView;

  constructor() {
    super("Match");
  }

  create(data: Partial<MatchSceneData>): void {
    const config = data.config ?? { mode: "standard" as const, arena: "castelo" };
    const slots = data.slots ?? [{ character: "calebe" as const, control: "solo" as const }];
    const { width, height } = viewFor(config.mode);
    fitGame(this.game, width, height);
    this.cameras.main.setBackgroundColor("#14101f");

    const sources = new Map<number, CommandSource>();
    const players = slots.map((s, i) => {
      sources.set(i + 1, commandSourceFor(s.control));
      return { id: i + 1, character: s.character };
    });
    this.match = new LocalMatch(config, players, sources, data.seed);
    this.view = new ArenaView(this, this.match.state);
  }

  override update(_time: number, delta: number): void {
    const events = this.match.update(delta);
    this.view.onEvents(this.match.state, events);
    this.view.sync(this.match.state);
  }
}
