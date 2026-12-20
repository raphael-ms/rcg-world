import { Bot, type Difficulty } from "@vb/ai";
import type { CommandSource } from "./LocalMatch.ts";

/** A CPU player. The bot is created on first use, once its player id is known. */
export function botSource(difficulty: Difficulty): CommandSource {
  let bot: Bot | null = null;
  return (state, playerId) => {
    bot ??= new Bot(playerId, difficulty, (Math.random() * 2 ** 31) | 0);
    return bot.command(state);
  };
}
