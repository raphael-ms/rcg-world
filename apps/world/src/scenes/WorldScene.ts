import Phaser from "phaser";
import { sfx } from "../audio/sfx.ts";
import { saoPauloHour, skyAt } from "../gfx/daylight.ts";
import { characterById, type CharacterId } from "@vb/data";
import {
  AREAS,
  BALL,
  BUILDING_LETTERS,
  DIRS,
  MEETS,
  courtRect,
  EMOTES,
  PONG,
  PONG_AREA,
  PONG_TABLE,
  ROBOT,
  TILE,
  WORLD,
  areaSize,
  buildingRects,
  doorTiles,
  interactableNear,
  moveWithCollision,
  pongStand,
  spawnPoint,
  tileAt,
  triggerAt,
  type AreaId,
  type ChatLine,
  type Dir,
  type GameId,
  type BallState,
  type Effect,
  type Interactable,
  type PlayerInfo,
  type ServerMessages,
} from "@vb/world-shared";
import { FONT, GAMES } from "../config.ts";
import { SINGLE_TILE_OBJECTS, ballTexture, buildGround, groundFrame, hash2, objectTexture, type GroundKey } from "../gfx/worldArt.ts";
import type { WorldClient } from "../net/WorldClient.ts";
import { PongGame } from "../pong/PongGame.ts";
import { PongPanel } from "../pong/PongPanel.ts";
import { PongTableView } from "../pong/PongTableView.ts";
import type { Hud } from "../ui/hud.ts";
import type { Me } from "../ui/picker.ts";
import { Person, textRes } from "./Person.ts";

export interface WorldData {
  client: WorldClient;
  hud: Hud;
  me: Me;
  /** Opens the picker from the mirror; resolves with the new look, or null. */
  changeLook: (taken: Set<CharacterId>) => Promise<Me | null>;
  /** Re-join after going offline. */
  reconnect: () => void;
}

const OBJECT_TILES = new Set(["T", "l", "b", "M", "F", "O", "R", "A", "X", "G", "s", "p", "t", "k", "K", "c", "y", "v", "P", "I", "S", "L", "n", "a", "j", "q", "u", "g", "J", "Y", "Z"]);

/** What Arthur shouts when he turns into the buffalo. */
const BUFFALO_CRY = characterById("arthur").catchphrases[0] ?? "Eu sou um búfalo animal!";

type Near = Interactable | { kind: "ball" } | { kind: "person"; who: Person };

export class WorldScene extends Phaser.Scene {
  private data_!: WorldData;
  private area: AreaId = "plaza";
  private me!: Person;
  private people = new Map<string, Person>();
  private roster = new Map<string, PlayerInfo>();
  private areaObjects: Phaser.GameObjects.GameObject[] = [];
  private doorLabels = new Map<AreaId, Phaser.GameObjects.Text>();
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private traveling = false;
  private travelTimer: Phaser.Time.TimerEvent | null = null;
  private busy = false;
  private near: Near | null = null;
  /** The ball: its sprite and shadow (plaza only), and recent states to draw it smoothly. */
  private ball: { img: Phaser.GameObjects.Image; shadow: Phaser.GameObjects.Ellipse; board: Phaser.GameObjects.Text } | null = null;
  private ballBuf: (BallState & { t: number })[] = [];
  private score = { left: 0, right: 0 };
  private lastSent = "";
  private sendAcc = 0;
  private playing: GameId | null = null;
  private unsubs: (() => void)[] = [];
  private pong!: PongGame;
  private pongPanel!: PongPanel;
  private pongTable: PongTableView | null = null;
  /** Where a tap or click asked to walk to. */
  private target: { x: number; y: number; stuck: number } | null = null;

  constructor() {
    super("World");
  }

  init(data: WorldData): void {
    this.data_ = data;
  }

  create(): void {
    buildGround(this);
    const { client, hud } = this.data_;
    const kb = this.input.keyboard!;
    const k = (code: number) => kb.addKey(code, false);
    const C = Phaser.Input.Keyboard.KeyCodes;
    this.keys = {
      up: k(C.UP), down: k(C.DOWN), left: k(C.LEFT), right: k(C.RIGHT),
      w: k(C.W), s: k(C.S), a: k(C.A), d: k(C.D),
    };
    kb.on("keydown", (e: KeyboardEvent) => {
      if (hud.typing || this.busy) return;
      if (this.pong.mySide !== null && (e.key === "Escape" || e.key === " " || e.key.toLowerCase() === "e")) {
        e.preventDefault();
        if (!e.repeat) this.pong.act(e.key === "Escape" ? "leave" : "swing");
      } else if (e.key === "Enter") {
        e.preventDefault();
        hud.focusChat();
      } else if (e.key === "e" || e.key === "E" || e.key === " ") {
        e.preventDefault();
        this.interact();
      } else if (e.key === "q" || e.key === "Q") {
        e.preventDefault();
        this.meetNearest(1);
      } else if (e.key === "m" || e.key === "M") {
        hud.toast(sfx.toggle() ? "Som desligado (M liga de novo)" : "Som ligado");
      } else if (e.key >= "1" && e.key <= String(EMOTES.length)) {
        this.emote(Number(e.key) - 1);
      }
    });
    this.input.on("pointerdown", (ptr: Phaser.Input.Pointer) => {
      hud.chatInput.blur();
      if (this.busy || this.traveling || this.pong.mySide !== null) return;
      this.target = { x: ptr.worldX, y: ptr.worldY + 4, stuck: 0 };
    });
    hud.onPromptClick(() => !this.busy && this.interact());
    hud.onEmote((i) => !this.busy && this.emote(i));
    hud.onTypingChange((on) => client.typing(on));

    // me, until the server says otherwise
    const id = client.id ?? "me";
    const start = spawnPoint("plaza");
    const mine: PlayerInfo = { id, name: this.data_.me.name, look: this.data_.me.look, area: "plaza", x: start.x, y: start.y, dir: "down", moving: false, playing: null, effect: null };
    this.roster.set(id, mine);
    this.me = new Person(this, mine, true);
    this.pong = new PongGame(client, () => this.me.info.id, () => this.pongVolume());
    this.pongPanel = new PongPanel(this.pong, {
      nameOf: (seat) => this.pongName(seat),
      portrait: (side) => {
        const seat = this.pong.state?.seats[side];
        if (!seat) return null;
        if (seat === ROBOT) return this.textures.getFrame("robot");
        return (seat === this.me.info.id ? this.me : this.people.get(seat))?.portrait(side === 0 ? "right" : "left") ?? null;
      },
    });
    this.buildArea("plaza");

    this.listen();
    this.scale.on("resize", () => this.fitCamera());
    this.time.addEvent({ delay: 60_000, loop: true, callback: () => this.applySky() });
    document.addEventListener("visibilitychange", this.onVisible);
    this.events.once("shutdown", () => {
      this.unsubs.forEach((u) => u());
      document.removeEventListener("visibilitychange", this.onVisible);
    });
    hud.showBanner(AREAS.plaza.name);
    this.refreshStatus();
  }

