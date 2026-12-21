import { describe, expect, it } from "vitest";
import { EMOTES, allow, cleanChat, parseEmote, cleanName, parseGame, parseLook, parseMove, parsePong, parsePongPad, parseTravel, WORLD } from "../src/index.ts";

describe("looks", () => {
  it("accepts a crew member and rejects unknown ids", () => {
    expect(parseLook({ kind: "crew", id: "calebe" })).toEqual({ kind: "crew", id: "calebe" });
    expect(parseLook({ kind: "crew", id: "nobody" })).toBeNull();
  });

  it("accepts an Orla-style avatar and drops unknown fields", () => {
    const look = { kind: "custom", skin: "skinMid", style: "curly", hair: "black", shirt: "ruby", pants: "navy", eyes: "glasses", extra: "none" };
    expect(parseLook({ ...look, evil: "<script>" })).toEqual(look);
    expect(parseLook({ ...look, shirt: "rainbow" })).toBeNull();
    expect(parseLook({ ...look, eyes: undefined })).toBeNull();
    expect(parseLook(null)).toBeNull();
    expect(parseLook("crew")).toBeNull();
  });
});

describe("text", () => {
  it("cleans names, keeping accents", () => {
    expect(cleanName("  João  da\tSilva!! ")).toBe("João da Silv");
    expect(cleanName("<b>x</b>")).toBe("bxb");
    expect(cleanName(42)).toBe("");
  });

  it("cleans chat: no control characters, capped length", () => {
    expect(cleanChat("oi\n\ngalera\u0000 \u202e!")).toBe("oi galera !");
    expect(cleanChat("a".repeat(500))).toHaveLength(WORLD.chatMax);
    expect(cleanChat("   ")).toBe("");
    expect(cleanChat({})).toBe("");
  });
});

describe("messages", () => {
  it("parses moves and rejects junk", () => {
    expect(parseMove({ x: 1, y: 2, dir: "up", moving: true })).toEqual({ x: 1, y: 2, dir: "up", moving: true });
    expect(parseMove({ x: NaN, y: 2, dir: "up" })).toBeNull();
    expect(parseMove({ x: 1, y: 2, dir: "sideways" })).toBeNull();
    expect(parseMove({ x: "1", y: 2, dir: "up" })).toBeNull();
  });

  it("parses travel and games", () => {
    expect(parseTravel({ to: "orla" })).toBe("orla");
    expect(parseTravel({ to: "moon" })).toBeNull();
    expect(parseGame({ game: "battle" })).toBe("battle");
    expect(parseGame({ game: null })).toBeNull();
  });

  it("parses table tennis actions and racket positions", () => {
    expect(parsePong({ do: "swing" })).toBe("swing");
    for (const bad of [{ do: "cheat" }, {}, null, "join"]) expect(parsePong(bad)).toBeNull();
    expect(parsePongPad({ y: 12.5 })).toBe(12.5);
    for (const bad of [{ y: NaN }, { y: "1" }, {}, null]) expect(parsePongPad(bad)).toBeNull();
  });

  it("rate limits bursts and lets them through again later", () => {
    const t: number[] = [];
    for (let i = 0; i < 5; i++) expect(allow(t, 1000 + i, 5, 6000)).toBe(true);
    expect(allow(t, 1010, 5, 6000)).toBe(false);
    expect(allow(t, 8000, 5, 6000)).toBe(true);
  });
});

describe("emotes", () => {
  it("accepts only an index into EMOTES", () => {
    expect(parseEmote({ e: 0 })).toBe(0);
    expect(parseEmote({ e: EMOTES.length - 1 })).toBe(EMOTES.length - 1);
    for (const bad of [{ e: EMOTES.length }, { e: -1 }, { e: 1.5 }, { e: "1" }, {}, null, 3]) expect(parseEmote(bad)).toBeNull();
  });
});
