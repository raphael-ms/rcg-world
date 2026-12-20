import type Phaser from "phaser";
import type { CustomParts } from "@vb/world-shared";
import { Pix, registerSheet } from "./pix.ts";
import type { PalKey } from "./palette.ts";

/**
 * Extras: people from Orla's avatar builder, drawn in her style (16 px wide body,
 * dark outline) but walking in 4 directions. Frames are 24×32 like the crew, in
 * the same rows (down, up, left, right) and the same 4-frame walk cycle
 * (stand, step A, stand, step B), with the feet on the bottom rows.
 */
export const FRAME = { w: 24, h: 32 } as const;
const OX = 4; // body is 16 px wide, centred
const OY = 5;

type View = "down" | "up" | "right";

function person(look: CustomParts, view: View, step: 0 | 1 | 2 | 3): Pix {
  const p = new Pix(FRAME.w, FRAME.h);
  const body = new Pix(16, 27);
  const shirt = look.shirt as PalKey;
  const hair = look.hair as PalKey;
  const skin = look.skin as PalKey;
  const pants = look.pants as PalKey;
  const stepping = step === 1 || step === 3;
  const bob = stepping ? 1 : 0;
  const y0 = 1 + bob;

  // legs and shoes
  if (view === "right") {
    const fwd = step === 1 ? 2 : step === 3 ? -2 : 0;
    body.rect(6 - fwd / 2, 18, 3, 6, pants).rect(7 + fwd / 2, 18, 3, 6, pants);
    body.rect(6 - fwd / 2, 24, 4, 1, "black").rect(7 + fwd / 2, 24, 4, 1, "black");
  } else {
    const lUp = step === 1 ? 1 : 0;
    const rUp = step === 3 ? 1 : 0;
    body.rect(4, 18, 3, 6 - lUp, pants).rect(9, 18, 3, 6 - rUp, pants);
    body.rect(3, 24 - lUp, 4, 1, "black").rect(9, 24 - rUp, 4, 1, "black");
  }

  // torso and arms
  if (view === "right") {
    body.rect(4, y0 + 9, 8, 9 - bob, shirt);
    const swing = step === 1 ? 1 : step === 3 ? -1 : 0;
    body.rect(7 + swing, y0 + 10, 2, 6, shirt).rect(7 + swing, y0 + 16, 2, 1, skin);
  } else {
    body.rect(3, y0 + 9, 10, 9 - bob, shirt);
    const l = step === 1 ? -1 : step === 3 ? 1 : 0;
    body.rect(2, y0 + 10 + l, 1, 6, shirt).px(2, y0 + 16 + l, skin);
    body.rect(13, y0 + 10 - l, 1, 6, shirt).px(13, y0 + 16 - l, skin);
  }

  // head
  body.rect(4, y0 + 1, 8, 7, skin);
  if (view === "down") {
    body.px(6, y0 + 4, "black").px(9, y0 + 4, "black");
    body.rect(7, y0 + 6, 2, 1, "darkRed");
    body.px(4, y0 + 5, "pink").px(11, y0 + 5, "pink");
  } else if (view === "right") {
    body.px(10, y0 + 4, "black").px(11, y0 + 6, "darkRed").px(10, y0 + 5, "pink");
    body.px(6, y0 + 4, skin === "skin" ? "skinMid" : "skinDark"); // ear
  }

  // hair
  const style = look.style;
  if (style !== "bald") {
    if (view === "up") body.rect(4, y0, 8, 7, hair);
    else if (view === "right") body.rect(4, y0, 8, 2, hair).rect(4, y0 + 2, 2, 4, hair).px(11, y0 + 2, hair);
    else body.rect(4, y0, 8, 2, hair).px(4, y0 + 2, hair).px(11, y0 + 2, hair);
    if (style === "long") {
      if (view === "up") body.rect(3, y0 + 1, 10, 10, hair);
      else if (view === "right") body.rect(3, y0 + 1, 3, 9, hair);
      else body.rect(3, y0 + 1, 1, 9, hair).rect(12, y0 + 1, 1, 9, hair);
    }
  } else {
    if (view === "up") body.rect(4, y0 + 2, 8, 2, hair);
    else if (view === "right") body.rect(4, y0 + 2, 2, 2, hair);
    else body.px(4, y0 + 2, hair).px(11, y0 + 2, hair).px(4, y0 + 3, hair).px(11, y0 + 3, hair);
  }
  if (style === "curly") {
    body.rect(3, y0 - 1, 10, 3, hair);
    for (let x = 3; x < 13; x += 2) body.px(x, y0 - 2, hair);
    if (view === "up") body.rect(3, y0 + 2, 10, 5, hair);
    else if (view === "right") body.rect(3, y0 + 2, 3, 4, hair);
    else body.rect(3, y0 + 2, 1, 3, hair).rect(12, y0 + 2, 1, 3, hair);
    body.px(5, y0, "darkWood").px(9, y0 - 1, "darkWood").px(11, y0 + 1, "darkWood");
  }
  if (style === "bun") body.rect(view === "right" ? 4 : 6, y0 - 2, 4, 2, hair);
  if (style === "hat") {
    body.rect(4, y0 - 1, 8, 2, "red").rect(6, y0 - 2, 5, 1, "red");
    body.rect(3, y0 + 1, 10, 1, "white");
    if (view !== "up") body.px(view === "right" ? 3 : 12, y0 - 1, "white");
  }

  // glasses and headphones
  if (look.eyes === "glasses") {
    if (view === "down") body.rect(5, y0 + 3, 3, 2, "lightGrey").rect(8, y0 + 3, 3, 2, "lightGrey").px(6, y0 + 4, "black").px(9, y0 + 4, "black");
    if (view === "right") body.rect(9, y0 + 3, 3, 2, "lightGrey").px(10, y0 + 4, "black").rect(6, y0 + 3, 3, 1, "lightGrey");
  }
  if (look.eyes === "sunglasses") {
    if (view === "down") body.rect(5, y0 + 3, 6, 2, "black").px(5, y0 + 3, "grey");
    if (view === "right") body.rect(9, y0 + 3, 3, 2, "black").rect(6, y0 + 3, 3, 1, "black");
  }
  if (look.extra === "headphones") {
    body.rect(4, y0 - 1, 8, 1, "darkGrey");
    if (view === "right") body.rect(6, y0 + 2, 2, 4, "red");
    else body.rect(3, y0 + 2, 1, 4, "red").rect(12, y0 + 2, 1, 4, "red");
  }

  body.outline();
  return p.stamp(body, OX, OY);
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