  // ---------- network ----------

  private listen(): void {
    const { client, hud } = this.data_;
    const on = client.on.bind(client);
    const onWelcome = (w: ServerMessages["welcome"]) => {
      this.roster.clear();
      for (const p of w.players) this.roster.set(p.id, p);
      const mine = this.roster.get(w.you);
      if (mine) {
        this.me.info = { ...this.me.info, id: w.you };
        if (mine.area !== this.area) this.buildArea(mine.area);
        this.me.apply(mine);
        this.me.teleport(mine.x, mine.y, mine.dir);
      }
      hud.clearChat();
      for (const l of w.chat) this.showChat(l, false);
      this.syncPeople();
      this.refreshStatus();
    };
    // the first welcome came while joining, before this scene existed
    if (client.lastWelcome) onWelcome(client.lastWelcome);
    this.unsubs.push(
      on("welcome", onWelcome),
      on("joined", (p) => {
        this.roster.set(p.id, p);
        if (p.area === this.area) {
          hud.system(`${p.name} chegou na ${AREAS[p.area].name}.`);
          sfx.hello();
          this.ping();
        }
        this.syncPeople();
        this.refreshStatus();
      }),
      on("left", ({ id }) => {
        const p = this.roster.get(id);
        this.roster.delete(id);
        if (p && p.area === this.area) hud.system(`${p.name} saiu.`);
        this.syncPeople();
        this.refreshStatus();
      }),
      on("updated", (p) => {
        const before = this.roster.get(p.id);
        this.roster.set(p.id, p);
        if (p.id === client.id) {
          this.me.apply(p);
        } else if (before && before.area !== p.area) {
          if (p.area === this.area) {
            hud.system(`${p.name} entrou.`);
            sfx.hello();
          }
          else if (before.area === this.area) hud.system(`${p.name} foi para ${AREAS[p.area].name}.`);
        }
        this.syncPeople();
        this.updateDoorLabels();
        if (!before || before.area !== p.area || before.playing !== p.playing) this.refreshStatus();
      }),
      on("snap", ({ area, rows }) => {
        if (area !== this.area) return;
        for (const [id, x, y, d, moving] of rows) {
          if (id === client.id) continue;
          const info = this.roster.get(id);
          if (info) Object.assign(info, { x, y, area, dir: DIRS[d] ?? "down", moving: !!moving });
          this.people.get(id)?.push(x, y, DIRS[d] ?? "down", !!moving);
        }
      }),
      on("chat", (line) => {
        if (line.area === this.area) this.showChat(line, true);
      }),
      on("arrived", ({ area, x, y, chat }) => this.arrive(area, x, y, chat)),
      on("emote", ({ id, area, e }) => {
        const who = area === this.area && EMOTES[e] ? this.people.get(id) : undefined;
        if (who) {
          who.emote(EMOTES[e]!);
          sfx.emote();
        }
      }),
      on("typing", ({ id, area, on }) => {
        if (area === this.area) this.people.get(id)?.setTyping(on);
      }),
      on("notice", ({ area, text }) => {
        if (area === this.area) hud.system(text);
      }),
      on("correct", ({ x, y }) => {
        this.me.teleport(x, y);
        this.traveling = false;
      }),
      on("pads", ({ pads }) => this.pong.onPads(pads)),
      on("status", () => this.refreshStatus()),
      on("drank", ({ id, area, effect }) => {
        if (area === this.area) this.celebrate(this.personFor(id), effect);
      }),
      on("met", ({ a, b, area, kind }) => {
        if (area !== this.area || !MEETS[kind]) return;
        const pa = this.personFor(a);
        const pb = this.personFor(b);
        if (!pa || !pb) return;
        for (const [p, q] of [[pa, pb], [pb, pa]] as const) {
          // turn to face each other (remote people turn on their next snapshot anyway)
          if (p.isMe) p.setPose(p.x, p.y, Math.abs(q.x - p.x) > Math.abs(q.y - p.y) ? (q.x < p.x ? "left" : "right") : q.y < p.y ? "up" : "down", false);
          p.emote(MEETS[kind]!.emoji);
        }
        sfx.meet();
      }),
      on("ball", (b) => {
        if (this.area !== "plaza") return;
        this.ballBuf.push({ ...b, t: performance.now() });
        if (this.ballBuf.length > 20) this.ballBuf.shift();
        this.setScore(b.left, b.right);
      }),
      on("goal", ({ by, left, right }) => {
        if (this.area !== "plaza") return;
        this.setScore(left, right);
        sfx.goal();
        this.cameras.main.flash(250, 255, 240, 160);
        hud.toast(`GOOOL${by ? ` de ${by}` : ""}! ${left} x ${right}`, 3500);
      }),
    );
  }

