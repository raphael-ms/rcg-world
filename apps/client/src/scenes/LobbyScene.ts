import Phaser from "phaser";
import { ARENAS, CHARACTERS, characterById } from "@vb/data";
import type { RoomSettings, ServerMsg } from "@vb/protocol";
import { connection } from "../net/Connection.ts";
import { Menu, type MenuItem } from "../ui/Menu.ts";
import { MenuInput } from "../ui/MenuInput.ts";
import { COLORS, hexColor, text } from "../ui/text.ts";
import { VIEW, fitGame } from "../view.ts";
import { DIFFICULTIES, DIFFICULTY_LABEL } from "./LocalSetupScene.ts";

type LobbyMsg = Extract<ServerMsg, { t: "lobby" }>;

const COLS = 5;
const CELL = 30;
const GRID_X = 196;
const GRID_Y = 72;

/** Room lobby: code to share, who is in, character picks, host settings, ready and start. */
export class LobbyScene extends Phaser.Scene {
  private input2 = new MenuInput();
  private lobby!: LobbyMsg;
  private cursor = 0;
  private focus: "grid" | "menu" = "grid";
  private menu!: Menu;
  private dyn: Phaser.GameObjects.GameObject[] = [];
  private cursorBox!: Phaser.GameObjects.Rectangle;
  private hint!: Phaser.GameObjects.Text;
  private off: (() => void) | null = null;

  constructor() {
    super("Lobby");
  }

