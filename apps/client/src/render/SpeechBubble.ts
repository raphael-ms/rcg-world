import Phaser from "phaser";
import { FONT } from "../view.ts";

/**
 * A pixel speech bubble whose tail points at (x, y). By default the bubble sits above the
 * point; with `below` it hangs underneath (for speakers near the top of the screen).
 */
export function speechBubble(
  scene: Phaser.Scene,
  x: number,
  y: number,
  message: string,
  opts: { maxWidth?: number; below?: boolean; minX?: number; maxX?: number } = {},
): Phaser.GameObjects.Container {
  const maxWidth = opts.maxWidth ?? 150;
  const label = scene.add.text(0, 0, message, {
    fontFamily: FONT,
    fontSize: "8px",
    color: "#1a1220",
    align: "center",
    lineSpacing: 3,
    wordWrap: { width: maxWidth - 10 },
  });
  label.setResolution(4).setOrigin(0.5, 0);
  const w = Math.ceil(label.width) + 10;
  const h = Math.ceil(label.height) + 8;
  // Slide the box sideways to stay on screen; the tail keeps pointing at the speaker.
  const half = w / 2;
  const boxX = Math.round(Math.max((opts.minX ?? -Infinity) + half, Math.min((opts.maxX ?? Infinity) - half, x)) - x);
  const top = opts.below ? 6 : -h - 6;
  const g = scene.add.graphics();
  g.fillStyle(0x1a1220).fillRect(boxX - half - 1, top - 1, w + 2, h + 2);
  g.fillStyle(0xffffff).fillRect(boxX - half, top, w, h);
  if (opts.below) {
    g.fillStyle(0x1a1220).fillTriangle(-4, 6, 4, 6, 0, 0);
    g.fillStyle(0xffffff).fillTriangle(-3, 7, 3, 7, 0, 2);
  } else {
    g.fillStyle(0x1a1220).fillTriangle(-4, -6, 4, -6, 0, 0);
    g.fillStyle(0xffffff).fillTriangle(-3, -7, 3, -7, 0, -2);
  }
  label.setPosition(boxX, top + 5);
  const c = scene.add.container(Math.round(x), Math.round(y), [g, label]);
  c.setScale(0.2);
  scene.tweens.add({ targets: c, scale: 1, duration: 180, ease: "Back.easeOut" });
  return c;
}