  private refreshStatus(): void {
    const { client, hud } = this.data_;
    hud.setStatus(client.status, this.roster.size, () => this.data_.reconnect());
    const rows = [...this.roster.values()]
      .sort((a, b) => Number(b.id === client.id) - Number(a.id === client.id) || a.name.localeCompare(b.name))
      .map((p) => ({
        name: p.name,
        where: p.playing ? `jogando ${GAMES[p.playing].title}` : AREAS[p.area].name,
        me: p.id === client.id,
      }));
    hud.setRoster(client.status === "online" ? rows : []);
  }

  private personFor(id: string): Person | undefined {
    return id === this.data_.client.id ? this.me : this.people.get(id);
  }

  /** Tia Lila's juice kicking in: a big smile, or the Búfalo Animal. */
  private celebrate(who: Person | undefined, effect: Effect): void {
    if (!who) return;
    if (effect === "buffalo") {
      who.emote("🐃");
      who.say(BUFFALO_CRY);
      sfx.roar();
      this.cameras.main.shake(400, 0.006);
    } else {
      who.emote("😄");
      sfx.gulp();
    }
  }

  /** The person standing closest to me, if close enough to high-five. */
  private nearestPerson(): Person | null {
    let best: Person | null = null;
    let bestD: number = WORLD.meetReach;
    for (const p of this.people.values()) {
      const d = Math.hypot(p.x - this.me.x, p.y - this.me.y);
      if (d <= bestD) {
        best = p;
        bestD = d;
      }
    }
    return best;
  }

  private meetNearest(kind: number): void {
    const who = this.nearestPerson();
    const { client, hud } = this.data_;
    if (!who || this.busy) return;
    if (client.status !== "online") {
      hud.toast("Offline: ninguém aqui para cumprimentar.");
      return;
    }
    client.meet(who.info.id, kind);
  }

  private ballNear(): boolean {
    if (this.area !== "plaza" || !this.ball) return false;
    return Math.hypot(this.ball.img.x - this.me.x, this.ball.img.y - (this.me.y - 4)) <= BALL.kickReach;
  }

  private setScore(left: number, right: number): void {
    this.score = { left, right };
    this.ball?.board.setText(`${left}  x  ${right}`);
  }

  /** The court: its lines, the scoreboard, and the ball (drawn in the past, between snapshots). */
  private buildCourt(): void {
    const r = courtRect();
    const x0 = r.x * TILE;
    const y0 = r.y * TILE;
    const w = r.w * TILE;
    const h = r.h * TILE;
    const g = this.add.graphics().setDepth(-9000);
    g.lineStyle(2, 0xfcfcfc, 0.85);
    g.strokeRect(x0 + 6, y0 + 6, w - 12, h - 12);
    g.lineBetween(x0 + w / 2, y0 + 6, x0 + w / 2, y0 + h - 6);
    g.strokeCircle(x0 + w / 2, y0 + h / 2, 34);
    g.fillStyle(0xfcfcfc, 0.9).fillCircle(x0 + w / 2, y0 + h / 2, 2.5);
    const box = TILE * 3;
    g.strokeRect(x0 + 6, y0 + h / 2 - box, TILE * 3, box * 2);
    g.strokeRect(x0 + w - 6 - TILE * 3, y0 + h / 2 - box, TILE * 3, box * 2);
    this.areaObjects.push(g);
    const board = this.add
      .text(x0 + w / 2, y0 - TILE - 4, `${this.score.left}  x  ${this.score.right}`, { fontFamily: FONT, fontSize: "10px", color: "#f2c230", backgroundColor: "#1c1018", padding: { x: 6, y: 4 }, resolution: textRes() })
      .setOrigin(0.5, 1)
      .setDepth(90_000);
    const shadow = this.add.ellipse(0, 0, 9, 4, 0x000000, 0.3).setDepth(-8000);
    const img = this.add.image(0, 0, ballTexture(this)).setOrigin(0.5, 0.5);
    this.areaObjects.push(board, shadow, img);
    this.ball = { img, shadow, board };
    const spot = { x: x0 + w / 2, y: y0 + h / 2 };
    this.placeBall(spot.x, spot.y, 0);
  }

  private placeBall(x: number, y: number, spin: number): void {
    if (!this.ball) return;
    this.ball.img.setPosition(Math.round(x), Math.round(y) - 2).setDepth(y).setAngle(spin);
    this.ball.shadow.setPosition(Math.round(x), Math.round(y) + 2);
  }

  private drawBall(now: number): void {
    const b = this.ballBuf;
    if (!this.ball || !b.length) return;
    const rt = now - WORLD.interpDelayMs;
    while (b.length > 2 && b[1]!.t <= rt) b.shift();
    const a = b[0]!;
    const n = b[1];
    let x = a.x;
    let y = a.y;
    if (n && rt > a.t) {
      const k = Math.min(1, (rt - a.t) / Math.max(1, n.t - a.t));
      x = a.x + (n.x - a.x) * k;
      y = a.y + (n.y - a.y) * k;
    } else if (!n && rt > a.t) {
      // nothing newer yet: roll on for a moment at the last speed
      const dt = Math.min(0.12, (rt - a.t) / 1000);
      x = a.x + a.vx * dt;
      y = a.y + a.vy * dt;
    }
    const moved = Math.hypot(x - this.ball.img.x, y + 2 - this.ball.img.y);
    this.placeBall(x, y, this.ball.img.angle + (x >= this.ball.img.x ? 1 : -1) * moved * 12);
  }