  create(data: { lobby: LobbyMsg }): void {
    this.lobby = data.lobby;
    this.dyn = [];
    this.focus = "grid";
    const { width } = VIEW.standard;
    fitGame(this.game, VIEW.standard.width, VIEW.standard.height);
    this.cameras.main.setBackgroundColor(COLORS.bg);

    text(this, width / 2, 8, `SALA ${this.lobby.code}`, { size: 16, color: COLORS.gold, align: "center", stroke: true });
    text(this, width / 2, 30, "PASSE O CÓDIGO PARA OS AMIGOS", { color: COLORS.dim, align: "center" });
    text(this, 12, 52, "JOGADORES", { color: COLORS.dim });
    text(this, GRID_X - 8, 52, "PERSONAGEM", { color: COLORS.dim });

    CHARACTERS.forEach((c, i) => {
      const { x, y } = this.cellPos(i);
      this.add.rectangle(x, y, 26, 26, hexColor(c.color)).setStrokeStyle(1, 0x000000);
      this.add.image(x, y, "avatars", `${c.id}/normal`).setScale(0.75);
    });
    this.cursorBox = this.add.rectangle(0, 0, 30, 30).setStrokeStyle(2, 0xffffff).setDepth(10);
    this.hint = text(this, width / 2, 318, "", { color: COLORS.dim, align: "center" });
    const me = this.me();
    this.cursor = Math.max(0, CHARACTERS.findIndex((c) => c.id === me?.character));
    this.buildMenu();

    this.off = connection().on((msg) => {
      if (msg.t === "lobby") {
        const wasHost = this.me()?.host;
        this.lobby = msg;
        if (wasHost !== this.me()?.host) this.buildMenu();
      } else if (msg.t === "start") this.scene.start("OnlineMatch", { start: msg });
      else if (msg.t === "error" && connection().status === "closed") this.scene.start("Online", { error: msg.message.toUpperCase() });
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.off?.());
    this.input2.prime();
    this.render();
  }

  private me() {
    return this.lobby.members.find((m) => m.id === this.lobby.you);
  }

  private cellPos(i: number) {
    return { x: GRID_X + (i % COLS) * CELL + CELL / 2, y: GRID_Y + Math.floor(i / COLS) * CELL + CELL / 2 };
  }

  private buildMenu(): void {
    this.menu?.destroy();
    const conn = connection();
    const s = () => this.lobby.settings;
    const host = () => !!this.me()?.host;
    const set = (settings: Partial<RoomSettings>) => conn.send({ t: "settings", settings });
    const arenaIds = ["random", ...ARENAS.map((a) => a.id)];
    const cycle = <T>(list: T[], cur: T, d: number) => list[(list.indexOf(cur) + d + list.length) % list.length]!;
    const items: MenuItem[] = [
      { label: "MODO", value: () => (s().mode === "standard" ? "ATÉ 5" : "BATALHA 8"), change: () => set({ mode: s().mode === "standard" ? "battle8" : "standard" }), enabled: host },
      {
        label: "ARENA",
        value: () => (s().arena === "random" ? "ALEATÓRIA" : ARENAS.find((a) => a.id === s().arena)!.name.toUpperCase().slice(0, 16)),
        change: (d) => set({ arena: cycle(arenaIds, s().arena, d) }),
        enabled: host,
      },
      { label: "CPU", value: () => String(s().bots), change: (d) => set({ bots: s().bots + d }), enabled: host },
      { label: "NÍVEL", value: () => DIFFICULTY_LABEL[s().difficulty], change: (d) => set({ difficulty: cycle(DIFFICULTIES, s().difficulty, d) }), enabled: host },
      { label: "COMEÇAR", select: () => conn.send({ t: "start" }), enabled: host },
      { label: "SAIR DA SALA", select: () => this.leave() },
    ];
    this.menu = new Menu(this, 196, 150, items, 14);
    if (!host()) this.menu.index = items.length - 1;
  }

  private leave(): void {
    connection().close();
    history.replaceState(null, "", location.pathname);
    this.scene.start("Online");
  }

  override update(): void {
    const a = this.input2.poll();
    if (a.has("back")) {
      if (this.focus === "menu") this.focus = "grid";
      else return this.leave();
    }
    if (this.focus === "grid") {
      const me = this.me();
      let col = this.cursor % COLS;
      let row = Math.floor(this.cursor / COLS);
      if (a.has("left")) col--;
      if (a.has("right")) col++;
      if (a.has("up")) row--;
      if (a.has("down")) {
        if (row === 1) this.focus = "menu";
        row++;
      }
      row = Math.max(0, Math.min(1, row));
      const rowLen = row === 0 ? COLS : CHARACTERS.length - COLS;
      col = (col + rowLen) % rowLen;
      this.cursor = row * COLS + col;
      if (a.has("confirm") && me) {
        const id = CHARACTERS[this.cursor]!.id;
        if (me.character === id) connection().send({ t: "ready", ready: !me.ready });
        else if (!me.ready) connection().send({ t: "pick", character: id });
      }
    } else {
      if (a.has("up") && this.menu.index === this.firstEnabled()) {
        this.focus = "grid";
        a.delete("up");
      }
      this.menu.handle(a);
    }
    this.render();
  }

  private firstEnabled(): number {
    return this.me()?.host ? 0 : 5;
  }

  private render(): void {
    for (const o of this.dyn) o.destroy();
    this.dyn = [];
    const lobby = this.lobby;
    lobby.members.forEach((m, i) => {
      const y = 66 + i * 26;
      if (m.character) {
        const c = characterById(m.character);
        this.dyn.push(this.add.rectangle(24, y + 10, 22, 22, hexColor(c.color)).setStrokeStyle(1, 0x000000));
        this.dyn.push(this.add.image(24, y + 10, "avatars", `${c.id}/normal`).setScale(0.65));
        this.dyn.push(text(this, 40, y + 2, c.name.toUpperCase().slice(0, 10), { color: m.id === lobby.you ? COLORS.gold : COLORS.text }));
      }
      const tag = !m.connected ? "OFF" : m.ready ? "PRONTO" : "...";
      this.dyn.push(text(this, 40, y + 12, `${m.host ? "★ " : ""}${tag}`, { color: m.ready ? "#4ccb5a" : COLORS.dim }).setScale(0.75));
    });
    const bots = lobby.settings.bots;
    if (bots > 0) this.dyn.push(text(this, 12, 66 + lobby.members.length * 26 + 4, `+ ${bots} CPU`, { color: COLORS.dim }));

    // Taken characters are dimmed.
    CHARACTERS.forEach((c, i) => {
      const owner = lobby.members.find((m) => m.character === c.id);
      if (owner && owner.id !== lobby.you) {
        const { x, y } = this.cellPos(i);
        this.dyn.push(this.add.rectangle(x, y, 26, 26, 0x000000, 0.55).setDepth(5));
      }
    });
    const pos = this.cellPos(this.cursor);
    const me = this.me();
    this.cursorBox.setPosition(pos.x, pos.y).setVisible(this.focus === "grid").setStrokeStyle(2, me?.ready ? 0x4ccb5a : 0xffffff);
    this.menu.render();
    this.menu.cursor.setVisible(this.focus === "menu");
    const readyCount = lobby.members.filter((m) => m.ready).length;
    this.hint.setText(
      this.focus === "grid"
        ? me?.ready
          ? `PRONTO! (${readyCount}/${lobby.members.length}) · ENTER: CANCELAR`
          : "ENTER: ESCOLHER, DE NOVO: PRONTO"
        : me?.host
          ? "TODOS PRONTOS? COMEÇAR!"
          : "AGUARDANDO O ANFITRIÃO",
    );
  }
}
