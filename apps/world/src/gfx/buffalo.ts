import type Phaser from "phaser";
import { Pix, registerSheet } from "./pix.ts";
import { FRAME } from "./avatarSprite.ts";
import type { PalKey } from "./palette.ts";

/**
 * The Búfalo Animal: what Arthur turns into after Tia Lila's juice. Same frame
 * size and layout as everyone else (24×32, rows down/up/left/right, 4-frame
 * walk), so Person can swap it in for his crew sprite. He keeps a pink
 * bandana, Arthur's colour, so the others know who it is.
 */

const FUR: PalKey = "darkChestnut";
const FUR_LIGHT: PalKey = "chestnut";
const HORN: PalKey = "cream";
const SCARF: PalKey = "neon";

type View = "down" | "up" | "right";

function buffalo(view: View, step: 0 | 1 | 2 | 3): Pix {
  const p = new Pix(FRAME.w, FRAME.h);
  const bob = step === 1 || step === 3 ? 1 : 0;
  if (view === "right") {
    // side: long body, hump, head low at the front
    const f = step === 1 ? 1 : step === 3 ? -1 : 0;
    p.rect(3 + f, 26, 3, 4, "darkWood").rect(15 - f, 26, 3, 4, "darkWood"); // far legs
    p.rect(5 - f, 26, 3, 4, FUR).rect(17 + f, 26, 3, 4, FUR); // near legs
    p.rect(5 - f, 30, 3, 1, "black").rect(17 + f, 30, 3, 1, "black");
    p.rect(2, 17 - bob, 18, 10, FUR).rect(4, 14 - bob, 9, 4, FUR); // body and hump
    p.rect(5, 15 - bob, 6, 2, FUR_LIGHT).rect(3, 18 - bob, 4, 6, FUR_LIGHT);
    p.rect(0, 18 - bob, 2, 3, FUR).px(0, 21 - bob, "black"); // tail
    p.rect(16, 15 - bob, 7, 9, FUR).rect(18, 22 - bob, 5, 3, FUR_LIGHT); // head and muzzle
    p.rect(21, 23 - bob, 1, 1, "black");
    p.rect(19, 17 - bob, 2, 2, "white").px(20, 18 - bob, "black"); // eye
    p.rect(14, 13 - bob, 4, 2, HORN).rect(13, 11 - bob, 2, 3, HORN).px(13, 10 - bob, "white"); // horn
    p.rect(15, 24 - bob, 4, 2, SCARF).px(14, 26 - bob, SCARF);
    return p.outline();
  }
  // front or back: a wide body behind a big head with curved horns
  const lUp = step === 1 ? 1 : 0;
  const rUp = step === 3 ? 1 : 0;
  p.rect(5, 26, 4, 4 - lUp, FUR).rect(15, 26, 4, 4 - rUp, FUR);
  p.rect(5, 30 - lUp, 4, 1, "black").rect(15, 30 - rUp, 4, 1, "black");
  p.rect(3, 16 - bob, 18, 11, FUR).rect(5, 13 - bob, 14, 4, FUR);
  if (view === "up") {
    p.rect(8, 10 - bob, 8, 7, FUR_LIGHT).rect(11, 25 - bob, 2, 4, FUR).px(11, 29 - bob, "black");
    p.rect(2, 8 - bob, 6, 2, HORN).rect(16, 8 - bob, 6, 2, HORN).rect(1, 5 - bob, 2, 3, HORN).rect(21, 5 - bob, 2, 3, HORN);
    return p.outline();
  }
  // face
  p.rect(6, 9 - bob, 12, 12, FUR).rect(7, 8 - bob, 10, 3, FUR_LIGHT);
  p.rect(8, 18 - bob, 8, 5, FUR_LIGHT).rect(9, 20 - bob, 1, 1, "black").rect(14, 20 - bob, 1, 1, "black");
  p.rect(8, 13 - bob, 2, 2, "white").rect(14, 13 - bob, 2, 2, "white").px(9, 14 - bob, "black").px(14, 14 - bob, "black");
  p.rect(7, 12 - bob, 3, 1, "black").rect(14, 12 - bob, 3, 1, "black"); // fierce brows
  // horns curving out and up
  p.rect(2, 10 - bob, 5, 2, HORN).rect(17, 10 - bob, 5, 2, HORN);
  p.rect(1, 6 - bob, 2, 5, HORN).rect(21, 6 - bob, 2, 5, HORN).px(1, 5 - bob, "white").px(22, 5 - bob, "white");
  // nose ring and Arthur's bandana
  p.px(11, 23 - bob, "gold").px(12, 23 - bob, "gold");
  p.rect(6, 24 - bob, 12, 2, SCARF).rect(10, 26 - bob, 4, 2, SCARF);
  return p.outline();
}

const ROWS = ["walk_down", "walk_up", "walk_left", "walk_right"] as const;
export const BUFFALO = "buffalo";

/** Make (once) the buffalo's sheet and walk animations; returns its key. */
export function ensureBuffalo(scene: Phaser.Scene): string {
  if (scene.textures.exists(BUFFALO)) return BUFFALO;
  const steps = [0, 1, 2, 3] as const;
  const frames = [
    ...steps.map((s) => buffalo("down", s)),
    ...steps.map((s) => buffalo("up", s)),
    ...steps.map((s) => buffalo("right", s).flipped()),
    ...steps.map((s) => buffalo("right", s)),
  ];
  registerSheet(scene, BUFFALO, frames, 4);
  ROWS.forEach((row, r) => {
    scene.anims.create({ key: `${BUFFALO}/${row}`, frames: [0, 1, 2, 3].map((f) => ({ key: BUFFALO, frame: r * 4 + f })), frameRate: 10, repeat: -1 });
  });
  return BUFFALO;
}