  /** Make sure exactly the people in my area have sprites. */
  private syncPeople(): void {
    const myId = this.data_.client.id;
    for (const [id, person] of this.people) {
      const info = this.roster.get(id);
      if (!info || info.area !== this.area) {
        person.destroy();
        this.people.delete(id);
      }
    }
    for (const info of this.roster.values()) {
      if (info.id === myId || info.area !== this.area) continue;
      const existing = this.people.get(info.id);
      if (existing) existing.apply(info);
      else {
        const p = new Person(this, info, false);
        p.push(info.x, info.y, info.dir, info.moving);
        this.people.set(info.id, p);
      }
    }
    this.updateDoorLabels();
  }

  private showChat(line: ChatLine, bubble: boolean): void {
    const info = this.roster.get(line.id);
    const color = info?.look.kind === "crew" ? characterById(info.look.id).color : undefined;
    this.data_.hud.addLine(line.name, line.text, color);
    if (!bubble) return;
    if (line.id === this.data_.client.id) {
      this.me.say(line.text);
      sfx.sent();
    } else {
      this.people.get(line.id)?.say(line.text);
      sfx.chat();
      this.ping();
    }
  }

  sendChat(text: string): void {
    const { client, hud } = this.data_;
    if (client.status === "online") client.chat(text);
    else {
      this.me.say(text);
      hud.addLine(this.me.info.name, text);
      hud.system("(offline: só você vê esta mensagem)");
    }
  }

  // ---------- map ----------

  private buildArea(id: AreaId): void {
    this.areaObjects.forEach((o) => o.destroy());
    this.areaObjects = [];
    this.doorLabels.clear();
    this.ball = null;
    this.ballBuf = [];
    this.area = id;
    const a = AREAS[id];
    const { width, height } = areaSize(a);
    this.cameras.main.setBackgroundColor(a.theme === "outdoor" ? "#2c5c34" : "#0c0816");

    // ground, painted once into a render texture
    const rt = this.add.renderTexture(0, 0, width * TILE, height * TILE).setOrigin(0, 0).setDepth(-10_000);
    for (let ty = 0; ty < height; ty++) for (let tx = 0; tx < width; tx++) rt.drawFrame("ground", groundFrame(this.groundFor(id, tx, ty)), tx * TILE, ty * TILE);
    this.areaObjects.push(rt);

    // objects: one sprite per block of identical tiles
    const seen = new Set<string>();
    for (let ty = 0; ty < height; ty++) {
      for (let tx = 0; tx < width; tx++) {
        const ch = tileAt(a, tx, ty);
        if (!OBJECT_TILES.has(ch) || seen.has(`${tx},${ty}`)) continue;
        const block = SINGLE_TILE_OBJECTS.has(ch) || (ch === "G" && a.theme === "arena") ? [{ tx, ty }] : this.flood(id, tx, ty, ch);
        block.forEach((c) => seen.add(`${c.tx},${c.ty}`));
        const x0 = Math.min(...block.map((c) => c.tx));
        const y0 = Math.min(...block.map((c) => c.ty));
        let w = Math.max(...block.map((c) => c.tx)) - x0 + 1;
        let h = Math.max(...block.map((c) => c.ty)) - y0 + 1;
        let doorTx = 0;
        if (BUILDING_LETTERS.has(ch)) {
          const r = buildingRects().find((b) => b.x === x0 && b.y === y0)!;
          w = r.w;
          h = r.h;
          const door = doorTiles("plaza").find((d) => d.tx >= r.x && d.tx < r.x + r.w && d.ty === r.y + r.h - 1)!;
          doorTx = door.tx - r.x;
          this.addDoorLabel(r.area, (r.x + r.w / 2) * TILE, r.y * TILE + 22);
        }
        // the right-hand net faces the other way
        if (ch === "Y") doorTx = x0 * TILE > courtRect().x * TILE + courtRect().w * TILE / 2 ? 1 : 0;
        const key = objectTexture(this, a.theme, ch, w, h, doorTx);
        if (!key) continue;
        const bottom = (y0 + h) * TILE;
        const img = this.add.image(x0 * TILE, bottom, key).setOrigin(0, 1).setDepth(bottom - 1);
        this.areaObjects.push(img);
      }
    }
    if (id === "plaza") this.buildCourt();
    if (a.theme === "outdoor") this.buildNight(width * TILE, height * TILE);
    this.pongTable = null;
    if (id === PONG_AREA) {
      this.pongTable = new PongTableView(this, this.pong, (seat) => this.pongName(seat));
      this.areaObjects.push(...this.pongTable.objects);
    }
    this.buildAmbience();
    this.syncPeople();
    this.fitCamera();
  }

  private shade: Phaser.GameObjects.Rectangle | null = null;
  private glows: Phaser.GameObjects.Image[] = [];

