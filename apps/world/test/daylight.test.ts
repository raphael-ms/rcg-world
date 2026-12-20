import { describe, expect, it } from "vitest";
import { saoPauloHour, skyAt } from "../src/gfx/daylight.ts";

describe("daylight", () => {
  it("is clear at noon and dark with lamps at midnight", () => {
    expect(skyAt(12)).toMatchObject({ alpha: 0, lamps: 0 });
    expect(skyAt(0)).toMatchObject({ color: 0x0b1240, alpha: 0.5, lamps: 1 });
    expect(skyAt(24)).toEqual(skyAt(0));
  });

  it("warms at dusk and changes smoothly", () => {
    const dusk = skyAt(18);
    expect(dusk.color).toBe(0xff8a4a);
    for (let h = 0; h < 24; h += 0.25) {
      const a = skyAt(h);
      const b = skyAt(h + 0.25);
      expect(Math.abs(a.alpha - b.alpha)).toBeLessThan(0.06);
      expect(Math.abs(a.lamps - b.lamps)).toBeLessThan(0.2);
      expect(a.alpha).toBeGreaterThanOrEqual(0);
      expect(a.alpha).toBeLessThanOrEqual(0.5);
    }
  });

  it("reads São Paulo's clock, or a ?hour= preview", () => {
    // 15:30 UTC is 12:30 in São Paulo (UTC−3, no daylight saving since 2019)
    expect(saoPauloHour(new Date("2026-12-20T15:30:00Z"), "")).toBe(12.5);
    expect(saoPauloHour(new Date("2026-12-20T15:30:00Z"), "?hour=21")).toBe(21);
  });
});
