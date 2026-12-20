import { describe, expect, it } from "vitest";
import { animationDefs, avatarFrames, characterFrames } from "./build-atlas.ts";

describe("build-atlas", () => {
  it("names 9 characters x 7 animations x 4 frames", () => {
    expect(Object.keys(characterFrames())).toHaveLength(9 * 7 * 4);
    expect(animationDefs().anims).toHaveLength(63);
  });

  it("places frames with x = charIndex*96 + frame*24, y = row*32", () => {
    const f = characterFrames();
    expect(f["calebe/walk_down/0"]!.frame).toEqual({ x: 0, y: 0, w: 24, h: 32 });
    expect(f["beto/walk_left/3"]!.frame).toEqual({ x: 2 * 96 + 3 * 24, y: 2 * 32, w: 24, h: 32 });
    expect(f["hadam/defeat/1"]!.frame).toEqual({ x: 8 * 96 + 24, y: 6 * 32, w: 24, h: 32 });
  });

  it("loops walk and victory, plays bomb and defeat once", () => {
    const byKey = Object.fromEntries(animationDefs().anims.map((a) => [a.key, a.repeat]));
    expect(byKey["raphael/walk_up"]).toBe(-1);
    expect(byKey["raphael/victory"]).toBe(-1);
    expect(byKey["raphael/bomb"]).toBe(0);
    expect(byKey["raphael/defeat"]).toBe(0);
  });

  it("splits avatars into normal and defeated", () => {
    const a = avatarFrames();
    expect(a["marcus/normal"]!.frame.x).toBe(3 * 64);
    expect(a["marcus/defeated"]!.frame.x).toBe(3 * 64 + 32);
  });
});
