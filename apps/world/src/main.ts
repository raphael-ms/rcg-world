import "@fontsource/press-start-2p/400.css";
import Phaser from "phaser";
import type { CharacterId } from "@vb/data";
import { BootScene } from "./scenes/BootScene.ts";
import { WorldScene, type WorldData } from "./scenes/WorldScene.ts";
import { JoinError, WorldClient } from "./net/WorldClient.ts";
import { Hud } from "./ui/hud.ts";
import { loadMe, pick, saveMe, type Me } from "./ui/picker.ts";

function waitingScreen(text: string | null): void {
  const root = document.getElementById("picker")!;
  if (!text) {
    root.classList.add("hidden");
    root.replaceChildren();
    return;
  }
  root.classList.remove("hidden");
  root.innerHTML = `<div class="box px-panel" style="max-width:520px;text-align:center"><h1 style="font-size:14px">Praça do Visconde</h1><p></p></div>`;
  root.querySelector("p")!.textContent = text;
}

/** Ask who you are until the server lets you in (or turns out to be away: then offline). */
async function chooseAndJoin(client: WorldClient, taken: Set<CharacterId>): Promise<Me> {
  let error: string | undefined;
  let me = loadMe();
  for (;;) {
    me = (await pick({ mode: "join", taken, current: me, error }))!;
    saveMe(me);
    waitingScreen("Conectando… se ninguém entrou há um tempo, o servidor pode levar até um minuto para acordar.");
    try {
      await client.join(me.name, me.look);
      waitingScreen(null);
      return me;
    } catch (e) {
      waitingScreen(null);
      if (e instanceof JoinError && e.code === "taken" && me.look.kind === "crew") {
        taken.add(me.look.id);
        error = `${me.name} já está online. Escolha outro personagem.`;
        continue;
      }
      if (e instanceof JoinError && e.code === "unreachable") return me; // walk alone; the HUD offers a retry
      error = e instanceof Error ? e.message : String(e);
    }
  }
}

async function start(): Promise<void> {
  await document.fonts.load('8px "Press Start 2P"').catch(() => {});
  const game = new Phaser.Game({
    type: Phaser.WEBGL,
    parent: "game",
    width: window.innerWidth,
    height: window.innerHeight,
    pixelArt: true,
    roundPixels: true,
    backgroundColor: "#14101f",
    scale: { mode: Phaser.Scale.NONE, autoCenter: Phaser.Scale.NO_CENTER },
    scene: [BootScene, WorldScene],
  });
  window.addEventListener("resize", () => game.scale.resize(window.innerWidth, window.innerHeight));
  (window as unknown as { game: Phaser.Game }).game = game;
  await new Promise<void>((r) => game.events.once("booted", r));

  const client = new WorldClient();
  const me = await chooseAndJoin(client, new Set());
  let scene: WorldScene | null = null;
  const hud = new Hud((text) => scene?.sendChat(text));

  const data: WorldData = {
    client,
    hud,
    me,
    changeLook: async (taken) => {
      const next = await pick({ mode: "change", taken, current: data.me });
      if (next) saveMe(next);
      return next;
    },
    reconnect: () => {
      if (client.status !== "offline") return;
      client.join(data.me.name, data.me.look).catch((e) => hud.toast(e instanceof Error ? e.message : "Sem conexão."));
    },
  };
  game.scene.start("World", data);
  scene = game.scene.getScene("World") as WorldScene;
  (window as unknown as { world: unknown }).world = { client, scene: () => scene };
}

void start();
