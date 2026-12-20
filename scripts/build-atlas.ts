/**
 * Turns the raw character art in assets/raw into Phaser-ready files:
 *   characters.png + characters.json        JSON-hash atlas, frames named <id>/<anim>/<n>
 *   characters.anims.json                   Phaser animation definitions, one per character and animation
 *   avatars.png + avatars.json              avatars named <id>/normal and <id>/defeated
 * Output goes to apps/client/public/assets/gen (git-ignored, rebuilt on dev and build).
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { PNG } from "pngjs";
import { ANIMATIONS, CHARACTERS, SPRITE } from "../packages/data/src/index.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const rawDir = join(root, "assets/raw");
const outDir = join(root, "apps/client/public/assets/gen");

interface Frame {
  frame: { x: number; y: number; w: number; h: number };
  rotated: false;
  trimmed: false;
  spriteSourceSize: { x: 0; y: 0; w: number; h: number };
  sourceSize: { w: number; h: number };
}

function frame(x: number, y: number, w: number, h: number): Frame {
  return {
    frame: { x, y, w, h },
    rotated: false,
    trimmed: false,
    spriteSourceSize: { x: 0, y: 0, w, h },
    sourceSize: { w, h },
  };
}

export function characterFrames(): Record<string, Frame> {
  const frames: Record<string, Frame> = {};
  for (const c of CHARACTERS) {
    ANIMATIONS.forEach((anim, row) => {
      for (let f = 0; f < SPRITE.framesPerAnimation; f++) {
        const x = c.index * SPRITE.characterStride + f * SPRITE.frameWidth;
        const y = row * SPRITE.frameHeight;
        frames[`${c.id}/${anim.key}/${f}`] = frame(x, y, SPRITE.frameWidth, SPRITE.frameHeight);
      }
    });
  }
  return frames;
}

export function avatarFrames(): Record<string, Frame> {
  const frames: Record<string, Frame> = {};
  for (const c of CHARACTERS) {
    const x = c.index * SPRITE.avatarStride;
    frames[`${c.id}/normal`] = frame(x, 0, SPRITE.avatarSize, SPRITE.avatarSize);
    frames[`${c.id}/defeated`] = frame(x + SPRITE.avatarSize, 0, SPRITE.avatarSize, SPRITE.avatarSize);
  }
  return frames;
}

export function animationDefs() {
  const anims = [];
  for (const c of CHARACTERS) {
    for (const anim of ANIMATIONS) {
      anims.push({
        key: `${c.id}/${anim.key}`,
        type: "frame",
        frames: Array.from({ length: SPRITE.framesPerAnimation }, (_, f) => ({
          key: "characters",
          frame: `${c.id}/${anim.key}/${f}`,
        })),
        frameRate: SPRITE.fps,
        repeat: anim.loop ? -1 : 0,
      });
    }
  }
  return { anims };
}

/** Count opaque pixels in a rectangle, to catch empty frames from a wrong layout. */
export function opaquePixels(png: PNG, x: number, y: number, w: number, h: number): number {
  let n = 0;
  for (let j = y; j < y + h; j++)
    for (let i = x; i < x + w; i++) if (png.data[(j * png.width + i) * 4 + 3]! > 0) n++;
  return n;
}

function atlasJson(image: string, png: PNG, frames: Record<string, Frame>) {
  return {
    frames,
    meta: { app: "visconde-battle/build-atlas", image, format: "RGBA8888", size: { w: png.width, h: png.height }, scale: "1" },
  };
}

function main() {
  mkdirSync(outDir, { recursive: true });
  const atlasBuf = readFileSync(join(rawDir, "visconde_battle_atlas.png"));
  const avatarBuf = readFileSync(join(rawDir, "visconde_battle_avatars.png"));
  const atlas = PNG.sync.read(atlasBuf);
  const avatars = PNG.sync.read(avatarBuf);

  const expectW = CHARACTERS.length * SPRITE.characterStride;
  const expectH = ANIMATIONS.length * SPRITE.frameHeight;
  if (atlas.width !== expectW || atlas.height !== expectH)
    throw new Error(`atlas is ${atlas.width}x${atlas.height}, expected ${expectW}x${expectH}`);

  const frames = characterFrames();
  for (const [name, f] of Object.entries(frames)) {
    if (opaquePixels(atlas, f.frame.x, f.frame.y, f.frame.w, f.frame.h) === 0) throw new Error(`frame ${name} is empty`);
  }

  writeFileSync(join(outDir, "characters.png"), atlasBuf);
  writeFileSync(join(outDir, "characters.json"), JSON.stringify(atlasJson("characters.png", atlas, frames)));
  writeFileSync(join(outDir, "characters.anims.json"), JSON.stringify(animationDefs()));
  writeFileSync(join(outDir, "avatars.png"), avatarBuf);
  writeFileSync(join(outDir, "avatars.json"), JSON.stringify(atlasJson("avatars.png", avatars, avatarFrames())));
  console.log(`atlas: ${Object.keys(frames).length} frames, ${animationDefs().anims.length} animations -> ${outDir}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
