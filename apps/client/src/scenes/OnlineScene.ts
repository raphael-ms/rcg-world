import Phaser from "phaser";
import { CODE_ALPHABET, ROOM_CODE_LENGTH, normalizeCode, type ServerMsg } from "@vb/protocol";
import { Connection, resetConnection } from "../net/Connection.ts";
import { Menu } from "../ui/Menu.ts";
import { MenuInput } from "../ui/MenuInput.ts";
import { COLORS, text } from "../ui/text.ts";
import { VIEW, fitGame } from "../view.ts";

/** Create a room or join one by its 4-letter code. */
export class OnlineScene extends Phaser.Scene {
  private input2 = new MenuInput();
  private menu!: Menu;
  private typing = false;
  private code = "";
  private codeText!: Phaser.GameObjects.Text;
  private status!: Phaser.GameObjects.Text;
  private off: (() => void) | null = null;
  private onKey = (e: KeyboardEvent) => this.typeKey(e);

  constructor() {
    super("Online");
  }

  create(data: { error?: string } = {}): void {
    const { width } = VIEW.standard;
    fitGame(this.game, VIEW.standard.width, VIEW.standard.height);
    this.cameras.main.setBackgroundColor(COLORS.bg);
    this.typing = false;
    this.code = "";
    text(this, width / 2, 30, "JOGO ONLINE", { size: 16, color: COLORS.gold, align: "center", stroke: true });
    this.menu = new Menu(this, 110, 100, [
      { label: "CRIAR SALA", select: () => this.connect({ t: "create" }) },
      { label: "ENTRAR COM CÓDIGO", select: () => this.startTyping() },
      { label: "VOLTAR", select: () => this.scene.start("Title") },
    ], 18);
    this.codeText = text(this, width / 2, 180, "", { size: 16, align: "center", color: COLORS.gold });
    this.status = text(this, width / 2, 220, data.error ?? "", { align: "center", color: data.error ? COLORS.red : COLORS.dim });
    window.addEventListener("keydown", this.onKey);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      window.removeEventListener("keydown", this.onKey);
      this.off?.();
      this.off = null;
    });
    this.input2.prime();

    // Links like ?room=ABCD join straight away; a reload rejoins the room this tab was in.
    const params = new URLSearchParams(location.search);
    const fromUrl = normalizeCode(params.get("room") ?? "");
    const saved = Connection.savedSession();
    if (!data.error && saved && (!fromUrl || fromUrl === saved.code)) this.connect({ t: "rejoin", code: saved.code, token: saved.token });
    else if (!data.error && fromUrl.length === ROOM_CODE_LENGTH) this.connect({ t: "join", code: fromUrl });
  }

  private startTyping(): void {
    this.typing = true;
    this.code = "";
    this.renderCode();
    this.status.setText("DIGITE O CÓDIGO · ENTER: ENTRAR · ESC: CANCELAR").setColor(COLORS.dim);
  }

  private renderCode(): void {
    this.codeText.setText(this.typing ? (this.code + "____").slice(0, ROOM_CODE_LENGTH).split("").join(" ") : "");
  }

  private typeKey(e: KeyboardEvent): void {
    if (!this.typing) return;
    if (e.key === "Escape") {
      this.typing = false;
      this.renderCode();
      this.status.setText("");
      return;
    }
    if (e.key === "Backspace") this.code = this.code.slice(0, -1);
    else if (e.key === "Enter" && this.code.length === ROOM_CODE_LENGTH) {
      this.typing = false;
      this.connect({ t: "join", code: this.code });
    } else if (e.key.length === 1 && CODE_ALPHABET.includes(e.key.toUpperCase()) && this.code.length < ROOM_CODE_LENGTH) {
      this.code += e.key.toUpperCase();
    }
    this.renderCode();
  }

  private connect(first: Parameters<Connection["open"]>[0]): void {
    const conn = resetConnection();
    this.status.setText("CONECTANDO...").setColor(COLORS.dim);
    this.off?.();
    this.off = conn.on((msg: ServerMsg) => {
      if (msg.t === "error") {
        this.status.setText(msg.message.toUpperCase()).setColor(COLORS.red);
        if (first.t === "rejoin") sessionStorage.removeItem("vb-session");
      } else if (msg.t === "lobby") this.scene.start("Lobby", { lobby: msg });
      else if (msg.t === "start") this.scene.start("OnlineMatch", { start: msg });
    });
    conn.open(first);
  }

  override update(): void {
    const actions = this.input2.poll();
    if (this.typing) return;
    if (actions.has("back")) return void this.scene.start("Title");
    this.menu.handle(actions);
  }
}
