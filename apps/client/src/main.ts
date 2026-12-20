import "@fontsource/press-start-2p/400.css";
import "@fontsource/pixelify-sans/400.css";
import Phaser from "phaser";
import { BootScene } from "./scenes/BootScene.ts";
import { GalleryScene } from "./scenes/GalleryScene.ts";
import { CharacterSelectScene } from "./scenes/CharacterSelectScene.ts";
import { LocalSetupScene } from "./scenes/LocalSetupScene.ts";
import { MatchScene } from "./scenes/MatchScene.ts";
import { ResultsScene } from "./scenes/ResultsScene.ts";
import { TitleScene } from "./scenes/TitleScene.ts";
import { VIEW, installIntegerScaling, integerZoom } from "./view.ts";

async function start() {
  await Promise.all([document.fonts.load('8px "Press Start 2P"', 'AÁÃÂÉÊÍÓÕÔÚÇáãéíóõúç'), document.fonts.load('8px "Press Start 2P"', 'ABC'), document.fonts.load('16px "Pixelify Sans"')]).catch(() => {});
  const { width, height } = VIEW.standard;
  const game = new Phaser.Game({
    type: Phaser.WEBGL,
    parent: "game",
    width,
    height,
    zoom: integerZoom(width, height),
    pixelArt: true,
    roundPixels: true,
    backgroundColor: "#14101f",
    scale: { mode: Phaser.Scale.NONE, autoCenter: Phaser.Scale.NO_CENTER },
    input: { gamepad: true },
    scene: [BootScene, TitleScene, LocalSetupScene, CharacterSelectScene, MatchScene, ResultsScene, GalleryScene],
  });
  installIntegerScaling(game);
  (window as unknown as { game: Phaser.Game }).game = game;
}

void start();
