import type Phaser from "phaser";
import type { CustomParts } from "@vb/world-shared";
import { Pix, registerSheet } from "./pix.ts";
import type { PalKey } from "./palette.ts";

/**
 * Extras: people from Orla's avatar builder, with every option she offers, but
 * drawn in the crew's chibi proportions (big head, short body, dark outline) so
 * they stand next to the Visconde crew naturally. Frames are 24×32 like the
 * crew, in the same rows (down, up, left, right) and the same 4-frame walk
 * (stand, step A, stand, step B), with the feet on the bottom rows.
 */
export const FRAME = { w: 24, h: 32 } as const;

type View = "down" | "up" | "right";

function person(look: CustomParts, view: View, step: 0 | 1 | 2 | 3): Pix {
  const p = new Pix(FRAME.w, FRAME.h);
  const shirt = look.shirt as PalKey;
  const hair = look.hair as PalKey;
  const skin = look.skin as PalKey;
  const pants = look.pants as PalKey;
  const shade: PalKey = skin === "skin" ? "skinMid" : skin === "skinMid" ? "skinDark" : "darkWood";
  const style = look.style;
  const side = view === "right";
  const lUp = step === 1 ? 1 : 0;
  const rUp = step === 3 ? 1 : 0;
  const swing = step === 1 ? 1 : step === 3 ? -1 : 0;

  // legs and shoes (feet on rows 29-30, outline on 31)
  if (side) {
    const f = step === 1 ? 2 : step === 3 ? -2 : 0;
    p.rect(9 - f, 25, 4, 4, pants).rect(11 + f, 25, 4, 4, pants);
    p.rect(9 - f, 29, 5, 2, "black").rect(11 + f, 29, 5, 2, "black");
  } else {
    p.rect(7, 25, 4, 4 - lUp, pants).rect(13, 25, 4, 4 - rUp, pants);
    p.rect(6, 29 - lUp, 5, 2, "black").rect(13, 29 - rUp, 5, 2, "black");
  }

  // torso and arms
  if (side) {
    p.rect(8, 17, 9, 8, shirt);
    p.rect(11 + swing, 18, 3, 5, shirt).rect(11 + swing, 23, 3, 1, skin);
  } else {
    p.rect(6, 17, 12, 8, shirt);
    p.rect(4, 18 + swing, 2, 5, shirt).rect(4, 23 + swing, 2, 1, skin);
    p.rect(18, 18 - swing, 2, 5, shirt).rect(18, 23 - swing, 2, 1, skin);
    if (view === "down") p.rect(10, 17, 4, 1, shade); // collar shadow
  }

  // long hair falls behind the shoulders
  if (style === "long") {
    if (view === "up") p.rect(4, 8, 16, 13, hair);
    else if (side) p.rect(4, 7, 6, 13, hair);
    else p.rect(2, 7, 3, 13, hair).rect(19, 7, 3, 13, hair);
  }

  // head
  if (side) {
    p.rect(5, 3, 15, 14, skin);
    p.rect(15, 10, 2, 2, "black").px(15, 10, "white");
    p.px(18, 14, "darkRed").px(17, 14, "darkRed").rect(16, 13, 2, 1, "pink");
    p.rect(9, 10, 2, 3, shade); // ear
  } else {
    p.rect(4, 3, 16, 14, skin);
    if (view === "down") {
      p.rect(8, 10, 2, 2, "black").rect(14, 10, 2, 2, "black").px(8, 10, "white").px(14, 10, "white");
      p.rect(11, 14, 2, 1, "darkRed");
      p.rect(5, 13, 2, 1, "pink").rect(17, 13, 2, 1, "pink");
    }
  }

  // hair
  if (style === "bald") {
    if (view === "up") p.rect(4, 9, 16, 3, hair);
    else if (side) p.rect(5, 9, 4, 3, hair);
    else p.rect(4, 9, 1, 3, hair).rect(19, 9, 1, 3, hair);
  } else if (style === "curly") {
    p.rect(2, 1, 20, 8, hair);
    for (let x = 2; x < 22; x += 3) p.rect(x, 0, 2, 1, hair);
    if (view === "up") p.rect(2, 9, 20, 7, hair);
    else if (side) p.rect(3, 9, 7, 6, hair);
    else p.rect(2, 9, 3, 5, hair).rect(19, 9, 3, 5, hair);
    [[5, 2], [9, 4], [14, 2], [18, 4], [7, 6], [16, 6], [3, 8], [20, 8]].forEach(([x, y]) => p.px(x!, y!, "darkWood"));
  } else {
    // short / long / bun / hat: a cap of hair with locks at the sides
    if (view === "up") p.rect(4, 2, 16, 15, hair);
    else if (side) p.rect(5, 2, 15, 5, hair).rect(5, 7, 5, 6, hair).px(19, 7, hair);
    else p.rect(4, 2, 16, 5, hair).rect(4, 7, 2, 4, hair).rect(18, 7, 2, 4, hair).rect(9, 7, 3, 1, hair);
  }
  if (style === "bun") p.rect(side ? 6 : 9, 0, 6, 3, hair).px(side ? 8 : 11, 0, "darkWood");
  if (style === "hat") {
    // Orla's Santa hat
    p.rect(4, 0, 16, 5, "red").rect(3, 5, 18, 2, "white");
    if (view !== "up") p.rect(side ? 2 : 19, 0, 3, 3, "white");
  }

  // glasses and headphones
  if (look.eyes === "glasses") {
    if (view === "down") p.rect(7, 9, 4, 4, "lightGrey").rect(13, 9, 4, 4, "lightGrey").rect(11, 10, 2, 1, "lightGrey").rect(8, 10, 2, 2, "black").rect(14, 10, 2, 2, "black").px(8, 10, "white").px(14, 10, "white");
    if (side) p.rect(14, 9, 4, 4, "lightGrey").rect(15, 10, 2, 2, "black").rect(10, 10, 4, 1, "lightGrey");
  }
  if (look.eyes === "sunglasses") {
    if (view === "down") p.rect(6, 9, 12, 3, "black").rect(7, 9, 2, 1, "grey").rect(13, 9, 2, 1, "grey");
    if (side) p.rect(14, 9, 5, 3, "black").rect(10, 10, 4, 1, "black");
  }
  if (look.extra === "headphones") {
    p.rect(5, 1, 14, 1, "darkGrey");
    if (side) p.rect(8, 8, 3, 5, "red");
    else p.rect(2, 8, 2, 5, "red").rect(20, 8, 2, 5, "red");
  }

  return p.outline();
}

