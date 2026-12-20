import type { SimEvent } from "@vb/sim";
import { play } from "./synth.ts";

export const SFX = {
  place: () => play({ wave: "square", freq: 220, to: 110, dur: 0.08, vol: 0.25 }),
  fuse: () => play({ wave: "noise", freq: 6000, to: 3000, dur: 0.25, vol: 0.06, delay: 0.05 }),
  explosion: () => {
    play({ wave: "noise", freq: 2400, to: 80, dur: 0.6, vol: 0.5, cutoff: 2400 });
    play({ wave: "triangle", freq: 120, to: 40, dur: 0.35, vol: 0.4 });
  },
  pickup: () => {
    play({ wave: "square", freq: 660, dur: 0.06, vol: 0.2 });
    play({ wave: "square", freq: 990, dur: 0.1, vol: 0.2, delay: 0.06 });
  },
  curse: () => play({ wave: "sawtooth", freq: 300, to: 90, dur: 0.4, vol: 0.2, vib: 30 }),
  death: () => {
    play({ wave: "square", freq: 880, to: 110, dur: 0.5, vol: 0.25 });
    play({ wave: "noise", freq: 800, to: 100, dur: 0.3, vol: 0.15, delay: 0.1 });
  },
  count: () => play({ wave: "square", freq: 440, dur: 0.12, vol: 0.25 }),
  go: () => play({ wave: "square", freq: 880, dur: 0.3, vol: 0.25 }),
  alarm: () => {
    for (let i = 0; i < 4; i++) play({ wave: "square", freq: i % 2 ? 660 : 880, dur: 0.14, vol: 0.2, delay: i * 0.15 });
  },
  thud: () => play({ wave: "triangle", freq: 90, to: 50, dur: 0.12, vol: 0.3 }),
  warp: () => play({ wave: "sine", freq: 300, to: 1200, dur: 0.25, vol: 0.25, vib: 40 }),
  kick: () => play({ wave: "square", freq: 160, to: 320, dur: 0.06, vol: 0.2 }),
  win: () => [523, 659, 784, 1047].forEach((f, i) => play({ wave: "square", freq: f, dur: 0.18, vol: 0.22, delay: i * 0.12 })),
  draw: () => [392, 349, 330].forEach((f, i) => play({ wave: "triangle", freq: f, dur: 0.25, vol: 0.25, delay: i * 0.18 })),
  menu: () => play({ wave: "square", freq: 600, dur: 0.04, vol: 0.12 }),
  gimmick: () => play({ wave: "triangle", freq: 500, to: 700, dur: 0.15, vol: 0.18 }),
};

/** Play the sounds for a batch of simulation events (at most one of each kind per batch). */
export function playEvents(events: SimEvent[]): void {
  const seen = new Set<string>();
  const once = (key: string, fn: () => void) => {
    if (seen.has(key)) return;
    seen.add(key);
    fn();
  };
  for (const e of events) {
    switch (e.type) {
      case "bombPlaced":
        once("place", () => (SFX.place(), SFX.fuse()));
        break;
      case "exploded":
        once("explosion", SFX.explosion);
        break;
      case "itemPicked":
        once("pickup", e.kind === "curse" ? SFX.curse : SFX.pickup);
        break;
      case "playerDied":
        once("death", SFX.death);
        break;
      case "countdown":
        once("count", SFX.count);
        break;
      case "go":
        once("go", SFX.go);
        break;
      case "suddenDeath":
        once("alarm", SFX.alarm);
        break;
      case "blockDropped":
        once("thud", SFX.thud);
        break;
      case "warped":
        once("warp", SFX.warp);
        break;
      case "bombKicked":
      case "bombThrown":
        once("kick", SFX.kick);
        break;
      case "roundOver":
        once("round", e.winner > 0 ? SFX.win : SFX.draw);
        break;
      case "gimmick":
        once("gimmick", SFX.gimmick);
        break;
      default:
        break;
    }
  }
}
