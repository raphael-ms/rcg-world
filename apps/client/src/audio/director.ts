import Phaser from "phaser";
import type { GameState, SimEvent } from "@vb/sim";
import { onOptions, options } from "../settings/options.ts";
import { MusicPlayer } from "./music.ts";
import { playEvents } from "./sfx.ts";
import { setVolumes, unlockAudio } from "./synth.ts";

const MENU_SCENES = new Set(["Title", "LocalSetup", "CharacterSelect", "Online", "Lobby", "Options", "Results"]);

/** Connects the game to audio: music per scene and arena, sounds for simulation events, screen shake. */
export function installAudio(game: Phaser.Game): void {
  unlockAudio();
  const music = new MusicPlayer();
  const apply = () => setVolumes(options().music, options().sfx);
  apply();
  onOptions(apply);
  // setVolumes needs the context, which exists only after the first sound; re-apply on unlock.
  window.addEventListener("keydown", apply, { once: true });

  game.events.on("match-start", (state: GameState) => music.playTrack(state.config.arena));
  game.events.on("sim-events", (events: SimEvent[]) => {
    playEvents(events);
    if (options().shake && events.some((e) => e.type === "exploded")) {
      const scene = game.scene.getScenes(true).find((s) => s.scene.key === "Match" || s.scene.key === "OnlineMatch");
      scene?.cameras.main.shake(140, 0.006);
    }
  });
  game.events.on(Phaser.Core.Events.STEP, () => {
    const active = game.scene.getScenes(true).map((s) => s.scene.key);
    if (active.some((k) => MENU_SCENES.has(k))) music.playTrack("title");
  });
}