/** 16 frames: rows down, up, left, right; 4 walk frames each. */
export function avatarFrames(look: CustomParts): Pix[] {
  const frames: Pix[] = [];
  const steps = [0, 1, 2, 3] as const;
  for (const s of steps) frames.push(person(look, "down", s));
  for (const s of steps) frames.push(person(look, "up", s));
  for (const s of steps) frames.push(person(look, "right", s).flipped());
  for (const s of steps) frames.push(person(look, "right", s));
  return frames;
}

/** Orla's 24×24 portrait for a look (orla/src/gfx/sprites2.ts portraitFrame). */
export function avatarFace(look: CustomParts): Pix {
  const p = new Pix(24, 24);
  const shirt = look.shirt as PalKey;
  const hair = look.hair as PalKey;
  const skin = look.skin as PalKey;
  const style = look.style;
  p.rect(0, 0, 24, 24, "navy");
  if (style === "curly") {
    p.rect(3, 1, 18, 9, hair);
    for (let x = 3; x < 21; x += 3) p.rect(x, 0, 2, 1, hair);
    p.rect(2, 3, 2, 8, hair).rect(20, 3, 2, 8, hair);
  }
  p.rect(3, 19, 18, 5, shirt);
  p.rect(9, 16, 6, 4, skin);
  p.rect(5, 4, 14, 14, skin);
  p.rect(8, 9, 2, 2, "black").rect(14, 9, 2, 2, "black");
  p.px(8, 9, "white").px(14, 9, "white");
  p.rect(9, 14, 6, 1, "darkRed").px(8, 13, "darkRed").px(15, 13, "darkRed");
  p.rect(6, 12, 2, 1, "pink").rect(16, 12, 2, 1, "pink");
  if (style !== "bald") {
    p.rect(5, 2, 14, 4, hair).rect(4, 4, 2, 6, hair).rect(18, 4, 2, 6, hair);
    if (style === "long") p.rect(3, 5, 3, 15, hair).rect(18, 5, 3, 15, hair);
  } else {
    p.rect(4, 8, 2, 5, hair).rect(18, 8, 2, 5, hair);
  }
  if (style === "hat") p.rect(5, 0, 14, 4, "red").rect(4, 4, 16, 2, "white").rect(20, 1, 2, 2, "white");
  if (style === "curly") {
    p.rect(5, 2, 14, 4, hair);
    [[6, 2], [10, 3], [14, 2], [17, 4], [4, 6], [19, 7]].forEach(([x, y]) => p.px(x!, y!, "darkWood"));
  }
  if (style === "bun") p.rect(9, 0, 6, 3, hair);
  if (look.eyes === "glasses") {
    p.rect(6, 8, 5, 4, "black").rect(13, 8, 5, 4, "black").rect(11, 9, 2, 1, "black");
    p.rect(7, 9, 3, 2, "sky").rect(14, 9, 3, 2, "sky");
    p.rect(8, 9, 2, 2, "black").rect(14, 9, 2, 2, "black").px(8, 9, "white").px(14, 9, "white");
  }
  if (look.eyes === "sunglasses") p.rect(6, 8, 12, 4, "black").rect(7, 9, 2, 1, "grey").rect(14, 9, 2, 1, "grey");
  if (look.extra === "headphones") p.rect(5, 1, 14, 2, "darkGrey").rect(2, 8, 3, 6, "red").rect(19, 8, 3, 6, "red");
  return p;
}

/** A stable texture key per look, so identical extras share one texture. */
export function lookKey(look: CustomParts): string {
  return `extra-${look.skin}-${look.style}-${look.hair}-${look.shirt}-${look.pants}-${look.eyes}-${look.extra}`;
}

const ROWS = ["walk_down", "walk_up", "walk_left", "walk_right"] as const;

/** Make (once) the sheet and walk animations for a look; returns its key. */
export function ensureAvatar(scene: Phaser.Scene, look: CustomParts): string {
  const key = lookKey(look);
  if (scene.textures.exists(key)) return key;
  registerSheet(scene, key, avatarFrames(look), 4);
  ROWS.forEach((row, r) => {
    scene.anims.create({
      key: `${key}/${row}`,
      frames: [0, 1, 2, 3].map((f) => ({ key, frame: r * 4 + f })),
      frameRate: 8,
      repeat: -1,
    });
  });
  return key;
}