  /** The plaza's night: a tint over the ground and sprites (names stay on top), and lamp glows. */
  private buildNight(w: number, h: number): void {
    if (!this.textures.exists("glow")) {
      const c = document.createElement("canvas");
      c.width = c.height = 128;
      const g = c.getContext("2d")!;
      const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      grad.addColorStop(0, "rgba(255,214,140,0.9)");
      grad.addColorStop(0.35, "rgba(255,190,110,0.35)");
      grad.addColorStop(1, "rgba(255,170,90,0)");
      g.fillStyle = grad;
      g.fillRect(0, 0, 128, 128);
      this.textures.addCanvas("glow", c);
    }
    // under name tags (100_000 + y) and bubbles, over everything standing in the plaza
    this.shade = this.add.rectangle(0, 0, w, h, 0x000000, 0).setOrigin(0, 0).setDepth(90_000);
    this.areaObjects.push(this.shade);
    this.glows = [];
    const a = AREAS[this.area];
    const { width, height } = areaSize(a);
    for (let ty = 0; ty < height; ty++) {
      for (let tx = 0; tx < width; tx++) {
        if (tileAt(a, tx, ty) !== "l") continue;
        // the lamp's head sits 34px above the bottom of its tile
        const head = this.add.image(tx * TILE + 12, (ty + 1) * TILE - 37, "glow").setScale(0.6).setDepth(90_001).setBlendMode(Phaser.BlendModes.ADD);
        const pool = this.add.image(tx * TILE + 12, (ty + 1) * TILE + 4, "glow").setScale(1.1, 0.55).setDepth(90_001).setBlendMode(Phaser.BlendModes.ADD);
        this.glows.push(head, pool);
        this.areaObjects.push(head, pool);
      }
    }
    this.applySky();
  }

  private fireflies: Phaser.GameObjects.Particles.ParticleEmitter | null = null;
  private lampLevel = 0;

  /** Glints on the water, and fireflies over the grass when the lamps are on. */
  private buildAmbience(): void {
    if (!this.textures.exists("spark")) {
      const c = document.createElement("canvas");
      c.width = c.height = 5;
      const g = c.getContext("2d")!;
      g.fillStyle = "#cfefff";
      g.fillRect(2, 0, 1, 5);
      g.fillRect(0, 2, 5, 1);
      g.fillStyle = "#fff";
      g.fillRect(1, 1, 3, 3);
      this.textures.addCanvas("spark", c);
    }
    const a = AREAS[this.area];
    const { width, height } = areaSize(a);
    const tiles = (ch: string) => {
      const out: { tx: number; ty: number }[] = [];
      for (let ty = 0; ty < height; ty++) for (let tx = 0; tx < width; tx++) if (tileAt(a, tx, ty) === ch) out.push({ tx, ty });
      return out;
    };
    const zone = (list: { tx: number; ty: number }[]) => ({
      type: "random" as const,
      source: {
        getRandomPoint: (p: Phaser.Types.Math.Vector2Like) => {
          const t = list[Math.floor(Math.random() * list.length)]!;
          p.x = t.tx * TILE + 2 + Math.random() * (TILE - 4);
          p.y = t.ty * TILE + 2 + Math.random() * (TILE - 4);
          return p;
        },
      },
    });
    const water = tiles("~");
    if (water.length) {
      const glints = this.add
        .particles(0, 0, "spark", {
          emitZone: zone(water),
          frequency: Math.max(30, 1600 / water.length),
          lifespan: 900,
          scale: { start: 0.5, end: 1 },
          alpha: { onEmit: () => 0, onUpdate: (_p: unknown, _k: string, t: number) => Math.sin(t * Math.PI) * 0.95 },
        })
        .setDepth(-5000);
      this.areaObjects.push(glints);
    }
    this.fireflies = null;
    const grass = a.theme === "outdoor" ? tiles(".") : [];
    if (grass.length) {
      const flies = this.add.particles(0, 0, "glow", {
        emitZone: zone(grass),
        frequency: 260,
        maxAliveParticles: 36,
        lifespan: { min: 3500, max: 6000 },
        speedX: { min: -7, max: 7 },
        speedY: { min: -6, max: 4 },
        scale: { min: 0.06, max: 0.09 },
        tint: [0xe6ff7a, 0xfff2a0, 0xc8ff9a],
        alpha: { onEmit: () => 0, onUpdate: (_p: unknown, _k: string, t: number) => Math.sin(t * Math.PI) * Math.min(1, this.lampLevel * 1.2) },
        blendMode: Phaser.BlendModes.ADD,
      });
      flies.setDepth(90_002);
      this.fireflies = flies;
      this.areaObjects.push(flies);
    }
    this.applySky();
  }

  private applySky(): void {
    const sky = skyAt(saoPauloHour());
    this.lampLevel = sky.lamps;
    if (this.fireflies?.active) this.fireflies.emitting = sky.lamps > 0.25;
    if (!this.shade || !this.shade.active) return;
    this.shade.setFillStyle(sky.color, sky.alpha);
    // glows come in pairs: the lamp's head, then the pool of light under it
    this.glows.forEach((g, i) => g.setAlpha(sky.lamps * (i % 2 ? 0.5 : 0.6)).setVisible(sky.lamps > 0.02));
  }

