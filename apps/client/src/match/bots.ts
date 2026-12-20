import { IDLE } from "@vb/sim";
import type { CommandSource } from "./LocalMatch.ts";
import type { Difficulty } from "../scenes/LocalSetupScene.ts";

/** Placeholder until the CPU bots arrive: stands still. */
export function botSource(difficulty: Difficulty): CommandSource {
  void difficulty;
  return () => IDLE;
}
