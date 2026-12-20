import { TILE } from "@vb/data";
import type { Mode } from "@vb/sim";
import { VIEW } from "../view.ts";

export const HUD_H = 24;

export function viewFor(mode: Mode) {
  return mode === "battle8" ? VIEW.battle8 : VIEW.standard;
}

/** Where the arena's top-left corner sits on screen. */
export function arenaOrigin(mode: Mode, gridWidth: number) {
  const view = viewFor(mode);
  return { x: Math.floor((view.width - gridWidth * TILE) / 2), y: HUD_H };
}
