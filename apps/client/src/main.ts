import "@fontsource/press-start-2p/400.css";
import "@fontsource/pixelify-sans/400.css";
import Phaser from "phaser";
import { BootScene } from "./scenes/BootScene.ts";
import { GalleryScene } from "./scenes/GalleryScene.ts";
import { CharacterSelectScene } from "./scenes/CharacterSelectScene.ts";
import { LocalSetupScene } from "./scenes/LocalSetupScene.ts";
import { LobbyScene } from "./scenes/LobbyScene.ts";
import { MatchScene } from "./scenes/MatchScene.ts";
import { OnlineMatchScene } from "./scenes/OnlineMatchScene.ts";
import { OnlineScene } from "./scenes/OnlineScene.ts";
import { OptionsScene } from "./scenes/OptionsScene.ts";
import { installAudio } from "./audio/director.ts";
import { ResultsScene } from "./scenes/ResultsScene.ts";
import { TitleScene } from "./scenes/TitleScene.ts";
import { connection } from "./net/Connection.ts";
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
    scene: [BootScene, TitleScene, LocalSetupScene, CharacterSelectScene, MatchScene, OnlineScene, LobbyScene, OnlineMatchScene, OptionsScene, ResultsScene, GalleryScene],
  });
  installIntegerScaling(game);
  installAudio(game);
  // Handles for the end-to-end tests and for debugging in the console.
  Object.assign(window, { game, vbConnection: connection });
}

void start();
