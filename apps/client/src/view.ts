import Phaser from "phaser";

/** Logical resolutions from the brief: arena + 24 px HUD strip. */
export const VIEW = {
  standard: { width: 384, height: 336 },
  battle8: { width: 528, height: 336 },
} as const;

export const FONT = '"Press Start 2P", monospace';

/** Largest integer zoom that fits the window. */
export function integerZoom(width: number, height: number): number {
  return Math.max(1, Math.floor(Math.min(window.innerWidth / width, window.innerHeight / height)));
}

/** Resize the game to a logical size and scale it by the largest integer that fits. */
export function fitGame(game: Phaser.Game, width: number, height: number): void {
  if (game.scale.width !== width || game.scale.height !== height) game.scale.resize(width, height);
  game.scale.setZoom(integerZoom(width, height));
}

export function installIntegerScaling(game: Phaser.Game): void {
  window.addEventListener("resize", () => fitGame(game, game.scale.width, game.scale.height));
}