  private flood(id: AreaId, sx: number, sy: number, ch: string): { tx: number; ty: number }[] {
    const a = AREAS[id];
    const out = [{ tx: sx, ty: sy }];
    const seen = new Set([`${sx},${sy}`]);
    for (let i = 0; i < out.length; i++) {
      const { tx, ty } = out[i]!;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const nx = tx + dx;
        const ny = ty + dy;
        const k = `${nx},${ny}`;
        if (seen.has(k) || tileAt(a, nx, ny) !== ch) continue;
        seen.add(k);
        out.push({ tx: nx, ty: ny });
      }
    }
    return out;
  }

  private groundFor(id: AreaId, tx: number, ty: number): GroundKey {
    const a = AREAS[id];
    const c = tileAt(a, tx, ty);
    if (a.theme === "outdoor") {
      if (c === "=" || c === "@" || c === "d") return "path";
      if (c === "Q" || c === "N" || c === "Y") return (tx + Math.floor(ty / 2)) % 2 ? "court0" : "court1";
      if (c === "H") return "fence";
      if (c === "f") return hash2(tx, ty) < 0.5 ? "flowers0" : "flowers1";
      if (c === "~" || c === "F") return "water";
      if (c === "h") return "hedge";
      const n = hash2(tx * 3, ty * 7);
      return n < 0.55 ? "grass0" : n < 0.8 ? "grass1" : n < 0.94 ? "grass2" : "grass3";
    }
    const t = a.theme;
    if (c === "W") {
      const below = a.rows[ty + 1]?.[tx];
      return below && below !== "W" && below !== "e" ? `${t}-wall` : `${t}-wall-top`;
    }
    if (c === "r") return `${t}-rug`;
    if (c === "e") return `${t}-exit`;
    return `${t}-floor`;
  }

  private addDoorLabel(area: AreaId, x: number, y: number): void {
    const label = this.add
      .text(x, y, "", { fontFamily: FONT, fontSize: "7px", color: "#f2c230", stroke: "#1c1018", strokeThickness: 3, align: "center", resolution: textRes() })
      .setOrigin(0.5, 1)
      .setDepth(90_000);
    this.doorLabels.set(area, label);
    this.areaObjects.push(label);
    this.updateDoorLabels();
  }

  private updateDoorLabels(): void {
    for (const [area, label] of this.doorLabels) {
      const inside = [...this.roster.values()].filter((p) => p.area === area).length;
      const game = AREAS[area].game ? GAMES[AREAS[area].game!] : null;
      const sub = inside ? `${inside} ${inside === 1 ? "pessoa" : "pessoas"} aqui` : game ? game.title : "";
      label.setText(sub ? `${AREAS[area].name}\n${sub}` : AREAS[area].name);
    }
  }

  private fitCamera(): void {
    const cam = this.cameras.main;
    const z = Math.max(1, Math.floor(Math.min(this.scale.width / 480, this.scale.height / 270)));
    cam.setZoom(z);
    const { width, height } = areaSize(AREAS[this.area]);
    const W = width * TILE;
    const H = height * TILE;
    const vw = this.scale.width / z;
    const vh = this.scale.height / z;
    cam.setBounds(Math.min(0, (W - vw) / 2), Math.min(0, (H - vh) / 2), Math.max(W, vw), Math.max(H, vh));
    cam.startFollow(this.me.sprite, true);
  }

  // ---------- doors and rooms ----------

  private enter(to: AreaId): void {
    const { client } = this.data_;
    this.traveling = true;
    if (client.status === "online") {
      client.travel(to);
      this.travelTimer?.remove();
      this.travelTimer = this.time.delayedCall(4000, () => {
        // no answer: step back off the door
        this.traveling = false;
        this.me.teleport(this.me.x, this.me.y + (this.area === "plaza" ? TILE : -TILE));
      });
    } else {
      const p = spawnPoint(to, this.area);
      this.arrive(to, p.x, p.y, []);
    }
  }

  private arrive(area: AreaId, x: number, y: number, chat: ChatLine[]): void {
    this.travelTimer?.remove();
    sfx.door();
    const cam = this.cameras.main;
    cam.fadeOut(120, 12, 8, 22);
    cam.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      const mine = this.roster.get(this.me.info.id);
      if (mine) Object.assign(mine, { area, x, y });
      this.target = null;
      this.buildArea(area);
      this.me.teleport(x, y, area === "plaza" ? "down" : "up");
      this.lastSent = "";
      const { hud } = this.data_;
      hud.clearChat();
      for (const l of chat) this.showChat(l, false);
      hud.showBanner(AREAS[area].name);
      const game = AREAS[area].game;
      if (game === "battle") hud.system("Aperte E num fliperama: todo mundo aqui entra na mesma sala do Visconde Battle.");
      else if (game) hud.system(`Chegue perto ${game === "orla" ? "da TV" : "da mesa de controle"} e aperte E para jogar ${GAMES[game].title}.`);
      else if (AREAS[area].intro) hud.system(AREAS[area].intro!);
      cam.fadeIn(160, 12, 8, 22);
      this.traveling = false;
    });
  }

  private emoteAt = 0;

  private emote(i: number): void {
    const now = performance.now();
    if (now - this.emoteAt < 350 || !EMOTES[i]) return;
    this.emoteAt = now;
    this.me.emote(EMOTES[i]);
    sfx.emote();
    this.data_.client.emote(i);
  }

  private interact(): void {
    const it = this.near;
    if (!it) return;
    const { hud, client } = this.data_;
    if (it.kind === "person") {
      this.meetNearest(0);
      return;
    }
    if (it.kind === "ball") {
      if (client.status !== "online") hud.toast("Offline: a bola só rola com o servidor ligado.");
      else {
        client.kick();
        sfx.kick();
      }
      return;
    }
    if (it.kind === "juice") {
      this.drink();
      return;
    }
    if (it.kind === "pong" && !this.pongFree()) {
      hud.toast("A mesa está ocupada. Fique por perto para jogar a próxima!");
      return;
    }
    sfx.open();
    if (it.kind === "pong") {
      this.target = null;
      this.pong.act("join");
      return;
    }
    if (it.kind === "mirror") {
      void this.openMirror();
      return;
    }
    const game = GAMES[it.game];
    if (!game.ready) {
      hud.toast(`${game.title} ainda está em obras. Em breve nesta arena!`);
      return;
    }
    this.playing = it.game;
    client.playing(it.game);
    if (it.game === "battle" && client.status === "online") {
      // open the tab now (a click is needed for that), then send it to the arena's shared room
      const tab = window.open("about:blank", "_blank");
      hud.toast("Abrindo a sala da arena…");
      void client.battleRoom().then((code) => {
        const url = new URL(game.url, location.href);
        if (code) url.searchParams.set("room", code);
        if (tab) {
          tab.opener = null;
          tab.location.href = url.href;
        } else location.href = url.href;
        hud.toast(code ? `Sala ${code} aberta numa nova aba. Quem apertar E num fliperama entra na mesma sala!` : `Abrindo ${game.title} numa nova aba.`, 5000);
      });
      return;
    }
    const tab = window.open(game.url, "_blank");
    if (tab) tab.opener = null;
    else location.href = game.url;
    hud.toast(`Abrindo ${game.title} numa nova aba. Volte para a praça quando quiser!`);
  }

  private pongName(seat: string): string {
    return seat === ROBOT ? "Robô" : (this.roster.get(seat)?.name ?? "?");
  }

  /** Is there a side for me: an empty one, or the robot's? */
  private pongFree(): boolean {
    const s = this.pong.state;
    return !s || s.seats.some((x) => x === null || x === ROBOT);
  }

  /** The table is loud up close and silent across the plaza. */
  private pongVolume(): number {
    if (this.area !== PONG_AREA) return 0;
    if (this.pong.mySide !== null) return 0.7;
    const d = Math.hypot(this.me.x - (PONG_TABLE.x + PONG_TABLE.w / 2), this.me.y - (PONG_TABLE.y + PONG_TABLE.h / 2));
    return Math.max(0, 0.45 * (1 - d / (TILE * 9)));
  }

  /** No prompt while two people play: the score is over the table, and the prompt would cover the match. */
  private pongPrompt(): string | null {
    const s = this.pong.state;
    const person = s?.seats.find((x) => x && x !== ROBOT);
    if (!s || !person) return "<kbd>E</kbd> Jogar ping-pong<small>contra o robô, até alguém desafiar você</small>";
    if (this.pongFree()) return `<kbd>E</kbd> Desafiar <b>${this.pongName(person)}</b><small>ping-pong · até ${PONG.winAt} pontos</small>`;
    return null;
  }

  /** While I'm at the table, up and down move my racket, and I stand behind it. */
  private updatePong(dt: number, typing: boolean): void {
    if (this.pong.mySide !== null && !typing) {
      const K = this.keys;
      const dir = Number(K.down!.isDown || K.s!.isDown) - Number(K.up!.isDown || K.w!.isDown);
      if (dir !== 0) this.pongPanel.target = null; // the keyboard takes over from the pointer
      this.pong.steer(dir, this.pongPanel.target, dt);
    }
    this.pong.update(dt);
    const side = this.pong.mySide;
    if (side !== null) {
      const p = pongStand(side, this.pong.pads[side] / PONG.width);
      this.me.setPose(p.x, p.y, p.dir, Math.abs(p.y - this.me.y) > 0.05);
    }
    this.pongTable?.update();
    this.pongPanel.update();
  }

  private unread = 0;
  private readonly baseTitle = document.title;

  /** Something happened while this tab was hidden: count it in the tab's title. */
  private ping(): void {
    if (document.visibilityState === "visible") return;
    this.unread++;
    document.title = `(${this.unread}) ${this.baseTitle}`;
  }

  private effectTimer: Phaser.Time.TimerEvent | null = null;

  /** Tia Lila's juice. Online the server decides (and tells the room); offline it's just for me. */
  private drink(): void {
    const { client } = this.data_;
    if (client.status === "online") {
      client.drink();
      return;
    }
    const isArthur = this.me.info.look.kind === "crew" && this.me.info.look.id === "arthur";
    const effect: Effect = isArthur ? "buffalo" : "happy";
    this.me.apply({ ...this.me.info, effect });
    this.celebrate(this.me, effect);
    this.effectTimer?.remove();
    this.effectTimer = this.time.delayedCall(effect === "buffalo" ? WORLD.buffaloMs : WORLD.happyMs, () => this.me.apply({ ...this.me.info, effect: null }));
  }

  private onVisible = (): void => {
    if (document.visibilityState === "visible" && this.unread) {
      this.unread = 0;
      document.title = this.baseTitle;
    }
    if (document.visibilityState === "visible" && this.playing) {
      this.playing = null;
      this.data_.client.playing(null);
    }
  };

  private async openMirror(): Promise<void> {
    this.busy = true;
    this.me.setPose(this.me.x, this.me.y, this.me.dir, false);
    const myId = this.data_.client.id;
    const taken = new Set<CharacterId>();
    for (const p of this.roster.values()) if (p.id !== myId && p.look.kind === "crew") taken.add(p.look.id);
    const me = await this.data_.changeLook(taken);
    this.busy = false;
    if (!me) return;
    this.data_.me = me;
    const info = { ...this.me.info, name: me.name, look: me.look };
    this.roster.set(info.id, info);
    this.me.apply(info);
    this.data_.client.setLook(me.name, me.look);
  }

  // ---------- frame ----------

  override update(_time: number, deltaMs: number): void {
    const { hud, client } = this.data_;
    const dt = Math.min(deltaMs, 50) / 1000;
    this.updatePong(dt, hud.typing);
    const atTable = this.pong.mySide !== null;
    let dx = 0;
    let dy = 0;
    if (!hud.typing && !this.busy && !this.traveling && !atTable) {
      const K = this.keys;
      if (K.left!.isDown || K.a!.isDown) dx -= 1;
      if (K.right!.isDown || K.d!.isDown) dx += 1;
      if (K.up!.isDown || K.w!.isDown) dy -= 1;
      if (K.down!.isDown || K.s!.isDown) dy += 1;
    }
    if (dx !== 0 || dy !== 0) this.target = null;
    else if (this.target && !this.busy && !this.traveling && !hud.typing) {
      const tx = this.target.x - this.me.x;
      const ty = this.target.y - this.me.y;
      if (Math.hypot(tx, ty) < 3 || this.target.stuck > 250) this.target = null;
      else {
        // walk one axis at a time when close to lined up, so paths along lanes look natural
        dx = Math.abs(tx) > 2 ? Math.sign(tx) : 0;
        dy = Math.abs(ty) > 2 ? Math.sign(ty) : 0;
      }
    }
    const moving = dx !== 0 || dy !== 0;
    let dir: Dir = this.me.dir;
    if (moving) {
      const len = Math.hypot(dx, dy);
      const step = WORLD.speed * dt;
      const p = moveWithCollision(AREAS[this.area], this.me.x, this.me.y, (dx / len) * step, (dy / len) * step);
      const horiz: Dir | null = dx < 0 ? "left" : dx > 0 ? "right" : null;
      const vert: Dir | null = dy < 0 ? "up" : dy > 0 ? "down" : null;
      // on a diagonal, keep facing whichever of the two ways you already faced
      if (horiz && vert) dir = this.me.dir === horiz || this.me.dir === vert ? this.me.dir : horiz;
      else dir = horiz ?? vert ?? dir;
      if (this.target) this.target.stuck = Math.hypot(p.x - this.me.x, p.y - this.me.y) < 0.2 ? this.target.stuck + deltaMs : 0;
      this.me.setPose(p.x, p.y, dir, true);
    } else if (this.me.moving && !atTable) {
      this.me.setPose(this.me.x, this.me.y, dir, false);
    }

    // send my position a few times a second, and once more when I stop
    this.sendAcc += deltaMs;
    const pose = `${Math.round(this.me.x * 10)},${Math.round(this.me.y * 10)},${this.me.dir},${this.me.moving}`;
    if (!atTable && pose !== this.lastSent && (this.sendAcc >= 1000 / WORLD.sendHz || !this.me.moving)) {
      this.sendAcc = 0;
      this.lastSent = pose;
      client.move({ x: this.me.x, y: this.me.y, dir: this.me.dir, moving: this.me.moving });
    }

    // doors
    if (!this.traveling && !atTable) {
      const trig = triggerAt(AREAS[this.area], this.me.x, this.me.y);
      if (trig) this.enter(trig.kind === "door" ? trig.to : "plaza");
    }

    // things to use
    const thing = this.busy || atTable ? null : interactableNear(AREAS[this.area], this.me.x, this.me.y);
    const friend = this.busy || atTable ? null : this.nearestPerson();
    this.near = thing ?? (!this.busy && !atTable && this.ballNear() ? { kind: "ball" } : friend ? { kind: "person", who: friend } : null);
    if (!this.near) hud.setPrompt(null);
    else if (this.near.kind === "pong") hud.setPrompt(this.pongPrompt());
    else if (this.near.kind === "mirror") hud.setPrompt("<kbd>E</kbd> Trocar de visual<small>escolha outro personagem ou crie um visitante</small>");
    else if (this.near.kind === "juice") hud.setPrompt("<kbd>E</kbd> Tomar <b>Suco com água de bica</b><small>receita da Tia Lila · deixa você mais feliz</small>");
    else if (this.near.kind === "ball") hud.setPrompt(`<kbd>E</kbd> Chutar a bola${friend ? ` · <kbd>Q</kbd> ${MEETS[1].label}` : ""}<small>ou ande em cima dela para conduzir</small>`);
    else if (this.near.kind === "person") hud.setPrompt(`<kbd>E</kbd> ${MEETS[0].label} · <kbd>Q</kbd> ${MEETS[1].label}<small>com ${escapeHtml(this.near.who.info.name)}</small>`);
    else {
      const g = GAMES[this.near.game];
      const how = this.near.game === "battle" ? "todo mundo da arena na mesma sala" : "abre numa nova aba";
      hud.setPrompt(g.ready ? `<kbd>E</kbd> Jogar <b>${g.title}</b><small>${g.blurb} · ${how}</small>` : `${g.title}<small>em obras · em breve</small>`);
    }

    const now = performance.now();
    this.drawBall(now);
    this.me.update(now);
    for (const p of this.people.values()) p.update(now);
    this.unstackTags();
  }

  /** Lift name tags that would sit on top of each other, nearest the camera first. */
  private unstackTags(): void {
    const all = [this.me, ...this.people.values()].sort((a, b) => b.y - a.y);
    const placed: { x: number; top: number; w: number; h: number }[] = [];
    for (const p of all) {
      const t = p.tagBox();
      let lift = 0;
      for (let tries = 0; tries < 6; tries++) {
        const top = t.y - 30 - lift - t.h;
        const hit = placed.find((q) => Math.abs(q.x - t.x) < (q.w + t.w) / 2 + 2 && top < q.top + q.h && q.top < top + t.h);
        if (!hit) break;
        lift = t.y - 30 - (hit.top - 1);
      }
      placed.push({ x: t.x, top: t.y - 30 - lift - t.h, w: t.w, h: t.h });
      p.setLift(Math.max(0, lift));
    }
  }
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}
