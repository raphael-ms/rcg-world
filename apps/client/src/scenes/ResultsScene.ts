import Phaser from "phaser";
import { characterById, type CharacterId } from "@vb/data";
import { connection } from "../net/Connection.ts";
import { MenuInput } from "../ui/MenuInput.ts";
import { speechBubble } from "../render/SpeechBubble.ts";
import { Menu } from "../ui/Menu.ts";
import { COLORS, hexColor, text } from "../ui/text.ts";
import { VIEW, fitGame } from "../view.ts";

export interface ResultsData {
  players: { id: number; character: CharacterId; wins: number }[];
  winner: number | null;
  again?: { scene: string; data: object };
  back?: { scene: string; data?: object };
  /** Online: the server sends everyone back to the lobby by itself. */
  online?: boolean;
}

export class ResultsScene extends Phaser.Scene {
  private input2 = new MenuInput();
  private menu!: Menu;

  constructor() {
    super("Results");
  }

  create(data: ResultsData): void {
    const { width, height } = VIEW.standard;
    fitGame(this.game, width, height);
    this.cameras.main.setBackgroundColor(COLORS.bg);
    const winner = data.players.find((p) => p.id === data.winner);
    if (winner) {
      const c = characterById(winner.character);
      text(this, width / 2, 20, "CAMPEÃO", { size: 8, color: COLORS.dim, align: "center" });
      text(this, width / 2, 34, c.name.toUpperCase(), { size: 16, color: c.color, align: "center", stroke: true });
      text(this, width / 2, 56, `"${c.nickname}"`, { size: 8, color: COLORS.gold, align: "center" });
      const phrase = c.catchphrases[Math.floor(Math.random() * c.catchphrases.length)];
      if (phrase) speechBubble(this, width / 2, 134, phrase, { below: true, maxWidth: 220, minX: 4, maxX: width - 4 });
      const s = this.add.sprite(width / 2, 130, "characters", `${c.id}/victory/0`).setOrigin(0.5, 1).setScale(2);
      s.play(`${c.id}/victory`);
    } else {
      text(this, width / 2, 50, "SEM VENCEDOR", { size: 16, align: "center", stroke: true });
    }

    const sorted = [...data.players].sort((a, b) => b.wins - a.wins);
    const cellW = Math.min(70, Math.floor((width - 20) / sorted.length));
    const startX = (width - cellW * sorted.length) / 2 + cellW / 2;
    sorted.forEach((p, i) => {
      const c = characterById(p.character);
      const x = startX + i * cellW;
      this.add.rectangle(x, 196, 36, 36, hexColor(c.color)).setStrokeStyle(1, 0x000000);
      this.add.image(x, 196, "avatars", `${c.id}/${p.id === data.winner ? "normal" : "defeated"}`);
      text(this, x, 218, c.name.toUpperCase(), { align: "center" }).setScale(0.75);
      text(this, x, 230, "★".repeat(p.wins) || "-", { color: COLORS.gold, align: "center" });
    });

    if (data.online) {
      text(this, width / 2, 254, "VOLTANDO PARA A SALA...", { color: COLORS.dim, align: "center" });
      const off = connection().on((msg) => {
        if (msg.t === "lobby") this.scene.start("Lobby", { lobby: msg });
        else if (msg.t === "start") this.scene.start("OnlineMatch", { start: msg });
      });
      this.events.once(Phaser.Scenes.Events.SHUTDOWN, off);
      this.menu = new Menu(this, 130, 280, [{ label: "SAIR DA SALA", select: () => (connection().close(), this.scene.start("Title")) }], 16);
      this.input2.prime();
      return;
    }
    const items = [];
    if (data.again) items.push({ label: "JOGAR DE NOVO", select: () => this.scene.start(data.again!.scene, data.again!.data) });
    items.push({ label: data.back ? "VOLTAR À SALA" : "MENU", select: () => this.scene.start(data.back?.scene ?? "Title", data.back?.data) });
    this.menu = new Menu(this, 130, 262, items, 16);
    void height;
    this.input2.prime();
  }

  override update(): void {
    this.menu.handle(this.input2.poll());
  }
}
