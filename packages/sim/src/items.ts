import { BALANCE, type ItemKind } from "@vb/data";
import { tileOf } from "./grid.ts";
import { randomInt } from "./rng.ts";
import type { CurseKind, GameState, Player, SimEvent } from "./types.ts";

const CURSES: CurseKind[] = ["slow", "tiny", "nonstop"];

export function applyItem(s: GameState, p: Player, kind: ItemKind): void {
  switch (kind) {
    case "bombUp":
      p.bombs = Math.min(BALANCE.maxBombs, p.bombs + 1);
      break;
    case "fireUp":
      p.range = Math.min(BALANCE.maxRange, p.range + 1);
      break;
    case "speedUp":
      p.speedUps = Math.min(BALANCE.maxSpeedPickups, p.speedUps + 1);
      break;
    case "fullFire":
      p.range = BALANCE.maxRange;
      break;
    case "kick":
      p.kick = true;
      break;
    case "glove":
      p.glove = true;
      break;
    case "curse":
      p.curse = CURSES[randomInt(s, CURSES.length)]!;
      p.curseTicks = BALANCE.curseTicks;
      break;
  }
}

export function pickUpItems(s: GameState, events: SimEvent[]): void {
  for (const p of s.players) {
    if (!p.alive) continue;
    const tx = tileOf(p.x);
    const ty = tileOf(p.y);
    const item = s.items.find((i) => i.tx === tx && i.ty === ty);
    if (!item) continue;
    s.items = s.items.filter((i) => i !== item);
    applyItem(s, p, item.kind);
    events.push({ type: "itemPicked", item: item.id, player: p.id, kind: item.kind });
  }
}

export function tickCurse(p: Player): void {
  if (!p.curse) return;
  if (--p.curseTicks <= 0) {
    p.curse = null;
    p.curseTicks = 0;
  }
}
