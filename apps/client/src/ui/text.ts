import Phaser from "phaser";
import { FONT } from "../view.ts";

export const COLORS = {
  bg: "#14101f",
  panel: "#2b2440",
  panelDark: "#1d1830",
  text: "#ffffff",
  dim: "#9a92b0",
  gold: "#f2c230",
  red: "#e5483e",
};

/** Press Start 2P draws accented capitals as small lowercase shapes, so caps text drops accents. */
export function pixelSafe(value: string): string {
  return value === value.toUpperCase() ? value.normalize("NFD").replace(/[\u0300-\u036f]/g, "") : value;
}

export function text(
  scene: Phaser.Scene,
  x: number,
  y: number,
  value: string,
  opts: { size?: number; color?: string; align?: "left" | "center" | "right"; stroke?: boolean } = {},
): Phaser.GameObjects.Text {
  const size = opts.size ?? 8;
  const t = scene.add.text(x, y, pixelSafe(value), {
    fontFamily: FONT,
    fontSize: `${size}px`,
    color: opts.color ?? COLORS.text,
    align: opts.align ?? "left",
    stroke: opts.stroke ? "#1a1220" : undefined,
    strokeThickness: opts.stroke ? Math.max(2, size / 4) : 0,
  });
  t.setOrigin(opts.align === "center" ? 0.5 : opts.align === "right" ? 1 : 0, 0);
  t.setResolution(4);
  return t;
}

export function panel(scene: Phaser.Scene, x: number, y: number, w: number, h: number, color = COLORS.panel): Phaser.GameObjects.Rectangle {
  const r = scene.add.rectangle(x, y, w, h, Phaser.Display.Color.HexStringToColor(color).color).setOrigin(0);
  r.setStrokeStyle(1, 0x000000);
  return r;
}

export const hexColor = (c: string) => Phaser.Display.Color.HexStringToColor(c).color;
