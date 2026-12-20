/** Dev helper: play many bot-only rounds per difficulty and print stats. Usage: tsx scripts/bot-stats.ts */

import { createGame, step } from "../packages/sim/src/index.ts";
import { Bot } from "../packages/ai/src/index.ts";
{
  for (const d of ["easy", "normal", "hard"] as const) {
    let rounds = 0, bombs = 0, deaths = 0, draws = 0, timeouts = 0, len = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const s = createGame({}, ["calebe","rodrigo","beto","marcus","almerindo"].map((c, i) => ({ id: i + 1, character: c as never })), seed);
      s.config.winsToTakeMatch = 99;
      const bots = s.players.map((p) => new Bot(p.id, d, seed * 5 + p.id));
      let start = 0;
      for (let t = 0; t < 60 * 400; t++) {
        const ev = step(s, Object.fromEntries(bots.map((b) => [b.playerId, b.command(s)]))).events;
        for (const e of ev) {
          if (e.type === "bombPlaced") bombs++;
          if (e.type === "playerDied") deaths++;
          if (e.type === "go") start = s.tick;
          if (e.type === "roundOver") { rounds++; len += s.tick - start; if (e.winner < 0) draws++; if (s.timeLeft <= 0) timeouts++; }
        }
      }
    }
    console.log(d, { rounds, avgRoundSec: Math.round(len / rounds / 60), bombs, deaths, draws, timeouts });
  }
}
